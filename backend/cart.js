const express = require("express");
const db = require("./db");

const router = express.Router();

// Add item to cart for a mobile_no
router.post("/", async (req, res) => {
  let conn;
  try {
    const mobileNo = String(req.body.mobile_no || "").trim();
    const userName = String(req.body.user_name || "Customer").trim();
    const itemId = Number(req.body.item_id);
    const selectedSize = String(req.body.selected_size || "Free Size").trim() || "Free Size";
    const quantity = Number(req.body.quantity || 1);

    if (!mobileNo || !itemId || quantity < 1) {
      return res.status(400).json({
        message: "mobile_no, item_id aur valid quantity zaroori hain.",
      });
    }

    conn = await db.getConnection();

    // Ensure user exists in useraccount
    await conn.execute(
      `INSERT INTO useraccount (user_name, mobile_no)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE
         user_id = LAST_INSERT_ID(user_id)`,
      [userName, mobileNo]
    );

    const [[userRow]] = await conn.execute(
      `SELECT user_id FROM useraccount WHERE mobile_no = ?`,
      [mobileNo]
    );

    const [[itemRow]] = await conn.execute(
      `SELECT item_id, available_stock FROM items WHERE item_id = ?`,
      [itemId]
    );

    if (!itemRow) {
      return res.status(404).json({ message: "Item nahi mila." });
    }

    if (itemRow.available_stock < quantity) {
      return res.status(400).json({
        message: `Sirf ${itemRow.available_stock} stock available hai.`,
      });
    }

    await conn.execute(
      `INSERT INTO cart (user_id, mobile_no, item_id, selected_size, quantity)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         quantity = quantity + VALUES(quantity)`,
      [userRow.user_id, mobileNo, itemId, selectedSize, quantity]
    );

    return res.status(201).json({ message: "Item cart mein add ho gaya." });
  } catch (err) {
    console.error("Add to cart error:", err);
    return res.status(500).json({ message: "Cart mein item add karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// Get all cart items for a mobile_no
router.get("/:mobile_no", async (req, res) => {
  let conn;
  try {
    const mobileNo = String(req.params.mobile_no || "").trim();
    if (!mobileNo) {
      return res.status(400).json({ message: "mobile_no zaroori hai." });
    }

    conn = await db.getConnection();

    const [rows] = await conn.execute(
      `SELECT
         c.cart_id,
         c.mobile_no,
         c.item_id,
         c.selected_size,
         c.quantity,
         i.product_name,
         i.real_price,
         i.discount,
         i.available_stock,
         (
           SELECT ii.image_url
           FROM item_images ii
           WHERE ii.item_id = i.item_id
           ORDER BY FIELD(ii.image_type, 'main', 'other'), ii.image_id ASC
           LIMIT 1
         ) AS main_img
       FROM cart c
       JOIN items i ON c.item_id = i.item_id
       WHERE c.mobile_no = ?
       ORDER BY c.cart_id DESC`,
      [mobileNo]
    );

    const formatted = rows.map((r) => {
      const realPrice = Number(r.real_price);
      const discount = Number(r.discount) || 0;
      const unitPrice = Math.max(0, Math.round(realPrice - (realPrice * discount) / 100));
      const qty = Number(r.quantity);
      return {
        cart_id: r.cart_id,
        mobile_no: r.mobile_no,
        item_id: r.item_id,
        product_name: r.product_name,
        selected_size: r.selected_size,
        quantity: qty,
        available_stock: Number(r.available_stock),
        unit_price: unitPrice,
        line_total: unitPrice * qty,
        main_img: r.main_img || "image.png",
      };
    });

    const grandTotal = formatted.reduce((sum, item) => sum + item.line_total, 0);

    return res.status(200).json({
      items: formatted,
      grand_total: grandTotal,
    });
  } catch (err) {
    console.error("Get cart error:", err);
    return res.status(500).json({ message: "Cart load karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// Remove one cart item
router.delete("/:cart_id", async (req, res) => {
  let conn;
  try {
    const cartId = Number(req.params.cart_id);
    conn = await db.getConnection();
    await conn.execute(`DELETE FROM cart WHERE cart_id = ?`, [cartId]);
    return res.status(200).json({ message: "Cart item remove ho gaya." });
  } catch (err) {
    console.error("Delete cart error:", err);
    return res.status(500).json({ message: "Cart item delete karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;