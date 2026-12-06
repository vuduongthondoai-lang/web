
const express = require('express');
const router = express.Router();

const { connectDB, sql } = require('../config/db');

const { authenticateToken } =
    require('../middleware/auth.middleware');

const { authorizePermissions } =
    require('../middleware/permission.middleware');

// ==========================================
// 1. GET ALL ROLES
// ==========================================
router.get(
    '/',
    authenticateToken,
    authorizePermissions('roles.read'),
    async (req, res) => {
        try {
            const pool = await connectDB();

            const result = await pool.request().query(`
                SELECT
                    r.RoleId,
                    r.Code,
                    r.Name,
                    r.Description,
                    r.IsSystem,
                    COUNT(DISTINCT ur.UserId) AS UserCount
                FROM Roles r
                LEFT JOIN UserRoles ur ON r.RoleId = ur.RoleId
                GROUP BY
                    r.RoleId,
                    r.Code,
                    r.Name,
                    r.Description,
                    r.IsSystem
                ORDER BY r.RoleId
            `);

            res.json({
                message: 'Roles retrieved successfully',
                data: result.recordset
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 2. GET ROLE DETAILS
// ==========================================
router.get(
    '/:id',
    authenticateToken,
    authorizePermissions('roles.read'),
    async (req, res) => {
        try {
            const roleId = Number(req.params.id);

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
                        r.Code,
                        r.Name,
                        r.Description,
                        r.IsSystem,
                        p.PermissionId,
                        p.Code AS PermissionCode,
                        p.Resource,
                        p.Action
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

            const first = result.recordset[0];

            const permissions = result.recordset
                .filter(item => item.PermissionId !== null)
                .map(item => ({
                    permissionId: item.PermissionId,
                    code: item.PermissionCode,
                    resource: item.Resource,
                    action: item.Action
                }));

            res.json({
                message: 'Role retrieved successfully',
                data: {
                    roleId: first.RoleId,
                    code: first.Code,
                    name: first.Name,
                    description: first.Description,
                    isSystem: first.IsSystem,
                    permissions
                }
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 3. CREATE ROLE
// ==========================================
router.post(
    '/',
    authenticateToken,
    authorizePermissions('roles.manage'),
    async (req, res) => {
        try {
            const { code, name, description } = req.body;

            if (!code || !name) {
                return res.status(400).json({
                    message: 'Code and name are required'
                });
            }

            const normalizedCode = code.trim().toLowerCase();

            if (!/^[a-z][a-z0-9_]*$/.test(normalizedCode)) {
                return res.status(400).json({
                    message: 'Invalid role code'
                });
            }

            const pool = await connectDB();

            const existing = await pool.request()
                .input('code', sql.VarChar(50), normalizedCode)
                .query(`
                    SELECT RoleId FROM Roles
                    WHERE Code = @code
                `);

            if (existing.recordset.length > 0) {
                return res.status(409).json({
                    message: 'Role code already exists'
                });
            }

            const result = await pool.request()
                .input('code', sql.VarChar(50), normalizedCode)
                .input('name', sql.NVarChar(100), name.trim())
                .input('description', sql.NVarChar(255), description || null)
                .query(`
                    INSERT INTO Roles (Code, Name, Description, IsSystem)
                    OUTPUT INSERTED.RoleId
                    VALUES (@code, @name, @description, 0)
                `);

            res.status(201).json({
                message: 'Role created successfully',
                roleId: result.recordset[0].RoleId
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 4. UPDATE ROLE
// ==========================================
router.put(
    '/:id',
    authenticateToken,
    authorizePermissions('roles.manage'),
    async (req, res) => {
        try {
            const roleId = Number(req.params.id);
            const { name, description } = req.body;

            if (!Number.isInteger(roleId) || roleId <= 0) {
                return res.status(400).json({
                    message: 'Invalid role ID'
                });
            }

            if (name !== undefined &&
                (typeof name !== 'string' || !name.trim())) {
                return res.status(400).json({
                    message: 'Name cannot be empty'
                });
            }

            if (description !== undefined &&
                description !== null &&
                typeof description !== 'string') {
                return res.status(400).json({
                    message: 'Invalid description'
                });
            }

            const pool = await connectDB();

            const existing = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT RoleId, IsSystem
                    FROM Roles
                    WHERE RoleId = @roleId
                `);

            if (existing.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            if (existing.recordset[0].IsSystem) {
                return res.status(403).json({
                    message: 'System roles cannot be modified'
                });
            }

            if (name === undefined && description === undefined) {
                return res.status(400).json({
                    message: 'No update information provided'
                });
            }

            await pool.request()
                .input('roleId', sql.Int, roleId)
                .input('name', sql.NVarChar(100), name?.trim() ?? null)
                .input('description', sql.NVarChar(255), description ?? null)
                .query(`
                    UPDATE Roles
                    SET
                        Name = COALESCE(@name, Name),
                        Description = COALESCE(@description, Description),
                        UpdatedAt = GETDATE()
                    WHERE RoleId = @roleId
                `);

            res.json({
                message: 'Role updated successfully'
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

// ==========================================
// 5. DELETE ROLE
// ==========================================
router.delete(
    '/:id',
    authenticateToken,
    authorizePermissions('roles.manage'),
    async (req, res) => {
        try {
            const roleId = Number(req.params.id);

            if (!Number.isInteger(roleId) || roleId <= 0) {
                return res.status(400).json({
                    message: 'Invalid role ID'
                });
            }

            const pool = await connectDB();

            const existing = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT RoleId, IsSystem
                    FROM Roles
                    WHERE RoleId = @roleId
                `);

            if (existing.recordset.length === 0) {
                return res.status(404).json({
                    message: 'Role not found'
                });
            }

            if (existing.recordset[0].IsSystem) {
                return res.status(403).json({
                    message: 'System roles cannot be deleted'
                });
            }

            const assigned = await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    SELECT COUNT(*) AS Total
                    FROM UserRoles
                    WHERE RoleId = @roleId
                `);

            if (assigned.recordset[0].Total > 0) {
                return res.status(409).json({
                    message: 'Cannot delete a role assigned to users'
                });
            }

            await pool.request()
                .input('roleId', sql.Int, roleId)
                .query(`
                    DELETE FROM RolePermissions
                    WHERE RoleId = @roleId;

                    DELETE FROM Roles
                    WHERE RoleId = @roleId;
                `);

            res.json({
                message: 'Role deleted successfully'
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: 'Server error' });
        }
    }
);

module.exports = router;
