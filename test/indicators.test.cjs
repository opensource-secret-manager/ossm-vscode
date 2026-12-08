const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// indicators.js imports 'vscode' at load time; the pure helpers don't use it.
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'vscode' ? {} : load.call(this, request, ...rest); };
const { parseScan, statusText } = require('../out/indicators.js');
Module._load = load;

test('parseScan keeps only well-formed, in-bounds ranges', () => {
    const r = parseScan(JSON.stringify({ initialized: true, count: 2, matches: [
        { start: 0, end: 4, kind: 'secret' },
        { start: 5, end: 9, kind: 'token' },
        { start: 3, end: 3, kind: 'secret' },
        { start: 8, end: 99, kind: 'token' },
        { start: 1, end: 2, kind: 'other' }
    ] }), 10);
    assert.deepEqual(r.matches, [{ start: 0, end: 4, kind: 'secret' }, { start: 5, end: 9, kind: 'token' }]);
    assert.throws(() => parseScan('{"matches":[]}', 0));
});

test('status text', () => {
    assert.equal(statusText({ initialized: true, count: 3, matches: [] }).text, '$(lock) OSSM 3');
    assert.match(statusText({ initialized: true, count: 1, matches: [] }).tooltip, /1 registered secret in/);
    assert.equal(statusText({ initialized: false, count: 0, matches: [] }).text, '$(unlock) OSSM');
    assert.equal(statusText(undefined).text, '$(unlock) OSSM');
});
