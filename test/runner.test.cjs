const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runCli } = require('../out/runner');

test('passes stdin exactly and never uses shell interpretation', async () => {
    const secret = '#secret "quoted" & echo should-not-run';
    const r = await runCli(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], process.cwd(), secret);
    assert.equal(r.stdout, secret);
    assert.equal(r.stderr, '');
});
test('suppresses failed registration diagnostics that may contain secrets', async () => {
    await assert.rejects(runCli(process.execPath, ['-e', 'console.error("SECRET");process.exit(1)'], process.cwd(), 'SECRET'), error => {
        assert.ok(!error.message.includes('SECRET'));
        return /registration failed/.test(error.message);
    });
});
test('reports ordinary CLI errors', async () => {
    await assert.rejects(runCli(process.execPath, ['-e', 'console.error("not initialized");process.exit(1)'], process.cwd()), /not initialized/);
});
test('reports missing executable without leaking arguments', async () => {
    await assert.rejects(runCli('ossm-does-not-exist-123', [], process.cwd()), /Could not start/);
});
