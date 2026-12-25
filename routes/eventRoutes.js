const express = require('express');
const router = express.Router();
const Event = require('../models/Event');

// GET /api/events/active - Event đang mở và event đã qua (bot tự đóng); event bị /xoa thì ẩn
router.get('/active', async (req, res) => {
  try {
    const events = await Event.find({ $or: [{ active: true }, { closedAt: { $ne: null } }] }).sort({ date: -1 }).lean();
    res.json(events);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;