const express = require('express');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const requireLeader = require('../middleware/requireLeader');
const SkillGroup = require('../models/SkillGroup');

const router = express.Router();
const MAX_NAME = 40;
const MAX_SKILLS = 30;

/** Trả về { value } hoặc { message } khi dữ liệu sai. */
function parseGroup(body) {
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > MAX_NAME) return { message: `Tên nhóm phải có từ 1 đến ${MAX_NAME} ký tự.` };
  const ids = body.skillIds;
  if (!Array.isArray(ids) || !ids.length) return { message: 'Hãy chọn ít nhất một kỹ năng cho nhóm.' };
  if (!ids.every((id) => typeof id === 'string' && mongoose.isValidObjectId(id))) return { message: 'Danh sách kỹ năng không hợp lệ.' };
  const skillIds = [...new Set(ids)];
  if (skillIds.length > MAX_SKILLS) return { message: `Mỗi nhóm tối đa ${MAX_SKILLS} kỹ năng.` };
  return { value: { name, skillIds } };
}

async function nameTaken(name, exceptId) {
  const groups = await SkillGroup.find().select('name').lean();
  return groups.some((g) => String(g._id) !== exceptId && g.name.toLowerCase() === name.toLowerCase());
}

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    console.error('Lỗi nhóm kỹ năng:', error);
    res.status(500).json({ message: error.message });
  }
};

router.param('id', (req, res, next, id) => (
  mongoose.isValidObjectId(id) ? next() : res.status(400).json({ message: 'ID không hợp lệ.' })
));

// GET /api/skill-groups
router.get('/', authMiddleware, handle(async (req, res) => {
  res.json(await SkillGroup.find().sort({ createdAt: 1 }).lean());
}));

const save = handle(async (req, res) => {
  const { id } = req.params;
  const { value, message } = parseGroup(req.body);
  if (message) return res.status(400).json({ message });
  if (await nameTaken(value.name, id)) return res.status(409).json({ message: `Đã có nhóm tên "${value.name}".` });
  const data = { ...value, updatedBy: req.user.nickname || req.user.username || '' };
  if (!id) return res.status(201).json(await SkillGroup.create(data));
  const group = await SkillGroup.findByIdAndUpdate(id, data, { returnDocument: 'after' });
  if (!group) return res.status(404).json({ message: 'Nhóm kỹ năng này không còn nữa.' });
  res.json(group);
});

// POST /api/skill-groups, PUT /api/skill-groups/:id
router.post('/', authMiddleware, requireLeader, save);
router.put('/:id', authMiddleware, requireLeader, save);

// DELETE /api/skill-groups/:id
router.delete('/:id', authMiddleware, requireLeader, handle(async (req, res) => {
  await SkillGroup.findByIdAndDelete(req.params.id);
  res.json({ success: true });
}));

module.exports = router;
