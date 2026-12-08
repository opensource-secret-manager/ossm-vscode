import { spawn } from 'node:child_process';

export interface CliResult { stdout: string; stderr: string; }
export function runCli(executable: string, args: string[], cwd: string, input?: string, inputError = 'Secret registration failed. Initialize the store and use a nonempty single-line value.'): Promise<CliResult> {
    return new Promise((resolve, reject) => {
        const child = spawn(executable, args, { cwd, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
        let stdout = '', stderr = '', failure: Error | undefined;
        const timer = setTimeout(() => {
            failure = new Error('OSSM timed out. Check the project files before retrying.');
            child.kill();
        }, 120_000);
        const collect = (chunk: string, stream: 'stdout' | 'stderr') => {
            if (stream === 'stdout') { stdout += chunk; } else { stderr += chunk; }
            if (stdout.length + stderr.length > 8 * 1024 * 1024) {
                failure = new Error('OSSM output exceeded 8 MiB.');
                child.kill();
            }
        };
        child.stdout.setEncoding('utf8').on('data', c => collect(c, 'stdout'));
        child.stderr.setEncoding('utf8').on('data', c => collect(c, 'stderr'));
        child.stdin.on('error', () => { /* Report process exit, not stdin containing secrets. */ });
        child.on('error', () => {
            clearTimeout(timer);
            reject(new Error('Could not start OSSM. Check the bundled binary or ossm.executablePath.'));
        });
        child.on('close', code => {
            clearTimeout(timer);
            if (failure) { reject(failure); }
            else if (code !== 0) {
                reject(new Error(input === undefined ? (stderr.trim() || 'OSSM failed.') : inputError));
            } else { resolve({ stdout, stderr }); }
        });
        child.stdin.end(input);
    });
}
