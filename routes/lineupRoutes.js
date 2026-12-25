const express = require('express');
const authMiddleware = require('../middleware/auth');
const requireLeader = require('../middleware/requireLeader');
const router = express.Router();
const Lineup = require('../models/Lineup');
const LineupHistory = require('../models/LineupHistory');
const Event = require('../models/Event');
const Attendance = require('../models/Attendance');
const realtime = require('../services/lineupRealtime');
const history = require('../services/lineupHistory');
const { eventStart, positionHistory, findPosition } = require('../services/lineupInsights');

const RECENT_LINEUPS = 10;
const STARTED_GRACE_MS = 3 * 60 * 60 * 1000; // trận đang đánh vẫn hiện
const MAX_NEXT_EVENTS = 3;
const editorName = (user) => user.nickname || user.globalName || user.username || 'Quản trị viên';

// GET /api/lineup/me/next - Các trận sắp tới kèm vị trí của người đang đăng nhập
router.get('/me/next', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.discordId;
    const now = Date.now();
    const active = await Event.find({ active: true }).lean();
    const events = active
      .map((e) => ({ ...e, startAt: eventStart(e) }))
      .filter((e) => e.startAt && e.startAt.getTime() > now - STARTED_GRACE_MS)
      .sort((a, b) => a.startAt - b.startAt)
      .slice(0, MAX_NEXT_EVENTS);
    const ids = events.map((e) => e.messageId);
    const [votes, lineups] = await Promise.all([
      Attendance.find({ eventId: { $in: ids }, userId }).lean(),
      Lineup.find({ eventId: { $in: ids } }).lean(),
    ]);
    res.json({
      success: true,
      data: events.map((e) => {
        const vote = votes.find((v) => v.eventId === e.messageId);
        const lineup = lineups.find((l) => l.eventId === e.messageId);
        return {
          eventId: e.messageId,
          title: e.title,
          startAt: e.startAt,
          vote: vote ? vote.status : null,
          lineupReady: !!lineup && history.summarize(lineup.divisions).people > 0,
          position: lineup ? findPosition(lineup.divisions, userId) : null,
        };
      }),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/lineup/stats/positions?exclude=eventId - Vị trí hay đánh của từng người (cho gợi ý xếp đội)
router.get('/stats/positions', authMiddleware, requireLeader, async (req, res) => {
  try {
    const exclude = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    const lineups = await Lineup.find({ eventId: { $ne: exclude } }).sort({ updatedAt: -1 }).limit(RECENT_LINEUPS).lean();
    res.json({ success: true, users: positionHistory(lineups) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/lineup/:eventId/history - Danh sách bản đã lưu gần đây (chỉ tóm tắt)
router.get('/:eventId/history', authMiddleware, requireLeader, async (req, res) => {
  try {
    res.json({ success: true, data: await history.list(req.params.eventId) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/lineup/:eventId/history/:id/restore - Khôi phục một bản, bản hiện tại được giữ lại trong lịch sử
router.post('/:eventId/history/:id/restore', authMiddleware, requireLeader, async (req, res) => {
  const { eventId, id } = req.params;
  if (!/^[0-9a-f]{24}$/i.test(id)) return res.status(400).json({ message: 'Bản lưu không hợp lệ.' });
  try {
    const target = await LineupHistory.findOne({ _id: id, eventId }).lean();
    if (!target) return res.status(404).json({ message: 'Bản lưu này không còn nữa.' });

    await realtime.flush(eventId);
    const current = await Lineup.findOne({ eventId }).lean();
    if (current) await history.snapshot(eventId, current, { by: current.updatedBy, reason: 'before-restore' });

    const lineup = await Lineup.findOneAndUpdate(
      { eventId },
      { title: target.title, divisions: target.divisions, updatedBy: editorName(req.user), updatedAt: Date.now() },
      { returnDocument: 'after', upsert: true }
    );
    await realtime.replaceState(eventId, lineup.toObject());
    res.json({ success: true, message: 'Đã khôi phục đội hình.', lineup });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/lineup/:eventId - Lấy sơ đồ đội hình đã lưu của event
router.get('/:eventId', authMiddleware, async (req, res) => {
  try {
    const lineup = await Lineup.findOne({ eventId: req.params.eventId }).lean();
    res.json(lineup || null);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/lineup/:eventId - Lưu hoặc Cập nhật sơ đồ đội hình
router.post('/:eventId', authMiddleware, requireLeader, async (req, res) => {
  const { eventId } = req.params;
  const { title, divisions } = req.body;
  const updatedBy = editorName(req.user);

  if (!Array.isArray(divisions)) {
    return res.status(400).json({ message: 'divisions phải là một mảng.' });
  }
  if (title !== undefined && (typeof title !== 'string' || title.length > 200)) {
    return res.status(400).json({ message: 'Tiêu đề không hợp lệ.' });
  }

  try {
    const lineup = await Lineup.findOneAndUpdate(
      { eventId },
      { title, divisions, updatedBy, updatedAt: Date.now() },
      { returnDocument: 'after', upsert: true } // Nếu chưa có thì tự tạo mới
    );

    // Đồng bộ lại cho những người đang mở sơ đồ này (real-time)
    realtime.replaceState(eventId, lineup.toObject()).catch(() => {});

    history.snapshot(eventId, lineup.toObject(), { by: updatedBy, reason: 'save' })
      .catch((e) => console.error('[lineup] lưu lịch sử lỗi:', e.message));

    // Lưu thành công và trả về dữ liệu (KHÔNG tự động gửi thông báo DM khi nhấn lưu)
    res.json(lineup);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/lineup/:eventId/notify - Nút riêng: Kích hoạt gửi thông báo đội hình đến thành viên qua Discord DM
router.post('/:eventId/notify', authMiddleware, requireLeader, async (req, res) => {
  const { eventId } = req.params;

  try {
    await realtime.flush(eventId); // đảm bảo thay đổi real-time đã nằm trong DB
    const lineup = await Lineup.findOne({ eventId });
    if (!lineup) {
      return res.status(404).json({ message: 'Không tìm thấy sơ đồ đội hình của chiến kỳ này.' });
    }

    const now = new Date();
    lineup.notifyRequestedAt = now;
    await lineup.save();

    // Bot tự nhận yêu cầu qua MongoDB (theo dõi notifyRequestedAt)
    res.json({
      success: true,
      message: 'Đã gửi yêu cầu truyền tin đội hình đến các thành viên qua Discord DM.',
      notifyRequestedAt: now,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;