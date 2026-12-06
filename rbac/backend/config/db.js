
require('dotenv').config();

const sql = require('mssql/msnodesqlv8');

const config = {
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,

    driver: 'ODBC Driver 18 for SQL Server',

    options: {
        trustedConnection: true,
        trustServerCertificate: true
    }
};

let poolPromise;

async function connectDB() {
    try {
        if (!poolPromise) {
            poolPromise = new sql.ConnectionPool(config).connect();
        }

        const pool = await poolPromise;

        console.log('Connected to SQL Server successfully!');

        return pool;

    } catch (error) {
        poolPromise = null;

        console.error('SQL Server connection failed:', error.message);

        throw error;
    }
}

module.exports = {
    sql,
    connectDB
};
