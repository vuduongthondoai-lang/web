
const { connectDB, sql } = require('../config/db');

function authorizeRoles(...allowedRoles) {
    return async (req, res, next) => {
        try {
            // Phải chạy authenticateToken trước middleware này
            if (!req.user) {
                return res.status(401).json({
                    message: 'Authentication required'
                });
            }

            const pool = await connectDB();

            // Lấy các role hiện tại của người dùng
            const result = await pool.request()
                .input('userId', sql.Int, req.user.UserId)
                .query(`
                    SELECT r.Code
                    FROM UserRoles ur
                    INNER JOIN Roles r ON ur.RoleId = r.RoleId
                    WHERE ur.UserId = @userId
                `);

            const userRoles = result.recordset.map(
                role => role.Code
            );

            // Kiểm tra role có nằm trong danh sách được phép không
            const hasPermission = userRoles.some(
                role => allowedRoles.includes(role)
            );

            if (!hasPermission) {
                return res.status(403).json({
                    message: 'You do not have permission to access this resource'
                });
            }

            req.user.roles = userRoles;

            next();

        } catch (error) {
            console.error('Role authorization error:', error);

            return res.status(500).json({
                message: 'Internal server error'
            });
        }
    };
}

module.exports = { authorizeRoles };
