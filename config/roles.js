// Nguồn duy nhất cho role chức vị trên Discord (giữ khớp với bot: src/shared/staff.js)
const ROLE_DUONG_GIA = '1438965974345842768';
const ROLE_DUONG_CHU = '1438966724082012290'; // Đường / Phó Đường Chủ
const ROLE_TRI_GIA_CO = '1438967478200963237';
const ROLE_BANG_CHUNG = '1438967271149146302';

// Thứ tự từ cao xuống thấp
const ROLE_NAMES = [
  [ROLE_DUONG_GIA, 'Đương Gia'],
  [ROLE_DUONG_CHU, 'Đường Chủ'],
  [ROLE_TRI_GIA_CO, 'Trí Giả Cơ'],
  [ROLE_BANG_CHUNG, 'Bang Chúng'],
];
const EDITOR_ROLE_IDS = [ROLE_DUONG_GIA, ROLE_DUONG_CHU, ROLE_TRI_GIA_CO];

const has = (roleIds, id) => Array.isArray(roleIds) && roleIds.includes(id);

/** Được sửa trên web: Đương Gia, Đường/Phó Đường Chủ, Trí Giả Cơ */
const canEditFromRoles = (roleIds) => EDITOR_ROLE_IDS.some((id) => has(roleIds, id));
/** Được đăng nhập web: Bang Chúng hoặc ban quản trị */
const isMemberFromRoles = (roleIds) => has(roleIds, ROLE_BANG_CHUNG) || canEditFromRoles(roleIds);
/** Đổi ID role thành tên hiển thị, chức cao đứng trước */
const roleNamesFromIds = (roleIds) => ROLE_NAMES.filter(([id]) => has(roleIds, id)).map(([, name]) => name);

module.exports = {
  ROLE_DUONG_GIA, ROLE_DUONG_CHU, ROLE_TRI_GIA_CO, ROLE_BANG_CHUNG,
  canEditFromRoles, isMemberFromRoles, roleNamesFromIds,
};
