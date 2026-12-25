const mongoose = require('mongoose');

// Bản chụp đội hình để khôi phục khi lỡ tay xoá/ghi đè. Tự xoá sau 90 ngày.
const lineupHistorySchema = new mongoose.Schema({
  eventId: { type: String, required: true },
  title: { type: String, default: '' },
  divisions: { type: Array, default: [] },
  savedBy: { type: String, default: '' },
  reason: { type: String, enum: ['save', 'auto', 'before-restore'], default: 'auto' },
  savedAt: { type: Date, default: Date.now, expires: 90 * 24 * 60 * 60 },
}, { minimize: false });

lineupHistorySchema.index({ eventId: 1, savedAt: -1 });

module.exports = mongoose.model('LineupHistory', lineupHistorySchema);
