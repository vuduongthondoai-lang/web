
const express = require('express');
const router = express.Router();

const { connectDB, sql } = require('../config/db');

const { authenticateToken } =
    require('../middleware/auth.middleware');

const { authorizePermissions } =
    require('../middleware/permission.middleware');

// ==========================================
// 1. GET ALL USERS
// ==========================================
router.get(
    '/',
    authenticateToken,
    authorizePermissions('users.read'),
    async (req, res) => {
        try {
            const pool = await connectDB();

            const result = await pool.request().query(`
                SELECT
                    u.UserId,
                    u.Email,
                    u.FullName,
                    u.Phone,
                    u.Status,
                    u.CreatedAt,
                    STRING_AGG(r.Code, ', ') AS Roles
                FROM Users u
                LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
                LEFT JOIN Roles r ON ur.RoleId = r.RoleId
                WHERE u.Status <> 'deleted'
                GROUP BY
                    u.UserId,
                    u.Email,
                    u.FullName,
                    u.Phone,
                    u.Status,
                    u.CreatedAt
                ORDER BY u.UserId DESC
            `);

            res.json({
                message: 'Users retrieved successfully',
                data: result.recordset
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 2. GET USER BY ID
// ==========================================
router.get(
    '/:id',
    authenticateToken,
    authorizePermissions('users.read'),
    async (req, res) => {
        try {
            const userId = Number(req.params.id);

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
                        UserId, Email, FullName, Phone,
                        Status, CreatedAt, LastLoginAt
                    FROM Users
                    WHERE UserId = @userId
                      AND Status <> 'deleted'
                `);

            if (result.recordset.length === 0) {
                return res.status(404).json({
                    message: 'User not found'
                });
            }

            res.json({
                message: 'User retrieved successfully',
                data: result.recordset[0]
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 3. UPDATE USER
// ==========================================
router.put(
    '/:id',
    authenticateToken,
    authorizePermissions('users.update'),
    async (req, res) => {
        try {
            const userId = Number(req.params.id);
            const { fullName, phone, status } = req.body;

            if (!Number.isInteger(userId) || userId <= 0) {
                return res.status(400).json({
                    message: 'Invalid user ID'
                });
            }

            if (!fullName && phone === undefined && !status) {
                return res.status(400).json({
                    message: 'No update information provided'
                });
            }

            if (status && !['active', 'locked'].includes(status)) {
                return res.status(400).json({
                    message: 'Invalid status'
                });
            }

            const pool = await connectDB();

            const existing = await pool.request()
                .input('userId', sql.Int, userId)
                .query(`
                    SELECT UserId FROM Users
                    WHERE UserId = @userId
                      AND Status <> 'deleted'
                `);

            if (existing.recordset.length === 0) {
                return res.status(404).json({
                    message: 'User not found'
                });
            }

            await pool.request()
                .input('userId', sql.Int, userId)
                .input('fullName', sql.NVarChar(100), fullName || null)
                .input('phone', sql.NVarChar(20), phone ?? null)
                .input('status', sql.VarChar(20), status || null)
                .query(`
                    UPDATE Users
                    SET
                        FullName = COALESCE(@fullName, FullName),
                        Phone = CASE
                            WHEN @phone IS NULL THEN Phone
                            ELSE @phone
                        END,
                        Status = COALESCE(@status, Status),
                        UpdatedAt = GETDATE()
                    WHERE UserId = @userId
                `);

            res.json({
                message: 'User updated successfully'
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 4. DELETE USER (SOFT DELETE)
// ==========================================
router.delete(
    '/:id',
    authenticateToken,
    authorizePermissions('users.delete'),
    async (req, res) => {
        try {
            const userId = Number(req.params.id);

            if (!Number.isInteger(userId) || userId <= 0) {
                return res.status(400).json({
                    message: 'Invalid user ID'
                });
            }

            const pool = await connectDB();

            const result = await pool.request()
                .input('userId', sql.Int, userId)
                .query(`
                    UPDATE Users
                    SET Status = 'deleted',
                        UpdatedAt = GETDATE()
                    WHERE UserId = @userId
                      AND Status <> 'deleted'
                `);

            if (result.rowsAffected[0] === 0) {
                return res.status(404).json({
                    message: 'User not found'
                });
            }

            res.json({
                message: 'User deleted successfully'
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

module.exports = router;
