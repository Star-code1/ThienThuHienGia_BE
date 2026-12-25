/** Hàm thuần: thống kê vị trí hay đánh và tìm vị trí của một người trong đội hình. */
const { eachSlot } = require('./lineupHistory');

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Giờ khai chiến: `date` lưu 00:00Z của ngày, `time` là giờ Việt Nam ("19:30", "20h"). */
function eventStart(event) {
  const day = new Date(event && event.date);
  if (Number.isNaN(day.getTime())) return null;
  const m = String(event.time || '').match(/(\d{1,2})\s*(?:[:hg]\s*(\d{1,2})?)?/i);
  const hour = m ? Number(m[1]) : 20; // không ghi giờ thì tính 20h như bot
  const minute = m && m[2] ? Number(m[2]) : 0;
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute) - VN_OFFSET_MS);
}

/** { userId: [{ d, t, divisionName, leader }] } từ các đội hình cũ, mới nhất trước. */
function positionHistory(lineups) {
  const users = {};
  for (const lineup of lineups) {
    const seen = new Set();
    eachSlot(lineup.divisions, (s, { d, dIdx, tIdx, sIdx }) => {
      if (!/^\d+$/.test(s.userId || '') || seen.has(s.userId)) return;
      seen.add(s.userId);
      (users[s.userId] = users[s.userId] || []).push({ d: dIdx, t: tIdx, divisionName: d.divisionName || '', leader: sIdx === 0 });
    });
  }
  return users;
}

function findPosition(divisions, userId) {
  let found = null;
  eachSlot(divisions, (s, { d, t, dIdx, tIdx, sIdx }) => {
    if (found || !userId || s.userId !== userId) return;
    found = {
      divisionName: d.divisionName || `Đoàn ${dIdx + 1}`,
      divisionNote: d.note || '',
      leaderName: d.leaderName || '',
      teamName: t.teamName || `Team ${tIdx + 1}`,
      teamNote: t.note || '',
      slot: sIdx + 1,
      note: s.note || '',
      skills: (s.skills || []).map((k) => ({ name: k.name, iconUrl: k.iconUrl })),
      teammates: (t.slots || []).filter((x) => x && x.userId && x.userId !== userId).map((x) => ({ name: x.displayName || '', className: x.className || '' })),
    };
  });
  return found;
}

module.exports = { eventStart, positionHistory, findPosition };
