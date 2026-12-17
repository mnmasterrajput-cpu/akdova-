const express = require("express");
const db = require("./db");

const router = express.Router();

// Place order (either single item from Buy/Shop Now OR all items from Cart)
router.post("/", async (req, res) => {
  let conn;
  let txStarted = false;

  try {
    const mobileNo = String(req.body.mobile_no || "").trim();
    const userName = String(req.body.user_name || "Customer").trim();
    const customerName = String(req.body.customer_name || "").trim();
    const deliveryPhone = String(req.body.delivery_phone || mobileNo).trim();
    const deliveryAddress = String(req.body.delivery_address || "").trim();
    const city = String(req.body.city || "").trim();
    const pincode = String(req.body.pincode || "").trim();
    const paymentMethod = req.body.payment_method === "Online" ? "Online" : "COD";
    const source = req.body.source === "cart" ? "cart" : "direct";
    const directItem = req.body.item || null;

    if (!mobileNo || !customerName || !deliveryAddress || !city || !pincode) {
      return res.status(400).json({
        message: "Delivery ki sabhi basic details (name, address, city, pincode) bharo.",
      });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();
    txStarted = true;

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

    let itemsToOrder = [];

    if (source === "cart") {
      const [cartRows] = await conn.execute(
        `SELECT c.item_id, c.selected_size, c.quantity, i.product_name, i.real_price, i.discount, i.available_stock
         FROM cart c
         JOIN items i ON c.item_id = i.item_id
         WHERE c.mobile_no = ?`,
        [mobileNo]
      );

      if (!cartRows.length) {
        await conn.rollback();
        return res.status(400).json({ message: "Tumhara cart khali hai." });
      }
      itemsToOrder = cartRows;
    } else {
      const itemId = Number(directItem?.item_id);
      const qty = Number(directItem?.quantity || 1);
      const selectedSize = String(directItem?.selected_size || "Free Size").trim() || "Free Size";

      if (!itemId || qty < 1) {
        await conn.rollback();
        return res.status(400).json({ message: "Valid item aur quantity zaroori hai." });
      }

      const [[dbItem]] = await conn.execute(
        `SELECT item_id, product_name, real_price, discount, available_stock
         FROM items WHERE item_id = ?`,
        [itemId]
      );

      if (!dbItem) {
        await conn.rollback();
        return res.status(404).json({ message: "Item database mein nahi mila." });
      }

      itemsToOrder = [
        {
          item_id: dbItem.item_id,
          product_name: dbItem.product_name,
          real_price: dbItem.real_price,
          discount: dbItem.discount,
          available_stock: dbItem.available_stock,
          selected_size: selectedSize,
          quantity: qty,
        },
      ];
    }

    // Validate stock and calculate server-side total
    let totalAmount = 0;
    const preparedItems = [];

    for (const row of itemsToOrder) {
      const qty = Number(row.quantity);
      const stock = Number(row.available_stock);
      if (stock < qty) {
        await conn.rollback();
        return res.status(400).json({
          message: `${row.product_name} ka stock kam hai (Available: ${stock}).`,
        });
      }

      const realPrice = Number(row.real_price);
      const discount = Number(row.discount) || 0;
      const unitPrice = Math.max(0, Math.round(realPrice - (realPrice * discount) / 100));
      const lineTotal = unitPrice * qty;
      totalAmount += lineTotal;

      preparedItems.push({
        item_id: row.item_id,
        product_name: row.product_name,
        unit_price: unitPrice,
        discount,
        selected_size: row.selected_size,
        quantity: qty,
        line_total: lineTotal,
      });
    }

    const [orderResult] = await conn.execute(
      `INSERT INTO orders
         (user_id, mobile_no, customer_name, delivery_phone, delivery_address, city, pincode, total_amount, payment_method, is_cancelled, order_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE, 'Placed')`,
      [
        userRow.user_id,
        mobileNo,
        customerName,
        deliveryPhone,
        deliveryAddress,
        city,
        pincode,
        totalAmount,
        paymentMethod,
      ]
    );

    const orderId = orderResult.insertId;

    for (const p of preparedItems) {
      await conn.execute(
        `INSERT INTO order_items
           (order_id, item_id, product_name, unit_price, discount, selected_size, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          p.item_id,
          p.product_name,
          p.unit_price,
          p.discount,
          p.selected_size,
          p.quantity,
          p.line_total,
        ]
      );

      await conn.execute(
        `UPDATE items
         SET available_stock = available_stock - ?
         WHERE item_id = ?`,
        [p.quantity, p.item_id]
      );
    }

    if (source === "cart") {
      await conn.execute(`DELETE FROM cart WHERE mobile_no = ?`, [mobileNo]);
    }

    await conn.commit();
    txStarted = false;

    return res.status(201).json({
      message: "Order successfully place ho gaya!",
      order_id: orderId,
      total_amount: totalAmount,
      payment_method: paymentMethod,
    });
  } catch (err) {
    if (conn && txStarted) {
      try {
        await conn.rollback();
      } catch (e) {
        console.error("Rollback failed:", e);
      }
    }
    console.error("Order placement error:", err);
    return res.status(500).json({ message: "Order place karne mein server error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// User: Cancel an order (sets is_cancelled = TRUE and order_status = 'Cancelled')
router.patch("/:order_id/cancel", async (req, res) => {
  let conn;
  try {
    const orderId = Number(req.params.order_id);
    const mobileNo = String(req.body.mobile_no || "").trim();

    if (!orderId || !mobileNo) {
      return res.status(400).json({ message: "Valid order_id aur mobile_no zaroori hai." });
    }

    conn = await db.getConnection();
    const [[existing]] = await conn.execute(
      `SELECT order_id, mobile_no, is_cancelled, order_status FROM orders WHERE order_id = ?`,
      [orderId]
    );

    if (!existing) {
      return res.status(404).json({ message: "Order nahi mila." });
    }

    if (String(existing.mobile_no).trim() !== mobileNo) {
      return res.status(403).json({ message: "Aap sirf apna order cancel kar sakte hain." });
    }

    await conn.execute(
      `UPDATE orders
       SET is_cancelled = TRUE, order_status = 'Cancelled'
       WHERE order_id = ?`,
      [orderId]
    );

    return res.status(200).json({ message: "Order cancel ho gaya hai." });
  } catch (err) {
    console.error("Order cancel error:", err);
    return res.status(500).json({ message: "Order cancel karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// Get orders for a specific user's mobile_no
router.get("/user/:mobile_no", async (req, res) => {
  let conn;
  try {
    const mobileNo = String(req.params.mobile_no || "").trim();
    conn = await db.getConnection();

    const [rows] = await conn.execute(
      `SELECT
         o.order_id,
         o.mobile_no,
         o.customer_name,
         o.delivery_phone,
         o.delivery_address,
         o.city,
         o.pincode,
         o.total_amount,
         o.payment_method,
         o.is_cancelled,
         o.order_status,
         o.tracking_step1,
         o.tracking_step2,
         o.tracking_step3,
         o.created_at,
         oi.product_name,
         oi.selected_size,
         oi.quantity,
         oi.unit_price,
         oi.line_total
       FROM orders o
       LEFT JOIN order_items oi ON o.order_id = oi.order_id
       WHERE o.mobile_no = ?
       ORDER BY o.order_id DESC, oi.order_item_id ASC`,
      [mobileNo]
    );

    const ordersMap = new Map();
    for (const r of rows) {
      if (!ordersMap.has(r.order_id)) {
        ordersMap.set(r.order_id, {
          order_id: r.order_id,
          mobile_no: r.mobile_no,
          customer_name: r.customer_name,
          delivery_phone: r.delivery_phone,
          delivery_address: r.delivery_address,
          city: r.city,
          pincode: r.pincode,
          total_amount: Number(r.total_amount),
          payment_method: r.payment_method || "COD",
          is_cancelled: Boolean(r.is_cancelled),
          order_status: r.order_status,
          tracking_step1: r.tracking_step1 || "",
          tracking_step2: r.tracking_step2 || "",
          tracking_step3: r.tracking_step3 || "",
          created_at: r.created_at,
          items: [],
        });
      }
      if (r.product_name) {
        ordersMap.get(r.order_id).items.push({
          product_name: r.product_name,
          selected_size: r.selected_size,
          quantity: Number(r.quantity),
          unit_price: Number(r.unit_price),
          line_total: Number(r.line_total),
        });
      }
    }

    return res.status(200).json({ orders: Array.from(ordersMap.values()) });
  } catch (err) {
    console.error("User orders error:", err);
    return res.status(500).json({ message: "Orders load karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// Owner endpoint: All orders with user & item details
router.get("/", async (req, res) => {
  let conn;
  try {
    conn = await db.getConnection();
    const [rows] = await conn.execute(
      `SELECT
         o.order_id,
         o.user_id,
         o.mobile_no,
         u.user_name AS account_username,
         o.customer_name,
         o.delivery_phone,
         o.delivery_address,
         o.city,
         o.pincode,
         o.total_amount,
         o.payment_method,
         o.is_cancelled,
         o.order_status,
         o.tracking_step1,
         o.tracking_step2,
         o.tracking_step3,
         o.created_at,
         oi.product_name,
         oi.selected_size,
         oi.quantity,
         oi.unit_price,
         oi.line_total
       FROM orders o
       LEFT JOIN useraccount u ON o.user_id = u.user_id
       LEFT JOIN order_items oi ON o.order_id = oi.order_id
       ORDER BY o.order_id DESC, oi.order_item_id ASC`
    );

    const ordersMap = new Map();
    for (const r of rows) {
      if (!ordersMap.has(r.order_id)) {
        ordersMap.set(r.order_id, {
          order_id: r.order_id,
          user_id: r.user_id,
          mobile_no: r.mobile_no,
          account_username: r.account_username || "",
          customer_name: r.customer_name,
          delivery_phone: r.delivery_phone,
          delivery_address: r.delivery_address,
          city: r.city,
          pincode: r.pincode,
          total_amount: Number(r.total_amount),
          payment_method: r.payment_method || "COD",
          is_cancelled: Boolean(r.is_cancelled),
          order_status: r.order_status,
          tracking_step1: r.tracking_step1 || "",
          tracking_step2: r.tracking_step2 || "",
          tracking_step3: r.tracking_step3 || "",
          created_at: r.created_at,
          items: [],
        });
      }
      if (r.product_name) {
        ordersMap.get(r.order_id).items.push({
          product_name: r.product_name,
          selected_size: r.selected_size,
          quantity: Number(r.quantity),
          unit_price: Number(r.unit_price),
          line_total: Number(r.line_total),
        });
      }
    }

    return res.status(200).json({ orders: Array.from(ordersMap.values()) });
  } catch (err) {
    console.error("Owner orders error:", err);
    return res.status(500).json({ message: "Owner orders load karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// Owner: Update order status
router.patch("/:order_id/status", async (req, res) => {
  let conn;
  try {
    const orderId = Number(req.params.order_id);
    const status = String(req.body.order_status || "").trim();
    const allowed = ["Placed", "Confirmed", "Shipped", "Delivered", "Cancelled"];

    if (!orderId || !allowed.includes(status)) {
      return res.status(400).json({ message: "Valid order_id aur status bhejo." });
    }

    conn = await db.getConnection();
    const isCancelledVal = status === "Cancelled" ? 1 : 0;

    const [result] = await conn.execute(
      `UPDATE orders SET order_status = ?, is_cancelled = ? WHERE order_id = ?`,
      [status, isCancelledVal, orderId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Order nahi mila." });
    }

    return res.status(200).json({ message: "Order status update ho gaya." });
  } catch (err) {
    console.error("Order status update error:", err);
    return res.status(500).json({ message: "Status update karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// Owner: Update 3 tracking steps for an order
router.patch("/:order_id/tracking", async (req, res) => {
  let conn;
  try {
    const orderId = Number(req.params.order_id);
    const step1 = String(req.body.tracking_step1 || "").trim() || null;
    const step2 = String(req.body.tracking_step2 || "").trim() || null;
    const step3 = String(req.body.tracking_step3 || "").trim() || null;

    if (!orderId) {
      return res.status(400).json({ message: "Valid order_id zaroori hai." });
    }

    conn = await db.getConnection();
    const [result] = await conn.execute(
      `UPDATE orders
       SET tracking_step1 = ?, tracking_step2 = ?, tracking_step3 = ?
       WHERE order_id = ?`,
      [step1, step2, step3, orderId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Order nahi mila." });
    }

    return res.status(200).json({ message: "Tracking details update ho gayi!" });
  } catch (err) {
    console.error("Tracking update error:", err);
    return res.status(500).json({ message: "Tracking update karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;