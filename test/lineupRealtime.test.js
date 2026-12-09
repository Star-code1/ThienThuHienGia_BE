const test = require('node:test');
const assert = require('node:assert');
const { applyOp } = require('../services/lineupRealtime');

const mkDoc = () => ({ title: 't', divisions: [{ id: 'd1', divisionName: 'Đoàn 1', teams: [] }] });

test('op div hợp lệ với trưởng đoàn', () => {
  const doc = mkDoc();
  const ok = applyOp(doc, { t: 'div', div: 'd1', v: { divisionName: 'Đoàn 1', note: '', leaderName: 'Ly Chấn', leaderUserId: '42' } });
  assert.strictEqual(ok, true);
  assert.strictEqual(doc.divisions[0].leaderName, 'Ly Chấn');
  assert.strictEqual(doc.divisions[0].leaderUserId, '42');
});

test('op div từ chối leaderName sai kiểu', () => {
  const doc = mkDoc();
  assert.strictEqual(applyOp(doc, { t: 'div', div: 'd1', v: { divisionName: 'x', leaderName: 123 } }), false);
  assert.strictEqual(doc.divisions[0].leaderName, undefined);
});

test('op div từ chối leaderName > 60 ký tự', () => {
  const doc = mkDoc();
  assert.strictEqual(applyOp(doc, { t: 'div', div: 'd1', v: { divisionName: 'x', leaderName: 'a'.repeat(61) } }), false);
});

test('op div từ chối leaderUserId sai kiểu', () => {
  const doc = mkDoc();
  assert.strictEqual(applyOp(doc, { t: 'div', div: 'd1', v: { divisionName: 'x', leaderUserId: {} } }), false);
});

test('op div không có trường trưởng đoàn vẫn hợp lệ', () => {
  const doc = mkDoc();
  assert.strictEqual(applyOp(doc, { t: 'div', div: 'd1', v: { divisionName: 'Đoàn A', note: 'n' } }), true);
  assert.strictEqual(doc.divisions[0].divisionName, 'Đoàn A');
});
