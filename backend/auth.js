const express = require("express");
const db = require("./db");

const router = express.Router();

// 1. Login or Register by mobile_no + user_name
router.post("/login", async (req, res) => {
  let conn;
  try {
    const mobileNo = String(req.body.mobile_no || "").trim();
    const userName = String(req.body.user_name || "").trim();

    if (!mobileNo || !userName) {
      return res.status(400).json({
        message: "mobile_no aur user_name dono zaroori hain.",
      });
    }

    if (!/^[0-9]{10,15}$/.test(mobileNo)) {
      return res.status(400).json({
        message: "Valid mobile number enter karo (10 se 15 digits).",
      });
    }

    conn = await db.getConnection();

    await conn.execute(
      `INSERT INTO useraccount (user_name, mobile_no)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE
         user_id = LAST_INSERT_ID(user_id),
         user_name = VALUES(user_name)`,
      [userName, mobileNo]
    );

    const [rows] = await conn.execute(
      `SELECT user_id, user_name, mobile_no, created_at
       FROM useraccount
       WHERE mobile_no = ?`,
      [mobileNo]
    );

    return res.status(200).json({
      message: "Login successful.",
      user: rows[0],
    });
  } catch (err) {
    console.error("Auth login error:", err);
    return res.status(500).json({ message: "Login mein server error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// 2. Owner: Get all registered users with order & cart stats
router.get("/users", async (req, res) => {
  let conn;
  try {
    conn = await db.getConnection();
    const [rows] = await conn.execute(`
      SELECT
        u.user_id,
        u.user_name,
        u.mobile_no,
        u.created_at,
        COUNT(DISTINCT o.order_id) AS total_orders,
        COALESCE(SUM(DISTINCT o.total_amount), 0) AS total_spent,
        COALESCE(SUM(c.quantity), 0) AS cart_items_count
      FROM useraccount u
      LEFT JOIN orders o ON u.user_id = o.user_id
      LEFT JOIN cart c ON u.user_id = c.user_id
      GROUP BY u.user_id, u.user_name, u.mobile_no, u.created_at
      ORDER BY u.user_id DESC
    `);

    return res.status(200).json({ users: rows });
  } catch (err) {
    console.error("Fetch users error:", err);
    return res.status(500).json({ message: "Users load karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;