import * as vscode from 'vscode';
import * as path from 'node:path';
import { access, chmod } from 'node:fs/promises';
import { runCli } from './runner';
import { selectionOnlyCopy } from './share';
import { Indicators } from './indicators';
import { envPickItems, importSummary, parseEnvKeys } from './dotenv';

export function activate(context: vscode.ExtensionContext): void {
    const output = vscode.window.createOutputChannel('OSSM');
    context.subscriptions.push(output);
    let busy = false;
    const bundled = context.asAbsolutePath(path.join('bin', process.platform === 'win32' ? 'ossm.exe' : 'ossm'));
    // VSIX archives packed on Windows carry no Unix exec bit, so restore it on first use.
    const ready = process.platform === 'win32' ? Promise.resolve() : chmod(bundled, 0o755).catch(() => undefined);
    const binaryPath = async (): Promise<string | undefined> => {
        const configured = vscode.workspace.getConfiguration('ossm').get<string>('executablePath', '');
        if (configured && !path.isAbsolute(configured)) { return undefined; }
        const binary = configured || bundled;
        await ready;
        try { await access(binary); return binary; } catch { return undefined; }
    };
    const indicators = new Indicators(binaryPath);
    context.subscriptions.push(indicators);
    indicators.schedule(0);
    async function execute(action: string, uri?: vscode.Uri): Promise<void> {
        if (!vscode.workspace.isTrusted) { throw new Error('Trust this workspace before using OSSM.'); }
        const editor = vscode.window.activeTextEditor;
        if (action === 'copyForAI') {
            if (!editor || editor.selection.isEmpty) { throw new Error('Select the text you want to share first.'); }
            const text = selectionOnlyCopy(editor.document.getText(), editor.selections.map(s => ({
                start: editor.document.offsetAt(s.start), end: editor.document.offsetAt(s.end)
            })));
            await vscode.env.clipboard.writeText(text);
            void vscode.window.showInformationMessage('OSSM: Copied selected text. Unselected content is hidden in the copy.');
            return;
        }
        const hint = uri ?? editor?.document.uri;
        let folder = hint ? vscode.workspace.getWorkspaceFolder(hint) : undefined;
        if (!folder) {
            const folders = vscode.workspace.workspaceFolders ?? [];
            folder = folders.length === 1 ? folders[0] : await vscode.window.showWorkspaceFolderPick();
        }
        if (!folder) { return; }
        if (folder.uri.scheme !== 'file') { throw new Error('OSSM requires a filesystem workspace.'); }
        const configured = vscode.workspace.getConfiguration('ossm').get<string>('executablePath', '');
        if (configured && !path.isAbsolute(configured)) { throw new Error('ossm.executablePath must be an absolute path.'); }
        const binary = configured || context.asAbsolutePath(path.join('bin', process.platform === 'win32' ? 'ossm.exe' : 'ossm'));
        await ready;
        try { await access(binary); } catch { throw new Error('OSSM binary is missing. Install the platform VSIX or set ossm.executablePath.'); }
        const cwd = folder.uri.fsPath;
        if (action === 'importEnv') {
            const target = uri ?? editor?.document.uri;
            if (!target || target.scheme !== 'file' || !/^\.env/.test(path.basename(target.fsPath))) {
                throw new Error('Choose a .env file to register its values.');
            }
            const relative = path.relative(cwd, target.fsPath);
            if (relative.startsWith('..') || path.isAbsolute(relative)) { throw new Error('Choose a .env file inside the selected workspace folder.'); }
            if (vscode.workspace.textDocuments.some(d => d.isDirty && d.uri.scheme === 'file' && d.uri.fsPath === target.fsPath)) {
                throw new Error('Save the .env file before registering its values.');
            }
            await runCli(binary, ['init'], cwd);
            // Only key names come back; values never leave the CLI.
            const listed = await runCli(binary, ['import', target.fsPath, '--dry-run', '--json'], cwd);
            const items = envPickItems(parseEnvKeys(listed.stdout));
            if (!items.length) {
                void vscode.window.showInformationMessage('OSSM: No values found in ' + path.basename(target.fsPath) + '.');
                return;
            }
            const picked = await vscode.window.showQuickPick(items, {
                canPickMany: true, ignoreFocusOut: true,
                title: 'OSSM: Register values from ' + path.basename(target.fsPath),
                placeHolder: 'Checked keys will be registered. Numbers, true/false and short values start unchecked.'
            });
            if (!picked || !picked.length) { return; }
            const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'OSSM: Register .env values' },
                () => runCli(binary, ['import', target.fsPath, '--keys', picked.map(p => p.label).join(',')], cwd));
            output.appendLine(result.stdout.trimEnd());
            const summary = importSummary(result.stdout);
            void vscode.window.showInformationMessage(summary
                ? `OSSM: Registered ${summary.added} value${summary.added === 1 ? '' : 's'}` + (summary.existing ? ` (${summary.existing} already registered).` : '.')
                : 'OSSM: Completed.');
            indicators.schedule(0);
            return;
        }
        if (action === 'maskSelection' || action === 'unmaskSelection') {
            if (!editor || editor.selection.isEmpty) { throw new Error('Select text to mask or unmask first.'); }
            if (vscode.workspace.getWorkspaceFolder(editor.document.uri)?.uri.toString() !== folder.uri.toString()) {
                throw new Error('Select text in the chosen workspace folder.');
            }
            const document = editor.document;
            const version = document.version;
            const selections = editor.selections.filter(s => !s.isEmpty);
            const changes = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'OSSM: ' + action }, async () => {
                const results: { range: vscode.Selection; text: string }[] = [];
                for (const range of selections) {
                    const before = document.getText(range);
                    const result = await runCli(binary, [action === 'maskSelection' ? 'mask' : 'unmask', '--stdin'], cwd, before,
                        'Selection transformation failed. Initialize the project and use OSSM core 0.2.1 or later.');
                    if (result.stdout !== before) { results.push({ range, text: result.stdout }); }
                }
                return results;
            });
            if (document.version !== version) { throw new Error('Document changed during processing. Select the text and try again.'); }
            if (!changes.length) {
                void vscode.window.showInformationMessage(action === 'maskSelection' ? 'OSSM: No registered secrets found in the selection. Add the secret first.' : 'OSSM: No registered tokens found in the selection.');
                return;
            }
            const applied = await editor.edit(builder => {
                for (const change of changes) { builder.replace(change.range, change.text); }
            }, { undoStopBefore: true, undoStopAfter: true });
            if (!applied) { throw new Error('Could not apply the edit. Select the text and try again.'); }
            void vscode.window.showInformationMessage('OSSM: Selection updated. Save when ready, or undo to revert.');
            return;
        }
        const args: string[] = [];
        let input: string | undefined;
        if (action === 'init' || action === 'list') {
            args.push(action);
        } else if (action === 'addSecret' || action === 'addSelection') {
            if (action === 'addSelection') {
                if (!editor || editor.selection.isEmpty) { throw new Error('Select text to register first.'); }
                input = editor.document.getText(editor.selection);
            } else {
                input = await vscode.window.showInputBox({ title: 'OSSM: Register Secret', password: true, ignoreFocusOut: true,
                    validateInput: v => !v || /[\r\n\t]/.test(v) ? 'Enter a nonempty single-line secret without tabs.' : undefined });
            }
            if (input === undefined) { return; }
            if (!input || /[\r\n\t]/.test(input)) { throw new Error('Secrets must be nonempty and contain no tabs or newlines.'); }
            await runCli(binary, ['init'], cwd);
            args.push('add', '--stdin');
        } else {
            const target = uri ?? (editor && vscode.workspace.getWorkspaceFolder(editor.document.uri)?.uri.toString() === folder.uri.toString() ? editor.document.uri : folder.uri);
            if (target.scheme !== 'file') { throw new Error('Choose a file or folder on disk.'); }
            const relative = path.relative(cwd, target.fsPath);
            if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
                throw new Error('Choose a target inside the selected workspace folder.');
            }
            const dirty = vscode.workspace.textDocuments.some(d => {
                if (!d.isDirty || d.uri.scheme !== 'file') { return false; }
                const rel = path.relative(target.fsPath, d.uri.fsPath);
                return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
            });
            if (dirty) { throw new Error('Save or discard unsaved changes in the target before running OSSM.'); }
            if (action === 'unmask') {
                const answer = await vscode.window.showWarningMessage('Restore original secret values into the selected file or folder?', { modal: true }, 'Restore');
                if (answer !== 'Restore') { return; }
            }
            args.push(action === 'unmask' ? 'unmask' : 'mask', '-f', target.fsPath);
            if (action === 'preview') { args.push('--dry-run'); }
        }
        const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'OSSM: ' + action }, () => runCli(binary, args, cwd, input));
        // Do not log registration inputs or command arguments.
        if (input === undefined) {
            output.appendLine(result.stdout.trimEnd());
            if (result.stderr) { output.appendLine(result.stderr.trimEnd()); }
        }
        if (result.stderr.includes('WARNING:')) {
            void vscode.window.showWarningMessage(result.stderr.trim());
        } else if (action === 'list' || action === 'preview') {
            output.show(true);
        } else {
            void vscode.window.showInformationMessage(input !== undefined ? 'OSSM: Secret registered.' : 'OSSM: Completed.');
        }
    }
    for (const action of ['init', 'addSecret', 'addSelection', 'maskSelection', 'unmaskSelection', 'copyForAI', 'mask', 'unmask', 'preview', 'list', 'importEnv']) {
        context.subscriptions.push(vscode.commands.registerCommand('ossm.' + action, async (uri?: vscode.Uri) => {
            if (busy) { void vscode.window.showWarningMessage('Another OSSM operation is running.'); return; }
            busy = true;
            try { await execute(action, uri); }
            catch (error) { void vscode.window.showErrorMessage(error instanceof Error ? error.message : 'OSSM failed.'); }
            finally { busy = false; indicators.schedule(); }
        }));
    }
}
