const { test } = require('node:test');
const assert = require('node:assert/strict');
const { selectionOnlyCopy } = require('../out/share');
test('AI copy includes only allowed text and hides both sides', () => {
    const result = selectionOnlyCopy('SECRET_A public SECRET_B', [{ start: 9, end: 15 }]);
    assert.ok(result.includes('public'));
    assert.ok(!result.includes('SECRET_A'));
    assert.ok(!result.includes('SECRET_B'));
    assert.equal(result.split('[OSSM: unselected content hidden]').length, 3);
});
test('multiple selections merge overlap and exclude all gaps', () => {
    assert.equal(selectionOnlyCopy('ABC private XYZ', [{start: 12,end: 15}, {start: 0,end: 2}, {start: 1,end: 3}]),
        'ABC\n[OSSM: unselected content hidden]\nXYZ');
});
test('whole-document selection is unchanged and empty selections are rejected', () => {
    assert.equal(selectionOnlyCopy('한글\ntext', [{start:0,end:7}]), '한글\ntext');
    assert.throws(() => selectionOnlyCopy('secret', []), /Select/);
    assert.throws(() => selectionOnlyCopy('secret', [{start:-1,end:3}]), /Invalid/);
});
