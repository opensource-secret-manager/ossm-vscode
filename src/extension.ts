import * as vscode from 'vscode';
import * as path from 'node:path';
import { access } from 'node:fs/promises';
import { runCli } from './runner';

export function activate(context: vscode.ExtensionContext): void {
    const output = vscode.window.createOutputChannel('OSSM');
    context.subscriptions.push(output);
    let busy = false;
    async function execute(action: string, uri?: vscode.Uri): Promise<void> {
        if (!vscode.workspace.isTrusted) { throw new Error('Trust this workspace before using OSSM.'); }
        const editor = vscode.window.activeTextEditor;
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
        try { await access(binary); } catch { throw new Error('OSSM binary is missing. Install the platform VSIX or set ossm.executablePath.'); }
        const cwd = folder.uri.fsPath;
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
    for (const action of ['init', 'addSecret', 'addSelection', 'mask', 'unmask', 'preview', 'list']) {
        context.subscriptions.push(vscode.commands.registerCommand('ossm.' + action, async (uri?: vscode.Uri) => {
            if (busy) { void vscode.window.showWarningMessage('Another OSSM operation is running.'); return; }
            busy = true;
            try { await execute(action, uri); }
            catch (error) { void vscode.window.showErrorMessage(error instanceof Error ? error.message : 'OSSM failed.'); }
            finally { busy = false; }
        }));
    }
}
