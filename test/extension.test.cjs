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
    const event = () => () => ({ dispose() {} });
    const mock = {
        env: { clipboard: { writeText: async text => { clipboard = text; } } },
        workspace: {
            isTrusted: true, workspaceFolders: [folder], textDocuments: [],
            getWorkspaceFolder: () => folder,
            getConfiguration: () => ({ get: (_, fallback) => fallback }),
            onDidChangeTextDocument: event(), onDidChangeConfiguration: event()
        },
        commands: { registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() {} }; } },
        ProgressLocation: { Notification: 1 },
        StatusBarAlignment: { Right: 2 },
        OverviewRulerLane: { Right: 4 },
        Range: class { constructor(start, end) { this.start = start; this.end = end; } },
        MarkdownString: class { constructor(value) { this.value = value; } },
        window: {
            createTextEditorDecorationType: options => ({ options, dispose() {} }),
            createStatusBarItem: () => ({ text: '', tooltip: '', visible: false, show() { this.visible = true; }, hide() { this.visible = false; }, dispose() {} }),
            onDidChangeActiveTextEditor: event(),
            showQuickPick: async items => items.filter(i => i.picked),
            createOutputChannel: () => ({ appendLine: s => lines.push(s), show() {}, dispose() {} }),
            showInputBox: async () => '#quoted "secret"',
            showWarningMessage: async () => 'Restore',
            showInformationMessage: async s => messages.push(s),
            showErrorMessage: async s => errors.push(s),
            withProgress: async (_, task) => task(),
            showWorkspaceFolderPick: async () => folder
        }
    };
    // Modules required by extension.js (indicators.js) import 'vscode' too: serve the mock.
    const Module = require('node:module');
    const originalLoad = Module._load;
    Module._load = function (request, ...rest) { return request === 'vscode' ? mock : originalLoad.call(this, request, ...rest); };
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
        mock.workspace.textDocuments = [];

        // Register .env values: default picks skip numbers, booleans and short values.
        const envFile = path.join(project, '.env');
        await fs.writeFile(envFile, 'API_KEY=ak_live_123456\nPORT=3000\nDEBUG=true\n');
        await commands.get('ossm.importEnv')(uri(envFile));
        assert.deepEqual(errors, []);
        assert.match(messages.pop(), /Registered 1 value\b/);
        assert.ok(!lines.join('\n').includes('ak_live_123456'), 'import must not log values');
        await commands.get('ossm.importEnv')(uri(path.join(project, 'a.txt')));
        assert.match(errors.pop(), /Choose a \.env file/);

        // Indicators: decorations come from positions reported by the CLI.
        const decorations = new Map();
        const scanText = 'key=ak_live_123456 port=3000';
        const scanDoc = {
            uri: uri(path.join(project, 'b.txt')), version: 1, getText: () => scanText,
            positionAt: offset => offset
        };
        mock.window.activeTextEditor = { document: scanDoc, setDecorations: (type, ranges) => decorations.set(type.options.backgroundColor ? 'token' : 'secret', ranges) };
        const statusItems = [];
        const createStatus = mock.window.createStatusBarItem;
        mock.window.createStatusBarItem = () => { const item = createStatus(); statusItems.push(item); return item; };
        const exports2 = {};
        vm.runInNewContext(await fs.readFile(entry, 'utf8'), {
            exports: exports2, process, setTimeout, clearTimeout, require: id => id === 'vscode' ? mock : actualRequire(id)
        }, { filename: entry });
        exports2.activate({ subscriptions: [], asAbsolutePath: p => path.resolve(__dirname, '..', p) });
        await new Promise(r => setTimeout(r, 1500));
        assert.deepEqual(decorations.get('secret').map(d => [d.range.start, d.range.end]), [[4, 18]]);
        assert.deepEqual(decorations.get('token'), []);
        assert.equal(statusItems[0].text, '$(lock) OSSM 2');
        assert.ok(statusItems[0].visible);

        mock.workspace.isTrusted = false;
        await commands.get('ossm.init')();
        assert.match(errors.pop(), /Trust this workspace/);
    } finally {
        Module._load = originalLoad;
        if (previous === undefined) { delete process.env.OSSM_HOME; } else { process.env.OSSM_HOME = previous; }
        await fs.rm(root, { recursive: true, force: true });
    }
});
