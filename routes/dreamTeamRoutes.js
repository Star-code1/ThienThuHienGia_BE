const express = require('express');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const requireLeader = require('../middleware/requireLeader');
const DreamTeam = require('../models/DreamTeam');
const { validateDreamTeam } = require('../services/dreamTeamValidation');

const router = express.Router();

const authorOf = (req) => (req.user && (req.user.nickname || req.user.username)) || '';

// GET /api/dream-teams
router.get('/', authMiddleware, async (req, res) => {
  try {
    res.json(await DreamTeam.find().sort({ name: 1 }).lean());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/dream-teams
router.post('/', authMiddleware, requireLeader, async (req, res) => {
  const v = validateDreamTeam(req.body);
  if (!v.ok) return res.status(400).json({ message: v.message });
  try {
    const doc = await DreamTeam.create({ ...v.value, createdBy: authorOf(req) });
    res.status(201).json(doc);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/dream-teams/:id
router.put('/:id', authMiddleware, requireLeader, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  const v = validateDreamTeam(req.body);
  if (!v.ok) return res.status(400).json({ message: v.message });
  try {
    const doc = await DreamTeam.findByIdAndUpdate(
      req.params.id,
      { ...v.value, updatedAt: Date.now() },
      { new: true }
    );
    if (!doc) return res.status(404).json({ message: 'Không tìm thấy Dream Team.' });
    res.json(doc);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/dream-teams/:id
router.delete('/:id', authMiddleware, requireLeader, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  try {
    const doc = await DreamTeam.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Không tìm thấy Dream Team.' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
