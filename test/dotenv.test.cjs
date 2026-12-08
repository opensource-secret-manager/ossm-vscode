const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseEnvKeys, envPickItems, importSummary } = require('../out/dotenv.js');

test('env keys: suggested unregistered keys start checked, risky ones unchecked, invalid hidden', () => {
    const keys = parseEnvKeys(JSON.stringify({ keys: [
        { key: 'API_KEY', suggested: true, registered: false, reason: null },
        { key: 'OLD_KEY', suggested: true, registered: true, reason: null },
        { key: 'PORT', suggested: false, registered: false, reason: 'number' },
        { key: 'BAD', suggested: false, registered: false, reason: 'invalid' },
        { key: 'a,b', suggested: true, registered: false, reason: null }
    ] }));
    assert.deepEqual(keys.map(k => k.key), ['API_KEY', 'OLD_KEY', 'PORT', 'BAD']);
    const items = envPickItems(keys);
    assert.deepEqual(items.map(i => [i.label, i.picked]), [['API_KEY', true], ['OLD_KEY', false], ['PORT', false]]);
    assert.equal(items[1].description, 'already registered');
    assert.match(items[2].description, /^unchecked: number/);
});

test('env keys: rejects unexpected output', () => {
    assert.throws(() => parseEnvKeys('{"nope":1}'));
});

test('import summary parsing', () => {
    assert.deepEqual(importSummary('added   A\ndone: 2 added, 1 existing, 3 skipped\n'), { added: 2, existing: 1 });
    assert.equal(importSummary('garbage'), undefined);
});
