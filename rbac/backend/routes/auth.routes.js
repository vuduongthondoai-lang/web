
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { connectDB, sql } = require('../config/db');

const router = express.Router();

// =====================================
// REGISTER
// POST /api/v1/auth/register
// =====================================
router.post('/register', async (req, res) => {
    try {
        const { email, fullName, password, phone } = req.body;

        // Kiểm tra dữ liệu đầu vào
        if (!email || !fullName || !password) {
            return res.status(400).json({
                message: 'Email, fullName and password are required'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                message: 'Invalid email format'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: 'Password must contain at least 8 characters'
            });
        }

        const pool = await connectDB();

        // Kiểm tra email đã tồn tại
        const existingUser = await pool.request()
            .input('email', sql.NVarChar(255), normalizedEmail)
            .query(`
                SELECT UserId
                FROM Users
                WHERE Email = @email
            `);

        if (existingUser.recordset.length > 0) {
            return res.status(409).json({
                message: 'Email already exists'
            });
        }

        // Mã hóa mật khẩu
        const passwordHash = await bcrypt.hash(password, 10);

        // Tạo tài khoản và gán role member trong một transaction
        const transaction = new sql.Transaction(pool);

        await transaction.begin();

        try {
            const userResult = await new sql.Request(transaction)
                .input('email', sql.NVarChar(255), normalizedEmail)
                .input('fullName', sql.NVarChar(150), fullName.trim())
                .input('passwordHash', sql.NVarChar(255), passwordHash)
                .input('phone', sql.NVarChar(20), phone || null)
                .query(`
                    INSERT INTO Users
                        (Email, FullName, PasswordHash, Phone)
                    OUTPUT INSERTED.UserId
                    VALUES
                        (@email, @fullName, @passwordHash, @phone)
                `);

            const userId = userResult.recordset[0].UserId;

            await new sql.Request(transaction)
                .input('userId', sql.Int, userId)
                .query(`
                    INSERT INTO UserRoles (UserId, RoleId)
                    SELECT @userId, RoleId
                    FROM Roles
                    WHERE Code = 'member'
                `);

            await transaction.commit();

            return res.status(201).json({
                message: 'Registration successful',
                user: {
                    userId,
                    email: normalizedEmail,
                    fullName: fullName.trim(),
                    role: 'member'
                }
            });

        } catch (error) {
            await transaction.rollback();
            throw error;
        }

    } catch (error) {
        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                message: 'Email already exists'
            });
        }

        console.error('Register error:', error);

        return res.status(500).json({
            message: 'Internal server error'
        });
    }
});


// =====================================
// LOGIN
// POST /api/v1/auth/login
// =====================================
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const pool = await connectDB();

        // Tìm tài khoản
        const result = await pool.request()
            .input('email', sql.NVarChar(255), normalizedEmail)
            .query(`
                SELECT
                    u.UserId,
                    u.Email,
                    u.FullName,
                    u.PasswordHash,
                    u.Status,
                    r.Code AS RoleCode
                FROM Users u
                LEFT JOIN UserRoles ur ON u.UserId = ur.UserId
                LEFT JOIN Roles r ON ur.RoleId = r.RoleId
                WHERE u.Email = @email
            `);

        if (result.recordset.length === 0) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const user = result.recordset[0];

        if (user.Status !== 'active') {
            return res.status(403).json({
                message: 'Account is not active'
            });
        }

        // So sánh mật khẩu
        const passwordMatch = await bcrypt.compare(
            password,
            user.PasswordHash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        // Cập nhật thời gian đăng nhập
        await pool.request()
            .input('userId', sql.Int, user.UserId)
            .query(`
                UPDATE Users
                SET LastLoginAt = SYSDATETIME()
                WHERE UserId = @userId
            `);

        // Tạo JWT
        const accessToken = jwt.sign(
            {
                sub: String(user.UserId)
            },
            process.env.JWT_SECRET,
            {
                expiresIn: Number(
                    process.env.ACCESS_TOKEN_TTL || 3600
                )
            }
        );

        return res.status(200).json({
            message: 'Login successful',
            accessToken,
            tokenType: 'Bearer',
            expiresIn: Number(
                process.env.ACCESS_TOKEN_TTL || 3600
            ),
            user: {
                userId: user.UserId,
                email: user.Email,
                fullName: user.FullName,
                role: user.RoleCode
            }
        });

    } catch (error) {
        console.error('Login error:', error);

        return res.status(500).json({
            message: 'Internal server error'
        });
    }
});

module.exports = router;
