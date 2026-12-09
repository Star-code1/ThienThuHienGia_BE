const DEFAULT_COLOR = '#e0b854';
const MAX_UNITS = 3;
const MAX_PER_UNIT = 6;

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

/** Kiểm tra + chuẩn hóa dữ liệu Dream Team. */
function validateDreamTeam(body) {
  if (!body || typeof body !== 'object') return { ok: false, message: 'Dữ liệu không hợp lệ.' };

  const name = str(body.name, 100);
  if (!name || name.length > 40) return { ok: false, message: 'Tên Dream Team phải từ 1 đến 40 ký tự.' };

  const color = typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : DEFAULT_COLOR;

  if (!Array.isArray(body.units) || body.units.length < 1 || body.units.length > MAX_UNITS) {
    return { ok: false, message: `Dream Team cần từ 1 đến ${MAX_UNITS} đội.` };
  }

  const seen = new Set();
  const units = [];
  for (const unit of body.units) {
    if (!Array.isArray(unit) || unit.length < 1 || unit.length > MAX_PER_UNIT) {
      return { ok: false, message: `Mỗi đội cần từ 1 đến ${MAX_PER_UNIT} người.` };
    }
    const members = [];
    for (const raw of unit) {
      const userId = str(raw && raw.userId, 64);
      if (!userId) return { ok: false, message: 'Thành viên thiếu userId.' };
      if (seen.has(userId)) return { ok: false, message: 'Một người không được xuất hiện hai lần trong cùng Dream Team.' };
      seen.add(userId);
      members.push({ userId, displayName: str(raw.displayName, 60), className: str(raw.className, 40) });
    }
    units.push(members);
  }
  return { ok: true, value: { name, color, units } };
}

module.exports = { validateDreamTeam, DEFAULT_COLOR };
