process.env.JWT_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const jwt = require('jsonwebtoken');
const R = require('../config/roles');
const User = require('../models/User');
const SkillGroup = require('../models/SkillGroup');

const roles = { lead: R.ROLE_TRI_GIA_CO, member: R.ROLE_BANG_CHUNG };
const q = (v) => { const o = { select: () => o, sort: () => o, lean: async () => v, then: (a, b) => Promise.resolve(v).then(a, b) }; return o; };
User.findOne = ({ discordId }) => q({ roles: [roles[discordId]], inGuild: true });

let groups;
SkillGroup.find = () => q(groups);
SkillGroup.create = async (d) => { const g = { _id: 'a'.repeat(23) + groups.length, ...d }; groups.push(g); return g; };
SkillGroup.findByIdAndUpdate = async (id, d) => { const g = groups.find((x) => x._id === id); return g ? Object.assign(g, d) : null; };
SkillGroup.findByIdAndDelete = async (id) => { groups = groups.filter((x) => x._id !== id); };

const S1 = '1'.repeat(24);
const S2 = '2'.repeat(24);
let server;
const call = async (method, path, body, as = 'lead') => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/g${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(as ? { Authorization: `Bearer ${jwt.sign({ discordId: as }, 'test-secret')}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

test.before(async () => {
  const app = express().use(express.json()).use('/g', require('../routes/skillGroupRoutes'));
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
});
test.after(() => server.close());
test.beforeEach(() => { groups = []; });

test('tạo, sửa, xoá nhóm; bỏ kỹ năng trùng, chuẩn hoá tên', async () => {
  const made = await call('POST', '', { name: '  Bộ   Tank ', skillIds: [S1, S1, S2] });
  assert.strictEqual(made.status, 201);
  assert.deepStrictEqual([made.body.name, made.body.skillIds], ['Bộ Tank', [S1, S2]]);
  const id = made.body._id;
  assert.strictEqual((await call('PUT', `/${id}`, { name: 'bộ tank', skillIds: [S2] })).status, 200); // đổi hoa/thường của chính nó
  assert.deepStrictEqual(groups[0].skillIds, [S2]);
  assert.strictEqual((await call('DELETE', `/${id}`)).status, 200);
  assert.strictEqual((await call('PUT', `/${id}`, { name: 'x', skillIds: [S1] })).status, 404);
});

test('từ chối dữ liệu sai và tên trùng', async () => {
  for (const body of [{ name: ' ', skillIds: [S1] }, { name: 'a'.repeat(41), skillIds: [S1] }, { name: 'x', skillIds: [] }, { name: 'x', skillIds: ['sai'] }, { name: 'x', skillIds: [{ $ne: 1 }] }, { name: 'x' }]) {
    assert.strictEqual((await call('POST', '', body)).status, 400, JSON.stringify(body));
  }
  await call('POST', '', { name: 'Tank', skillIds: [S1] });
  assert.strictEqual((await call('POST', '', { name: 'TANK', skillIds: [S1] })).status, 409);
  assert.strictEqual((await call('PUT', '/sai', { name: 'x', skillIds: [S1] })).status, 400);
});

test('thành viên chỉ được xem, khách thì không', async () => {
  assert.strictEqual((await call('GET', '', null, 'member')).status, 200);
  assert.strictEqual((await call('POST', '', { name: 'x', skillIds: [S1] }, 'member')).status, 403);
  assert.strictEqual((await call('DELETE', `/${S1}`, null, 'member')).status, 403);
  assert.strictEqual((await call('GET', '', null, null)).status, 401);
});
