
// ========================================
// 1. LOAD ENVIRONMENT VARIABLES
// ========================================

require('dotenv').config();

// ========================================
// 2. IMPORT LIBRARIES
// ========================================

const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/db');

// ========================================
// 3. IMPORT ROUTES
// ========================================

const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const roleRoutes = require('./routes/role.routes');
const userRoleRoutes = require('./routes/user-role.routes');
const permissionRoutes = require('./routes/permission.routes');
const rolePermissionRoutes = require('./routes/role-permission.routes');

// ========================================
// 4. INITIALIZE EXPRESS
// ========================================

const app = express();

// ========================================
// 5. CORS CONFIGURATION
// ========================================

const allowedOrigins = [
    'http://localhost:5500',
    'http://127.0.0.1:5500',
    'https://tipoancc.duckdns.org'
];

if (process.env.CORS_ORIGINS) {
    allowedOrigins.push(
        ...process.env.CORS_ORIGINS.split(',').map(origin => origin.trim())
    );
}

const corsOptions = {
    origin: (origin, callback) => {
        // Cho phép các request không có Origin (ví dụ Postman)
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error('Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
};

app.use(cors(corsOptions));

// CORS phải được đặt trước tất cả các API routes
app.use(cors(corsOptions));

// ========================================
// 6. MIDDLEWARE
// ========================================

app.use(express.json());

// ========================================
// 7. API ROUTES
// ========================================

app.use('/api/v1/auth', authRoutes);

app.use('/api/v1/users', userRoutes);

app.use('/api/v1/roles', roleRoutes);

app.use('/api/v1/user-roles', userRoleRoutes);

app.use('/api/v1/permissions', permissionRoutes);

app.use('/api/v1/role-permissions', rolePermissionRoutes);

// ========================================
// 8. HOME ROUTE
// ========================================

app.get('/', (req, res) => {
    res.json({
        message: 'RBAC API is running!'
    });
});

// ========================================
// 9. DATABASE HEALTH CHECK
// ========================================

app.get('/api/v1/health', async (req, res) => {
    try {
        const pool = await connectDB();

        const result = await pool.request().query(
            'SELECT DB_NAME() AS databaseName'
        );

        res.status(200).json({
            status: 'success',
            message: 'Database connected successfully',
            database: result.recordset[0].databaseName
        });

    } catch (error) {
        console.error('Database health check failed:', error);

        res.status(500).json({
            status: 'error',
            message: error.message
        });
    }
});

// ========================================
// 10. START SERVER
// ========================================

const PORT = process.env.PORT || 3001;

async function startServer() {
    try {
        await connectDB();

        app.listen(PORT, '0.0.0.0', () => {
            console.log('====================================');
            console.log('RBAC API SERVER STARTED');
            console.log(`Port: ${PORT}`);
            console.log('Database: Connected');
            console.log('CORS: Enabled');
            console.log('====================================');
        });
    } catch (error) {
        console.error('Cannot start RBAC API:', error.message);
        process.exit(1);
    }
}

startServer();