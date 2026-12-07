import { readFile, mkdir, writeFile, chmod, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
const target = process.argv[2];
const assets = { 'win32-x64': 'ossm-windows-x64.exe', 'darwin-arm64': 'ossm-macos-arm64', 'darwin-x64': 'ossm-macos-x64', 'linux-x64': 'ossm-linux-x64' };
const asset = assets[target];
if (!asset) { throw new Error('Pass win32-x64, darwin-arm64, darwin-x64, or linux-x64'); }
const bin = new URL('../bin/', import.meta.url);
await mkdir(bin, { recursive: true });
for (const name of ['ossm', 'ossm.exe', 'core-version.json']) { await rm(new URL(name, bin), { force: true }); }
const destination = new URL(target.startsWith('win32') ? 'ossm.exe' : 'ossm', bin);
if (process.env.OSSM_LOCAL_BINARY) {
    if (target !== process.platform + '-' + process.arch) { throw new Error('Local binary must match the host target'); }
    const source = path.resolve(process.env.OSSM_LOCAL_BINARY);
    const version = execFileSync(source, ['--version'], { encoding: 'utf8' }).trim();
    if (version !== 'ossm ' + pkg.ossmCoreVersion) { throw new Error('Local binary version does not match ossmCoreVersion'); }
    await copyFile(source, destination);
} else {
    const base = 'https://github.com/opensource-secret-manager/ossm-core/releases/download/v' + pkg.ossmCoreVersion;
    const fetchOk = async url => {
        const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
        if (!response.ok) { throw new Error('Download failed (' + response.status + '): ' + url); }
        return response;
    };
    const data = Buffer.from(await (await fetchOk(base + '/' + asset)).arrayBuffer());
    const expected = (await (await fetchOk(base + '/' + asset + '.sha256')).text()).trim().split(/\s+/)[0];
    if (!/^[0-9a-f]{64}$/i.test(expected) || createHash('sha256').update(data).digest('hex') !== expected.toLowerCase()) {
        throw new Error('SHA256 mismatch');
    }
    await writeFile(destination, data);
}
await chmod(destination, 0o755);
await writeFile(new URL('core-version.json', bin), JSON.stringify({ version: pkg.ossmCoreVersion, target }) + '\n');
console.log('Bundled OSSM ' + pkg.ossmCoreVersion + ' for ' + target);
