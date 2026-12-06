
const { connectDB, sql } = require('../config/db');

function authorizePermissions(...requiredPermissions) {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    message: 'Authentication required'
                });
            }

            const pool = await connectDB();

            // Lấy tất cả Permission của người dùng
            // thông qua các Role được gán
            const result = await pool.request()
                .input('userId', sql.Int, req.user.UserId)
                .query(`
                    SELECT DISTINCT p.Code
                    FROM UserRoles ur
                    INNER JOIN RolePermissions rp
                        ON ur.RoleId = rp.RoleId
                    INNER JOIN Permissions p
                        ON rp.PermissionId = p.PermissionId
                    WHERE ur.UserId = @userId
                `);

            const userPermissions = result.recordset.map(
                permission => permission.Code
            );

            // Kiểm tra người dùng có đủ các quyền yêu cầu không
            const hasPermission = requiredPermissions.every(
                permission => userPermissions.includes(permission)
            );

            if (!hasPermission) {
                return res.status(403).json({
                    message: 'Insufficient permissions',
                    required: requiredPermissions
                });
            }

            req.user.permissions = userPermissions;

            next();

        } catch (error) {
            console.error('Permission authorization error:', error);

            return res.status(500).json({
                message: 'Internal server error'
            });
        }
    };
}

module.exports = { authorizePermissions };
