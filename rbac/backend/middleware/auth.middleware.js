
const jwt = require('jsonwebtoken');
const { connectDB, sql } = require('../config/db');

async function authenticateToken(req, res, next) {
    try {
        // Lấy token từ Header Authorization
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                message: 'Access token is required'
            });
        }

        const token = authHeader.split(' ')[1];

        // Xác thực JWT
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Kiểm tra tài khoản trong database
        const pool = await connectDB();

        const result = await pool.request()
            .input('userId', sql.Int, Number(decoded.sub))
            .query(`
                SELECT UserId, Email, FullName, Status
                FROM Users
                WHERE UserId = @userId
            `);

        if (result.recordset.length === 0 ||
            result.recordset[0].Status !== 'active') {
            return res.status(401).json({
                message: 'Invalid or inactive account'
            });
        }

        // Gắn thông tin người dùng vào request
        req.user = result.recordset[0];

        next();

    } catch (error) {
        return res.status(401).json({
            message: 'Invalid or expired token'
        });
    }
}

module.exports = { authenticateToken };
