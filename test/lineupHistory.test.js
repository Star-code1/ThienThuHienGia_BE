process.env.JWT_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert');
const LineupHistory = require('../models/LineupHistory');
const history = require('../services/lineupHistory');
const { applyOps } = require('../services/lineupRealtime');
const { eventStart, positionHistory, findPosition } = require('../services/lineupInsights');

const slot = (userId, i = 0) => ({ slotIndex: i, userId, displayName: userId ? `N${userId}` : '', skills: [] });
const team = (id, users) => ({ id, teamName: id, slots: users.map((u, i) => slot(u, i)) });
const doc = (users = ['1', '2', '3', '4']) => ({ title: 'T', divisions: [{ id: 'd1', divisionName: 'Đoàn 1', teams: [team('t1', users), team('t2', [null, null])] }] });

// ---- DB giả ----
let rows;
let n;
const q = (list) => { const o = { sort: () => o, skip: (k) => q(list.slice(k)), limit: (k) => q(list.slice(0, k)), select: () => o, lean: async () => list }; return o; };
const newest = (eventId) => rows.filter((r) => r.eventId === eventId).slice().reverse();
LineupHistory.findOne = ({ eventId }) => ({ sort: () => ({ lean: async () => newest(eventId)[0] || null }) });
LineupHistory.find = ({ eventId }) => q(newest(eventId));
LineupHistory.create = async (d) => { const r = { _id: String(++n), savedAt: new Date(), ...JSON.parse(JSON.stringify(d)) }; rows.push(r); return r; };
LineupHistory.deleteMany = async ({ _id }) => { rows = rows.filter((r) => !_id.$in.includes(r._id)); };
test.beforeEach(() => { rows = []; n = 0; });

test('snapshot: bỏ bản trống và bản trùng (khác id/thu gọn vẫn là trùng), giữ 20 bản mới nhất', async () => {
  assert.strictEqual(await history.snapshot('e', doc([null])), null);
  assert.ok(await history.snapshot('e', doc()));
  const same = doc();
  same.divisions[0].id = 'khac';
  same.divisions[0].isCollapsed = true;
  assert.strictEqual(await history.snapshot('e', same), null);
  for (let i = 10; i < 40; i++) await history.snapshot('e', doc([String(i)]));
  assert.strictEqual(rows.length, history.KEEP);
  const list = await history.list('e');
  assert.strictEqual(rows[rows.length - 1]._id, list[0].id);
  assert.deepStrictEqual([list[0].people, list[0].teams, list[0].divisions], [1, 2, 1]);
  assert.strictEqual(list[0].divisions.length, undefined); // chỉ tóm tắt
});

const clearSlot = (si) => ({ t: 'slot', div: 'd1', team: 't1', si, v: slot(null, si) });

test('applyOps: xoá nhiều người hoặc xoá team thì trả bản trước thay đổi', () => {
  let d = doc();
  let r = applyOps(d, [clearSlot(0), clearSlot(1), clearSlot(2)]);
  assert.strictEqual(history.summarize(r.before.divisions).people, 4);
  assert.strictEqual(history.summarize(d.divisions).people, 1);

  d = doc();
  r = applyOps(d, [{ t: 'teams', div: 'd1', v: [team('t1', ['1'])] }]);
  assert.strictEqual(r.before.divisions[0].teams.length, 2);
});

test('applyOps: sửa nhỏ không chụp, trừ khi đã đến hạn; op sai không gây chụp', () => {
  assert.strictEqual(applyOps(doc(), [clearSlot(0)]).before, null);
  assert.ok(applyOps(doc(), [clearSlot(0)], { snapshotDue: true }).before);
  const r = applyOps(doc(), [clearSlot(99)], { snapshotDue: true });
  assert.deepStrictEqual([r.before, r.failed, r.applied.length], [null, true, 0]);
});

test('eventStart: giờ Việt Nam', () => {
  const at = (time) => eventStart({ date: '2026-12-26T00:00:00Z', time }).toISOString();
  assert.strictEqual(at('19:30'), '2026-12-26T12:30:00.000Z');
  assert.strictEqual(at('20h'), '2026-12-26T13:00:00.000Z');
  assert.strictEqual(at('20h15'), '2026-12-26T13:15:00.000Z');
  assert.strictEqual(at('9:05 tối'), '2026-12-26T02:05:00.000Z');
  assert.strictEqual(eventStart({ date: 'x' }), null);
});

test('positionHistory / findPosition', () => {
  const a = doc(['1', 'ext_9']);
  assert.deepStrictEqual(positionHistory([a, a]), { 1: [{ d: 0, t: 0, divisionName: 'Đoàn 1', leader: true }, { d: 0, t: 0, divisionName: 'Đoàn 1', leader: true }] });
  const p = findPosition(doc().divisions, '2');
  assert.deepStrictEqual([p.divisionName, p.teamName, p.slot, p.teammates.length], ['Đoàn 1', 't1', 2, 3]);
  assert.strictEqual(findPosition(doc().divisions, '404'), null);
});
