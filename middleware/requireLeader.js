const { getCanEdit } = require('../services/permissions');

/**
 * Chỉ ban quản trị (Đương Gia, Đường/Phó Đường Chủ, Trí Giả Cơ) mới được sửa.
 * Quyền kiểm tra theo role hiện tại trong DB, không theo token.
 */
module.exports = async function (req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập trước khi thực hiện thao tác này.' });
  }

  try {
    if (!(await getCanEdit(req.user.discordId))) {
      return res.status(403).json({
        success: false,
        message: 'Truy cập bị từ chối. Chỉ Đương Gia, Đường Chủ hoặc Trí Giả Cơ mới có quyền chỉnh sửa!'
      });
    }
  } catch (err) {
    console.error('[requireLeader] Lỗi kiểm tra quyền:', err.message);
    return res.status(503).json({ success: false, message: 'Chưa kiểm tra được quyền, vui lòng thử lại.' });
  }

  next();
};
