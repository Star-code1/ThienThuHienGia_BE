const test = require('node:test');
const assert = require('node:assert');
const { validateDreamTeam } = require('../services/dreamTeamValidation');

const m = (id, name = 'A') => ({ userId: String(id), displayName: name, className: 'Tố Vấn' });
const six = (from) => [0, 1, 2, 3, 4, 5].map((i) => m(from + i));

test('hợp lệ: chuẩn hóa tên', () => {
  const r = validateDreamTeam({ name: ' Kiếm Vũ ', color: '#e0b854', units: [[m(1)]] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.value.name, 'Kiếm Vũ');
  assert.strictEqual(r.value.color, '#e0b854');
});

test('màu sai -> dùng mặc định', () => {
  const r = validateDreamTeam({ name: 'X', color: 'red', units: [[m(1)]] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.value.color, '#e0b854');
});

test('từ chối tên rỗng / quá 40 ký tự', () => {
  assert.strictEqual(validateDreamTeam({ name: '  ', units: [[m(1)]] }).ok, false);
  assert.strictEqual(validateDreamTeam({ name: 'a'.repeat(41), units: [[m(1)]] }).ok, false);
});

test('từ chối units rỗng / 4 units / unit 7 người / unit rỗng', () => {
  assert.strictEqual(validateDreamTeam({ name: 'X', units: [] }).ok, false);
  assert.strictEqual(validateDreamTeam({ name: 'X', units: [six(1), six(10), six(20), six(30)] }).ok, false);
  assert.strictEqual(validateDreamTeam({ name: 'X', units: [[...six(1), m(99)]] }).ok, false);
  assert.strictEqual(validateDreamTeam({ name: 'X', units: [[]] }).ok, false);
});

test('từ chối userId trùng trong cùng Dream Team (kể cả khác unit)', () => {
  assert.strictEqual(validateDreamTeam({ name: 'X', units: [[m(1), m(1)]] }).ok, false);
  assert.strictEqual(validateDreamTeam({ name: 'X', units: [[m(1)], [m(1)]] }).ok, false);
});

test('chấp nhận tối đa 3 units × 6 người', () => {
  const r = validateDreamTeam({ name: 'X', units: [six(1), six(10), six(20)] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.value.units.length, 3);
});
