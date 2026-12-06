
const express = require('express');
const router = express.Router();

const { connectDB, sql } = require('../config/db');

const { authenticateToken } =
    require('../middleware/auth.middleware');

const { authorizePermissions } =
    require('../middleware/permission.middleware');

// ==========================================
// 1. GET ALL PERMISSIONS
// ==========================================
router.get(
    '/',
    authenticateToken,
    authorizePermissions('permissions.read'),
    async (req, res) => {
        try {
            const pool = await connectDB();

            const result = await pool.request().query(`
                SELECT
                    PermissionId,
                    Code,
                    Resource,
                    Action,
                    Description
                FROM Permissions
                ORDER BY PermissionId
            `);

            res.json({
                message: 'Permissions retrieved successfully',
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
// 2. GET PERMISSION BY ID
// ==========================================
router.get(
    '/:id',
    authenticateToken,
    authorizePermissions('permissions.read'),
    async (req, res) => {
        try {
            const permissionId = Number(req.params.id);

            if (!Number.isInteger(permissionId) || permissionId <= 0) {
                return res.status(400).json({
                    message: 'Invalid permission ID'
                });
            }

            const pool = await connectDB();

            const result = await pool.request()
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    SELECT
                        PermissionId,
                        Code,
                        Resource,
                        Action,
                        Description
                    FROM Permissions
                    WHERE PermissionId = @permissionId
                `);

            if (result.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Permission not found'
                });
            }

            res.json({
                message: 'Permission retrieved successfully',
                data: result.recordset[0]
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
// 3. CREATE PERMISSION
// ==========================================
router.post(
    '/',
    authenticateToken,
    authorizePermissions('permissions.manage'),
    async (req, res) => {
        try {
            const { code, resource, action, description } = req.body;

            if (!code || !resource || !action) {
                return res.status(400).json({
                    message: 'Code, resource and action are required'
                });
            }

            const normalizedCode = code.trim().toLowerCase();

            if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(normalizedCode)) {
                return res.status(400).json({
                    message: 'Invalid permission code. Example: reports.read'
                });
            }

            const pool = await connectDB();

            const existing = await pool.request()
                .input('code', sql.VarChar(100), normalizedCode)
                .query(`
                    SELECT PermissionId
                    FROM Permissions
                    WHERE Code = @code
                `);

            if (existing.recordset.length > 0) {
                return res.status(409).json({
                    message: 'Permission already exists'
                });
            }

            const result = await pool.request()
                .input('code', sql.VarChar(100), normalizedCode)
                .input('resource', sql.VarChar(100), resource.trim())
                .input('action', sql.VarChar(100), action.trim())
                .input('description', sql.NVarChar(255), description || null)
                .query(`
                    INSERT INTO Permissions
                        (Code, Resource, Action, Description)
                    OUTPUT INSERTED.PermissionId
                    VALUES
                        (@code, @resource, @action, @description)
                `);

            res.status(201).json({
                message: 'Permission created successfully',
                permissionId: result.recordset[0].PermissionId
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
// 4. DELETE PERMISSION
// ==========================================
router.delete(
    '/:id',
    authenticateToken,
    authorizePermissions('permissions.manage'),
    async (req, res) => {
        try {
            const permissionId = Number(req.params.id);

            if (!Number.isInteger(permissionId) || permissionId <= 0) {
                return res.status(400).json({
                    message: 'Invalid permission ID'
                });
            }

            const pool = await connectDB();

            const existing = await pool.request()
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    SELECT PermissionId
                    FROM Permissions
                    WHERE PermissionId = @permissionId
                `);

            if (existing.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Permission not found'
                });
            }

            const assigned = await pool.request()
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    SELECT COUNT(*) AS Total
                    FROM RolePermissions
                    WHERE PermissionId = @permissionId
                `);

            if (assigned.recordset[0].Total > 0) {
                return res.status(409).json({
                    message: 'Cannot delete a permission assigned to roles'
                });
            }

            await pool.request()
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    DELETE FROM Permissions
                    WHERE PermissionId = @permissionId
                `);

            res.json({
                message: 'Permission deleted successfully'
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
