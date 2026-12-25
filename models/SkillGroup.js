const mongoose = require('mongoose');

// Bộ kỹ năng đặt tên sẵn để gán nhanh cho một thành viên trong đội hình
const skillGroupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  skillIds: { type: [String], default: [] },
  updatedBy: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('SkillGroup', skillGroupSchema);
