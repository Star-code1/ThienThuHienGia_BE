const mongoose = require('mongoose');

const dreamTeamSchema = new mongoose.Schema({
  name: { type: String, required: true },
  color: { type: String, default: '#e0b854' },
  // units: mảng các đội, mỗi đội là mảng { userId, displayName, className }
  units: { type: mongoose.Schema.Types.Mixed, default: [] },
  createdBy: { type: String },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('DreamTeam', dreamTeamSchema);
