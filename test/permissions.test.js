process.env.JWT_SECRET = 'test-secret';
process.env.ALLOWED_GUILD_ID = 'g1';
process.env.DISCORD_BOT_TOKEN = 'bot';
process.env.DISCORD_CLIENT_ID = 'c';
process.env.DISCORD_CLIENT_SECRET = 's';

const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const MatchAnalysis = require('../models/MatchAnalysis');
const Lineup = require('../models/Lineup');
const R = require('../config/roles');
const permissions = require('../services/permissions');

// ---- DB giả: chỉ những hàm các route dùng ----
let users;
let updates;
const query = (value) => {
  const q = { select: () => q, sort: () => q, lean: async () => value, then: (a, b) => Promise.resolve(value).then(a, b) };
  return q;
};
User.findOne = ({ discordId }) => query(users[discordId] || null);
User.find = () => query(Object.values(users));
User.findOneAndUpdate = async (filter, data) => { updates.push(data); return { _id: 'id1', ...data }; };
MatchAnalysis.find = () => query([]);
Lineup.findOneAndUpdate = async () => ({ toObject: () => ({ divisions: [] }) });

const app = express();
app.use(express.json());
app.use('/auth', require('../routes/authRoutes'));
app.use('/guild', require('../routes/guildRoutes'));
app.use('/match', require('../routes/matchAnalysisRoutes'));
app.use('/lineup', require('../routes/lineupRoutes'));

let server;
let base;
test.before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
test.beforeEach(() => { users = {}; updates = []; permissions._cache.clear(); });

// Token cũ luôn ghi canEdit: true để chứng minh server không còn tin nó
const tokenOf = (discordId) => jwt.sign({ discordId, canEdit: true }, 'test-secret');
const call = (method, path, { as, body } = {}) => fetch(base + path, {
  method,
  headers: { 'Content-Type': 'application/json', ...(as ? { Authorization: `Bearer ${tokenOf(as)}` } : {}) },
  body: body && JSON.stringify(body),
});
const save = (as) => call('POST', '/lineup/e1', { as, body: { title: 't', divisions: [] } });

test('sửa đội hình: Đương Gia, Đường Chủ, Trí Giả Cơ được; Bang Chúng không', async () => {
  users = {
    dg: { roles: [R.ROLE_DUONG_GIA], inGuild: true },
    dc: { roles: [R.ROLE_DUONG_CHU], inGuild: true },
    tgc: { roles: [R.ROLE_TRI_GIA_CO], inGuild: true },
    bc: { roles: [R.ROLE_BANG_CHUNG], inGuild: true },
  };
  assert.strictEqual((await save('dg')).status, 200);
  assert.strictEqual((await save('dc')).status, 200);
  assert.strictEqual((await save('tgc')).status, 200);
  assert.strictEqual((await save('bc')).status, 403);
});

test('bị hạ chức hoặc rời server: token cũ còn canEdit vẫn bị từ chối ngay', async () => {
  users = { u: { roles: [R.ROLE_DUONG_CHU], inGuild: true } };
  assert.strictEqual((await save('u')).status, 200);
  users.u = { roles: [R.ROLE_BANG_CHUNG], inGuild: true };
  assert.strictEqual((await save('u')).status, 403);
  users.u = { roles: [R.ROLE_DUONG_CHU], inGuild: false };
  assert.strictEqual((await save('u')).status, 403);
  assert.strictEqual((await save('khong-co')).status, 403);
});

test('ghi dữ liệu trận đấu cũng kiểm tra quyền từ DB', async () => {
  users = { bc: { roles: [R.ROLE_BANG_CHUNG], inGuild: true } };
  for (const [m, p] of [['POST', '/match'], ['PUT', '/match/1'], ['DELETE', '/match/1'], ['POST', '/match/upload-image']]) {
    assert.strictEqual((await call(m, p, { as: 'bc', body: {} })).status, 403, `${m} ${p}`);
  }
});

test('danh sách thành viên và trận đấu cần đăng nhập; số đệ tử thì công khai', async () => {
  users = { bc: { discordId: 'bc', username: 'x', roles: [R.ROLE_BANG_CHUNG], inGuild: true } };
  assert.strictEqual((await call('GET', '/guild/members')).status, 401);
  assert.strictEqual((await call('GET', '/match')).status, 401);
  assert.strictEqual((await call('GET', '/guild/members', { as: 'bc' })).status, 200);
  assert.strictEqual((await call('GET', '/match', { as: 'bc' })).status, 200);
  assert.deepStrictEqual(await (await call('GET', '/guild/stats')).json(), { success: true, totalBangChungMembers: 1 });
});

test('/auth/me trả quyền và chức vị theo role hiện tại', async () => {
  users = { u: { discordId: 'u', roles: [R.ROLE_BANG_CHUNG, R.ROLE_TRI_GIA_CO], inGuild: true, canEdit: false } };
  const { user } = await (await call('GET', '/auth/me', { as: 'u' })).json();
  assert.strictEqual(user.canEdit, true);
  assert.strictEqual(user.primaryRole, 'Trí Giả Cơ');
  assert.deepStrictEqual(user.roles, ['Trí Giả Cơ', 'Bang Chúng']);
});

test('đăng nhập web lưu ID role, không ghi đè bằng tên chức vị', async (t) => {
  t.mock.method(axios, 'post', async () => ({ data: { access_token: 'a' } }));
  t.mock.method(axios, 'get', async (url) => (url.endsWith('/users/@me')
    ? { data: { id: '123', username: 'an' } }
    : { data: { nick: 'An', roles: [R.ROLE_BANG_CHUNG, 'khac'] } }));
  const res = await call('POST', '/auth/discord', { body: { code: 'x' } });
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(updates[0].roles, [R.ROLE_BANG_CHUNG, 'khac']);
  assert.deepStrictEqual(updates[0].roleNames, ['Bang Chúng']);
  assert.deepStrictEqual((await res.json()).user.roles, ['Bang Chúng']);
});

test('Discord bị chặn: đăng nhập bằng role đã đồng bộ, giữ biệt danh trong bang', async (t) => {
  users = { 123: { discordId: '123', nickname: 'Biệt Danh', roles: [R.ROLE_BANG_CHUNG], inGuild: true } };
  t.mock.method(axios, 'post', async () => ({ data: { access_token: 'a' } }));
  t.mock.method(axios, 'get', async (url) => {
    if (url.endsWith('/users/@me')) return { data: { id: '123', username: 'an' } };
    throw Object.assign(new Error('blocked'), { response: { status: 429 } });
  });
  const res = await call('POST', '/auth/discord', { body: { code: 'x' } });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(updates[0].nickname, 'Biệt Danh');
});

test('getCanEditCached: lỗi DB không bị nhớ lại', async (t) => {
  const m = t.mock.method(User, 'findOne', () => { throw new Error('db'); });
  await assert.rejects(permissions.getCanEditCached('u'));
  m.mock.restore();
  users = { u: { roles: [R.ROLE_DUONG_GIA], inGuild: true } };
  assert.strictEqual(await permissions.getCanEditCached('u'), true);
});
