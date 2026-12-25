/**
 * Quyền sửa luôn tính từ role hiện tại trong DB (bot đồng bộ từ Discord),
 * không tin `canEdit` trong token vì token sống tới 7 ngày sau khi bị hạ chức.
 */
const User = require('../models/User');
const { canEditFromRoles } = require('../config/roles');

const CACHE_MS = 10 * 1000;
const cache = new Map(); // discordId -> { at, promise }

async function getCanEdit(discordId) {
  if (!discordId) return false;
  const user = await User.findOne({ discordId: String(discordId) }).select('roles inGuild').lean();
  return Boolean(user && user.inGuild !== false && canEditFromRoles(user.roles));
}

/**
 * Bản nhớ tạm cho thao tác real-time (gửi liên tục). Nhớ chính promise để các
 * thao tác đến cùng lúc chờ chung một kết quả và giữ nguyên thứ tự.
 */
function getCanEditCached(discordId) {
  const now = Date.now();
  const hit = cache.get(discordId);
  if (hit && now - hit.at < CACHE_MS) return hit.promise;
  for (const [id, entry] of cache) if (now - entry.at >= CACHE_MS) cache.delete(id);
  const entry = { at: now, promise: getCanEdit(discordId) };
  entry.promise.catch(() => { if (cache.get(discordId) === entry) cache.delete(discordId); });
  cache.set(discordId, entry);
  return entry.promise;
}

module.exports = { getCanEdit, getCanEditCached, CACHE_MS, _cache: cache };
