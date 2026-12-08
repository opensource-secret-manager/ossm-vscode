const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

test('commands integrate with bundled CLI and protect unsaved files', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ossm-extension-'));
    const previous = process.env.OSSM_HOME;
    process.env.OSSM_HOME = path.join(root, 'stores');
    const project = path.join(root, 'project');
    await fs.mkdir(project);
    const uri = p => ({ scheme: 'file', fsPath: p, toString: () => p });
    const folder = { uri: uri(project) };
    const commands = new Map(), errors = [], messages = [], lines = [];
    let clipboard = '';
    const mock = {
        env: { clipboard: { writeText: async text => { clipboard = text; } } },
        workspace: {
            isTrusted: true, workspaceFolders: [folder], textDocuments: [],
            getWorkspaceFolder: () => folder,
            getConfiguration: () => ({ get: () => '' })
        },
        commands: { registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() {} }; } },
        ProgressLocation: { Notification: 1 },
        window: {
            createOutputChannel: () => ({ appendLine: s => lines.push(s), show() {}, dispose() {} }),
            showInputBox: async () => '#quoted "secret"',
            showWarningMessage: async () => 'Restore',
            showInformationMessage: async s => messages.push(s),
            showErrorMessage: async s => errors.push(s),
            withProgress: async (_, task) => task(),
            showWorkspaceFolderPick: async () => folder
        }
    };
    try {
        const entry = path.resolve(__dirname, '../out/extension.js');
        const actualRequire = createRequire(entry);
        const exports = {};
        vm.runInNewContext(await fs.readFile(entry, 'utf8'), {
            exports, process, require: id => id === 'vscode' ? mock : actualRequire(id)
        }, { filename: entry });
        exports.activate({ subscriptions: [], asAbsolutePath: p => path.resolve(__dirname, '..', p) });
        // Registration initializes a missing store automatically.
        await commands.get('ossm.addSecret')();
        const file = path.join(project, 'a.txt');
        const secret = '#quoted "secret"';
        await fs.writeFile(file, secret);
        await commands.get('ossm.preview')(uri(file));
        assert.equal(await fs.readFile(file, 'utf8'), secret);
        await commands.get('ossm.mask')(uri(file));
        assert.match(await fs.readFile(file, 'utf8'), /^\[\[MASKED-/);
        await commands.get('ossm.unmask')(uri(file));
        assert.equal(await fs.readFile(file, 'utf8'), secret);
        assert.deepEqual(errors, []);
        assert.ok(!lines.join('\n').includes(secret));
        let editorText = secret + ' OUTSIDE_ONLY ' + secret;
        let mutateDuringRead = false;
        const selection = (start, end) => ({start, end, isEmpty: start === end});
        const doc = {
            uri: uri(file), version: 1,
            getText: range => {
                if (mutateDuringRead) { doc.version++; mutateDuringRead = false; }
                return range ? editorText.slice(range.start, range.end) : editorText;
            },
            offsetAt: position => position
        };
        const editor = {
            document: doc, selection: selection(0, secret.length), selections: [selection(0, secret.length)],
            edit: async (callback, options) => {
                assert.equal(options.undoStopBefore, true);
                assert.equal(options.undoStopAfter, true);
                const edits = [];
                callback({ replace: (range, text) => edits.push({range, text}) });
                for (const {range, text} of edits.sort((a,b) => b.range.start - a.range.start)) {
                    editorText = editorText.slice(0, range.start) + text + editorText.slice(range.end);
                }
                doc.version++;
                return true;
            }
        };
        mock.window.activeTextEditor = editor;
        await commands.get('ossm.addSelection')();
        await commands.get('ossm.maskSelection')();
        assert.match(editorText, /^\[\[MASKED-/);
        assert.ok(editorText.endsWith(' OUTSIDE_ONLY ' + secret));
        const tokenEnd = editorText.indexOf(']]') + 2;
        editor.selection = selection(0, tokenEnd); editor.selections = [editor.selection];
        await commands.get('ossm.unmaskSelection')();
        assert.equal(editorText, secret + ' OUTSIDE_ONLY ' + secret);
        assert.equal(await fs.readFile(file, 'utf8'), secret, 'selection edits must not write the file');
        editor.selection = selection(0, secret.length); editor.selections = [editor.selection];
        await commands.get('ossm.copyForAI')();
        assert.ok(clipboard.startsWith(secret));
        assert.ok(!clipboard.includes('OUTSIDE_ONLY'));
        assert.ok(clipboard.includes('unselected content hidden'));
        assert.ok(!lines.join('\n').includes(secret));
        assert.deepEqual(errors, []);
        mutateDuringRead = true;
        await commands.get('ossm.maskSelection')();
        assert.match(errors.pop(), /Document changed/);
        assert.equal(editorText, secret + ' OUTSIDE_ONLY ' + secret);
        mock.window.activeTextEditor = undefined;
        mock.workspace.textDocuments = [{ isDirty: true, uri: uri(file) }];
        await commands.get('ossm.mask')(uri(file));
        assert.match(errors.pop(), /unsaved changes/);
        assert.equal(await fs.readFile(file, 'utf8'), secret);
        mock.workspace.isTrusted = false;
        await commands.get('ossm.init')();
        assert.match(errors.pop(), /Trust this workspace/);
    } finally {
        if (previous === undefined) { delete process.env.OSSM_HOME; } else { process.env.OSSM_HOME = previous; }
        await fs.rm(root, { recursive: true, force: true });
    }
});
