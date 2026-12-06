
const express = require('express');
const router = express.Router();

const { connectDB, sql } = require('../config/db');

const { authenticateToken } =
    require('../middleware/auth.middleware');

const { authorizePermissions } =
    require('../middleware/permission.middleware');

// ==========================================
// 1. GET ROLES OF A USER
// ==========================================
router.get(
    '/:userId',
    authenticateToken,
    authorizePermissions('roles.read'),
    async (req, res) => {
        try {
            const userId = Number(req.params.userId);

            if (!Number.isInteger(userId) || userId <= 0) {
                return res.status(400).json({
                    message: 'Invalid user ID'
                });
            }

            const pool = await connectDB();

            const result = await pool.request()
                .input('userId', sql.Int, userId)
                .query(`
                    SELECT
                        r.RoleId,
                        r.Code,
                        r.Name,
                        ur.AssignedAt
                    FROM UserRoles ur
                    INNER JOIN Roles r ON ur.RoleId = r.RoleId
                    WHERE ur.UserId = @userId
                    ORDER BY r.RoleId
                `);

            res.json({
                message: 'User roles retrieved successfully',
                data: result.recordset
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({
                message: 'Server error'
            });
        }
    }
);

// ==========================================
// 2. ASSIGN ROLE TO USER
// ==========================================
router.post(
    '/:userId',
    authenticateToken,
    authorizePermissions('roles.manage'),
    async (req, res) => {
        try {
            const userId = Number(req.params.userId);
            const { roleId } = req.body;

            if (!Number.isInteger(userId) || userId <= 0 ||
                !Number.isInteger(Number(roleId)) ||
                Number(roleId) <= 0) {
                return res.status(400).json({
                    message: 'Invalid user ID or role ID'
                });
            }

            const pool = await connectDB();

            const user = await pool.request()
                .input('userId', sql.Int, userId)
                .query(`
                    SELECT UserId
                    FROM Users
                    WHERE UserId = @userId
                      AND Status = 'active'
                `);

            if (user.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Active user not found'
                });
            }

            const role = await pool.request()
                .input('roleId', sql.Int, Number(roleId))
                .query(`
                    SELECT RoleId
                    FROM Roles
                    WHERE RoleId = @roleId
                `);

            if (role.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            const existing = await pool.request()
                .input('userId', sql.Int, userId)
                .input('roleId', sql.Int, Number(roleId))
                .query(`
                    SELECT UserId
                    FROM UserRoles
                    WHERE UserId = @userId
                      AND RoleId = @roleId
                `);

            if (existing.recordset.length > 0) {
                return res.status(409).json({
                    message: 'User already has this role'
                });
            }

            await pool.request()
                .input('userId', sql.Int, userId)
                .input('roleId', sql.Int, Number(roleId))
                .query(`
                    INSERT INTO UserRoles (UserId, RoleId)
                    VALUES (@userId, @roleId)
                `);

            res.status(201).json({
                message: 'Role assigned successfully'
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({
                message: 'Server error'
            });
        }
    }
);

// ==========================================
// 3. REVOKE ROLE FROM USER
// ==========================================
router.delete(
    '/:userId/:roleId',
    authenticateToken,
    authorizePermissions('roles.manage'),
    async (req, res) => {
        try {
            const userId = Number(req.params.userId);
            const roleId = Number(req.params.roleId);

            if (!Number.isInteger(userId) || userId <= 0 ||
                !Number.isInteger(roleId) || roleId <= 0) {
                return res.status(400).json({
                    message: 'Invalid user ID or role ID'
                });
            }

            const pool = await connectDB();

            // Không cho phép tự thu hồi super_admin cuối cùng
            const roleInfo = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT Code
                    FROM Roles
                    WHERE RoleId = @roleId
                `);

            if (roleInfo.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            if (roleInfo.recordset[0].Code === 'super_admin') {
                const countResult = await pool.request()
                    .input('roleId', sql.Int, roleId)
                    .query(`
                        SELECT COUNT(*) AS Total
                        FROM UserRoles ur
                        INNER JOIN Users u ON ur.UserId = u.UserId
                        WHERE ur.RoleId = @roleId
                          AND u.Status = 'active'
                    `);

                if (countResult.recordset[0].Total <= 1) {
                    return res.status(409).json({
                        message: 'Cannot revoke the last active super_admin'
                    });
                }
            }

            const result = await pool.request()
                .input('userId', sql.Int, userId)
                .input('roleId', sql.Int, roleId)
                .query(`
                    DELETE FROM UserRoles
                    WHERE UserId = @userId
                      AND RoleId = @roleId
                `);

            if (result.rowsAffected[0] === 0) {
                return res.status(404).json({
                    message: 'User does not have this role'
                });
            }

            res.json({
                message: 'Role revoked successfully'
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({
                message: 'Server error'
            });
        }
    }
);

module.exports = router;
