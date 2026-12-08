import * as vscode from 'vscode';
import * as path from 'node:path';
import { runCli } from './runner';

export interface ScanMatch { start: number; end: number; kind: 'secret' | 'token'; }
export interface ScanResult { initialized: boolean; count: number; matches: ScanMatch[]; }

/** Validate `ossm scan --stdin --json` output. Offsets are UTF-16 code units. */
export function parseScan(stdout: string, textLength: number): ScanResult {
    const data = JSON.parse(stdout);
    if (typeof data?.initialized !== 'boolean' || !Number.isInteger(data.count) || !Array.isArray(data.matches)) {
        throw new Error('Unexpected scan output');
    }
    const matches: ScanMatch[] = data.matches.filter((m: ScanMatch) =>
        Number.isInteger(m?.start) && Number.isInteger(m?.end) && m.start >= 0 && m.end > m.start && m.end <= textLength &&
        (m.kind === 'secret' || m.kind === 'token'));
    return { initialized: data.initialized, count: data.count, matches };
}

export function statusText(result: ScanResult | undefined): { text: string; tooltip: string } {
    if (!result || !result.initialized) {
        return { text: '$(unlock) OSSM', tooltip: 'OSSM: no secrets registered for this project yet. Select a value and run "OSSM: Add Selection as Secret".' };
    }
    return {
        text: '$(lock) OSSM ' + result.count,
        tooltip: `OSSM: ${result.count} registered secret${result.count === 1 ? '' : 's'} in this project. Click to list them (values stay hidden).`
    };
}

const MAX_CHARS = 4 * 1024 * 1024;

/**
 * Underlines registered secrets, highlights [[MASKED-…]] tokens and shows the registered count
 * in the status bar. The CLI returns positions only, so the extension never holds secret values.
 */
export class Indicators implements vscode.Disposable {
    private readonly secretType = vscode.window.createTextEditorDecorationType({
        textDecoration: 'underline dotted rgba(244, 71, 71, 0.9)',
        overviewRulerColor: 'rgba(244, 71, 71, 0.8)',
        overviewRulerLane: vscode.OverviewRulerLane.Right
    });
    private readonly tokenType = vscode.window.createTextEditorDecorationType({
        backgroundColor: 'rgba(61, 220, 151, 0.12)',
        borderRadius: '3px',
        overviewRulerColor: 'rgba(61, 220, 151, 0.8)',
        overviewRulerLane: vscode.OverviewRulerLane.Right
    });
    private readonly status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    private timer: ReturnType<typeof setTimeout> | undefined;
    private sequence = 0;
    private readonly disposables: vscode.Disposable[] = [];

    constructor(private readonly binary: () => Promise<string | undefined>) {
        this.status.command = 'ossm.list';
        this.disposables.push(
            vscode.window.onDidChangeActiveTextEditor(() => this.schedule(0)),
            vscode.workspace.onDidChangeTextDocument(e => {
                if (e.document === vscode.window.activeTextEditor?.document) { this.schedule(); }
            }),
            vscode.workspace.onDidChangeConfiguration(e => {
                if (e.affectsConfiguration('ossm')) { this.schedule(0); }
            })
        );
    }

    schedule(delay = 300): void {
        if (this.timer) { clearTimeout(this.timer); }
        this.timer = setTimeout(() => { this.timer = undefined; void this.refresh(); }, delay);
    }

    async refresh(): Promise<void> {
        const id = ++this.sequence;
        const editor = vscode.window.activeTextEditor;
        const enabled = vscode.workspace.getConfiguration('ossm').get<boolean>('showIndicators', true);
        const document = editor?.document;
        const folder = document && document.uri.scheme === 'file' ? vscode.workspace.getWorkspaceFolder(document.uri) : undefined;
        if (!enabled || !editor || !document || !folder || !vscode.workspace.isTrusted) {
            this.clear(editor);
            this.status.hide();
            return;
        }
        const text = document.getText();
        const version = document.version;
        let result: ScanResult | undefined;
        try {
            const binary = await this.binary();
            if (!binary) { throw new Error('missing binary'); }
            const input = text.length > MAX_CHARS ? '' : text;
            const out = await runCli(binary, ['scan', '--stdin', '--json'], folder.uri.fsPath, input, 'Scan failed.');
            result = parseScan(out.stdout, input.length);
        } catch {
            result = undefined;
        }
        // Drop stale results: a newer refresh started, or the document changed meanwhile.
        if (id !== this.sequence || editor !== vscode.window.activeTextEditor || document.version !== version) { return; }
        const at = (m: ScanMatch) => new vscode.Range(document.positionAt(m.start), document.positionAt(m.end));
        const matches = result?.matches ?? [];
        editor.setDecorations(this.secretType, matches.filter(m => m.kind === 'secret').map(m => ({
            range: at(m),
            hoverMessage: new vscode.MarkdownString('**OSSM** · registered secret. Select it and run **OSSM: Mask Selection** to replace it with a token.')
        })));
        editor.setDecorations(this.tokenType, matches.filter(m => m.kind === 'token').map(m => ({
            range: at(m),
            hoverMessage: new vscode.MarkdownString('**OSSM** · masked secret. Select it and run **OSSM: Unmask Selection** to restore the original value.')
        })));
        // Projects that never used OSSM get no status bar item.
        if (!result?.initialized) { this.status.hide(); return; }
        const { text: label, tooltip } = statusText(result);
        this.status.text = label;
        this.status.tooltip = tooltip + (text.length > MAX_CHARS ? ' (File too large to highlight.)' : '') +
            '\nProject: ' + path.basename(folder.uri.fsPath);
        this.status.show();
    }

    private clear(editor: vscode.TextEditor | undefined): void {
        editor?.setDecorations(this.secretType, []);
        editor?.setDecorations(this.tokenType, []);
    }

    dispose(): void {
        if (this.timer) { clearTimeout(this.timer); }
        for (const d of this.disposables) { d.dispose(); }
        this.secretType.dispose();
        this.tokenType.dispose();
        this.status.dispose();
    }
}
