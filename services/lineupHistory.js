/** Lịch sử đội hình: giữ KEEP bản gần nhất mỗi chiến kỳ, bỏ qua bản trùng nội dung. */
const LineupHistory = require('../models/LineupHistory');

const KEEP = 20;

function eachSlot(divisions, fn) {
  (divisions || []).forEach((d, dIdx) => ((d && d.teams) || []).forEach((t, tIdx) => ((t && t.slots) || []).forEach((s, sIdx) => {
    if (s) fn(s, { d, t, dIdx, tIdx, sIdx });
  })));
}

/** Đếm đoàn / team / người của một sơ đồ. */
function summarize(divisions) {
  let people = 0;
  eachSlot(divisions, (s) => { if (s.userId) people += 1; });
  const list = divisions || [];
  return { divisions: list.length, teams: list.reduce((n, d) => n + ((d && d.teams) || []).length, 0), people };
}

/** Chữ ký nội dung, không phụ thuộc id nội bộ, thứ tự khóa hay trạng thái thu gọn. */
function signature({ title, divisions }) {
  return JSON.stringify([title || '', (divisions || []).map((d) => [
    d.divisionName || '', d.note || '', d.leaderName || '', d.leaderUserId || '',
    (d.teams || []).map((t) => [t.teamName || '', t.teamTag || '', t.note || '',
      (t.slots || []).map((s) => (s ? [s.userId || '', s.displayName || '', s.className || '', s.note || '', !!s.isLeader, !!s.isChecked,
        (s.skills || []).map((k) => k.name || '')] : null))]),
  ])]);
}

/** Chụp một bản. Trả về bản ghi mới, hoặc null nếu trống / trùng bản mới nhất. */
async function snapshot(eventId, state, { by = '', reason = 'auto' } = {}) {
  if (!state || summarize(state.divisions).people === 0) return null;
  const latest = await LineupHistory.findOne({ eventId }).sort({ savedAt: -1, _id: -1 }).lean();
  if (latest && signature(latest) === signature(state)) return null;
  const doc = await LineupHistory.create({ eventId, title: state.title, divisions: state.divisions, savedBy: by || '', reason });
  const old = await LineupHistory.find({ eventId }).sort({ savedAt: -1, _id: -1 }).skip(KEEP).select('_id').lean();
  if (old.length) await LineupHistory.deleteMany({ _id: { $in: old.map((o) => o._id) } });
  return doc;
}

async function list(eventId) {
  const rows = await LineupHistory.find({ eventId }).sort({ savedAt: -1, _id: -1 }).limit(KEEP).lean();
  return rows.map((r) => ({
    id: String(r._id), title: r.title, savedBy: r.savedBy, savedAt: r.savedAt, reason: r.reason, ...summarize(r.divisions),
  }));
}

module.exports = { KEEP, eachSlot, summarize, signature, snapshot, list };
