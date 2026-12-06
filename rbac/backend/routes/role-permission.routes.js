
const express = require('express');
const router = express.Router();

const { sql, connectDB } = require('../config/db');

const { authenticateToken } = require('../middleware/auth.middleware');
const { authorizePermissions } = require('../middleware/permission.middleware');    

// GET: Lấy danh sách quyền của một Role
router.get(
    '/:roleId',
    authenticateToken,
    authorizePermissions('permissions.read'),
    async (req, res) => {
        try {
            const roleId = Number(req.params.roleId);

            if (!Number.isInteger(roleId) || roleId <= 0) {
                return res.status(400).json({
                    message: 'Invalid role ID'
                });
            }

            const pool = await connectDB();

            const result = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT
                        r.RoleId,
                        r.Code AS RoleCode,
                        r.Name AS RoleName,
                        p.PermissionId,
                        p.Code AS PermissionCode,
                        p.Resource,
                        p.Action,
                        p.Description
                    FROM Roles r
                    LEFT JOIN RolePermissions rp
                        ON r.RoleId = rp.RoleId
                    LEFT JOIN Permissions p
                        ON rp.PermissionId = p.PermissionId
                    WHERE r.RoleId = @roleId
                    ORDER BY p.PermissionId
                `);

            if (result.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            return res.status(200).json({
                role: {
                    id: result.recordset[0].RoleId,
                    code: result.recordset[0].RoleCode,
                    name: result.recordset[0].RoleName
                },
                permissions: result.recordset
                    .filter(item => item.PermissionId !== null)
                    .map(item => ({
                        id: item.PermissionId,
                        code: item.PermissionCode,
                        resource: item.Resource,
                        action: item.Action,
                        description: item.Description
                    }))
            });
        } catch (error) {
            console.error('Get role permissions error:', error);
            return res.status(500).json({
                message: 'Internal server error'
            });
        }
    }
);

// POST: Gán một Permission cho Role
router.post(
    '/:roleId',
    authenticateToken,
    authorizePermissions('permissions.manage'),
    async (req, res) => {
        try {
            const roleId = Number(req.params.roleId);
            const permissionId = Number(req.body.permissionId);

            if (
                !Number.isInteger(roleId) || roleId <= 0 ||
                !Number.isInteger(permissionId) || permissionId <= 0
            ) {
                return res.status(400).json({
                    message: 'Valid roleId and permissionId are required'
                });
            }

            const pool = await connectDB();

            const roleResult = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT RoleId, Code
                    FROM Roles
                    WHERE RoleId = @roleId
                `);

            if (roleResult.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            // Không cho phép thay đổi quyền của super_admin
            if (roleResult.recordset[0].Code === 'super_admin') {
                return res.status(403).json({
                    message: 'Cannot modify super_admin permissions'
                });
            }

            const permissionResult = await pool.request()
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    SELECT PermissionId
                    FROM Permissions
                    WHERE PermissionId = @permissionId
                `);

            if (permissionResult.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Permission not found'
                });
            }

            const existing = await pool.request()
                .input('roleId', sql.Int, roleId)
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    SELECT RoleId
                    FROM RolePermissions
                    WHERE RoleId = @roleId
                      AND PermissionId = @permissionId
                `);

            if (existing.recordset.length > 0) {
                return res.status(409).json({
                    message: 'Permission is already assigned to this role'
                });
            }

            await pool.request()
                .input('roleId', sql.Int, roleId)
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    INSERT INTO RolePermissions (RoleId, PermissionId)
                    VALUES (@roleId, @permissionId)
                `);

            return res.status(201).json({
                message: 'Permission assigned to role successfully'
            });
        } catch (error) {
            console.error('Assign permission error:', error);
            return res.status(500).json({
                message: 'Internal server error'
            });
        }
    }
);

// DELETE: Thu hồi Permission khỏi Role
router.delete(
    '/:roleId/:permissionId',
    authenticateToken,
    authorizePermissions('permissions.manage'),
    async (req, res) => {
        try {
            const roleId = Number(req.params.roleId);
            const permissionId = Number(req.params.permissionId);

            if (
                !Number.isInteger(roleId) || roleId <= 0 ||
                !Number.isInteger(permissionId) || permissionId <= 0
            ) {
                return res.status(400).json({
                    message: 'Invalid roleId or permissionId'
                });
            }

            const pool = await connectDB();

            const roleResult = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT RoleId, Code
                    FROM Roles
                    WHERE RoleId = @roleId
                `);

            if (roleResult.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            // Không cho phép thay đổi quyền của super_admin
            if (roleResult.recordset[0].Code === 'super_admin') {
                return res.status(403).json({
                    message: 'Cannot modify super_admin permissions'
                });
            }

            const result = await pool.request()
                .input('roleId', sql.Int, roleId)
                .input('permissionId', sql.Int, permissionId)
                .query(`
                    DELETE FROM RolePermissions
                    WHERE RoleId = @roleId
                      AND PermissionId = @permissionId
                `);

            if (result.rowsAffected[0] === 0) {
                return res.status(404).json({
                    message: 'Permission assignment not found'
                });
            }

            return res.status(200).json({
                message: 'Permission revoked from role successfully'
            });
        } catch (error) {
            console.error('Revoke permission error:', error);
            return res.status(500).json({
                message: 'Internal server error'
            });
        }
    }
);

module.exports = router;
