const mysql = require("mysql2/promise");
require("dotenv").config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 20005,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: {
    rejectUnauthorized: false,
  },
});

// Startup par connection verify karne ke liye optional test
(async () => {
  try {
    const conn = await pool.getConnection();
    console.log("Aiven MySQL connected successfully!");
    conn.release();
  } catch (err) {
    console.error("Aiven MySQL connection error:", err.message);
  }
})();

module.exports = pool;