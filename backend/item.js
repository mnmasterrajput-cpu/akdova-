const express = require("express");
const multer = require("multer");
const { v2: cloudinary } = require("cloudinary");
const db = require("./db");

const router = express.Router();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB per file
});

function uploadBufferToCloudinary(fileBuffer, folder = "akdova/items") {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(fileBuffer);
  });
}

// 1. Add Item (POST /api/items)
router.post(
  "/",
  upload.fields([
    { name: "main_img", maxCount: 1 },
    { name: "other_img", maxCount: 1 },
  ]),
  async (req, res) => {
    let conn;
    let transactionStarted = false;

    try {
      const {
        product_name,
        real_price,
        discount,
        available_stock,
        available_sizes,
        about_product,
      } = req.body;

      const mainFile = req.files?.main_img?.[0];
      const otherFile = req.files?.other_img?.[0];

      if (
        !product_name?.trim() ||
        real_price === undefined ||
        real_price === "" ||
        available_stock === undefined ||
        available_stock === "" ||
        !mainFile
      ) {
        return res.status(400).json({
          message: "product_name, real_price, available_stock aur main_img zaroori hain.",
        });
      }

      const parsedPrice = Number(real_price);
      const parsedStock = Number(available_stock);
      const parsedDiscount =
        discount !== undefined && discount !== "" ? Number(discount) : 0;

      if (
        Number.isNaN(parsedPrice) ||
        Number.isNaN(parsedStock) ||
        Number.isNaN(parsedDiscount)
      ) {
        return res.status(400).json({
          message: "Price, stock aur discount valid numbers hone chahiye.",
        });
      }

      // 1. Cloudinary par images upload karo
      const mainUpload = await uploadBufferToCloudinary(mainFile.buffer);
      const imageRows = [{ url: mainUpload.secure_url, type: "main" }];

      if (otherFile) {
        const otherUpload = await uploadBufferToCloudinary(otherFile.buffer);
        imageRows.push({ url: otherUpload.secure_url, type: "other" });
      }

      // 2. Aiven MySQL mein items + item_images insert karo
      conn = await db.getConnection();
      await conn.beginTransaction();
      transactionStarted = true;

      const [itemResult] = await conn.execute(
        `INSERT INTO items
          (product_name, real_price, discount, available_stock, available_sizes, about_product)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          product_name.trim(),
          parsedPrice,
          parsedDiscount,
          parsedStock,
          available_sizes?.trim() ? available_sizes.trim() : null,
          about_product?.trim() ? about_product.trim() : null,
        ]
      );

      const itemId = itemResult.insertId;

      for (const img of imageRows) {
        await conn.execute(
          `INSERT INTO item_images (item_id, image_url, image_type)
           VALUES (?, ?, ?)`,
          [itemId, img.url, img.type]
        );
      }

      await conn.commit();
      transactionStarted = false;

      return res.status(201).json({
        message: "Item aur images successfully save ho gaye.",
        item_id: itemId,
        images: imageRows,
      });
    } catch (err) {
      if (conn && transactionStarted) {
        try {
          await conn.rollback();
        } catch (rollbackErr) {
          console.error("Rollback error:", rollbackErr);
        }
      }
      console.error("Add item error:", err);
      return res.status(500).json({ message: "Server error while saving item." });
    } finally {
      if (conn) {
        conn.release();
      }
    }
  }
);

// 2. Fetch All Items + Images (GET /api/items)
router.get("/", async (req, res) => {
  let conn;
  try {
    conn = await db.getConnection();

    const [rows] = await conn.execute(`
      SELECT
        i.item_id,
        i.product_name,
        i.real_price,
        i.discount,
        i.available_stock,
        i.available_sizes,
        i.about_product,
        ii.image_id,
        ii.image_url,
        ii.image_type
      FROM items i
      LEFT JOIN item_images ii ON i.item_id = ii.item_id
      ORDER BY i.item_id DESC, FIELD(ii.image_type, 'main', 'other'), ii.image_id ASC
    `);

    const itemsMap = new Map();

    for (const row of rows) {
      if (!itemsMap.has(row.item_id)) {
        const realPrice = Number(row.real_price);
        const discountPct = Number(row.discount) || 0;
        const discountedPrice = Math.max(
          0,
          Math.round(realPrice - (realPrice * discountPct) / 100)
        );

        itemsMap.set(row.item_id, {
          item_id: row.item_id,
          product_name: row.product_name,
          real_price: realPrice,
          discount: discountPct,
          final_price: discountedPrice,
          available_stock: Number(row.available_stock),
          available_sizes: row.available_sizes
            ? row.available_sizes
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
          about_product: row.about_product || "",
          main_img: null,
          other_images: [],
          all_images: [],
        });
      }

      if (row.image_url) {
        const currentItem = itemsMap.get(row.item_id);
        const imgObj = {
          image_id: row.image_id,
          url: row.image_url,
          type: row.image_type,
        };
        currentItem.all_images.push(imgObj);

        if (row.image_type === "main" && !currentItem.main_img) {
          currentItem.main_img = row.image_url;
        } else {
          currentItem.other_images.push(imgObj);
        }
      }
    }

    return res.status(200).json({
      items: Array.from(itemsMap.values()),
    });
  } catch (err) {
    console.error("Fetch items error:", err);
    return res.status(500).json({ message: "Items load karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
  // 3. Edit ONLY Item Information (Images touch nahi hongi) — PUT /api/items/:item_id
router.put("/:item_id", async (req, res) => {
  let conn;
  try {
    const itemId = Number(req.params.item_id);
    const {
      product_name,
      real_price,
      discount,
      available_stock,
      available_sizes,
      about_product,
    } = req.body;

    if (!itemId || !product_name?.trim() || real_price === undefined || available_stock === undefined) {
      return res.status(400).json({
        message: "item_id, product_name, real_price aur available_stock zaroori hain.",
      });
    }

    const parsedPrice = Number(real_price);
    const parsedStock = Number(available_stock);
    const parsedDiscount =
      discount !== undefined && discount !== "" ? Number(discount) : 0;

    if (
      Number.isNaN(parsedPrice) ||
      Number.isNaN(parsedStock) ||
      Number.isNaN(parsedDiscount)
    ) {
      return res.status(400).json({
        message: "Price, stock aur discount valid numbers hone chahiye.",
      });
    }

    conn = await db.getConnection();

    const [result] = await conn.execute(
      `UPDATE items
       SET product_name = ?,
           real_price = ?,
           discount = ?,
           available_stock = ?,
           available_sizes = ?,
           about_product = ?
       WHERE item_id = ?`,
      [
        product_name.trim(),
        parsedPrice,
        parsedDiscount,
        parsedStock,
        available_sizes?.trim() ? available_sizes.trim() : null,
        about_product?.trim() ? about_product.trim() : null,
        itemId,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Item nahi mila." });
    }

    return res.status(200).json({ message: "Item information update ho gayi." });
  } catch (err) {
    console.error("Update item error:", err);
    return res.status(500).json({ message: "Item update karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});

// 4. Delete Item — DELETE /api/items/:item_id
router.delete("/:item_id", async (req, res) => {
  let conn;
  let txStarted = false;
  try {
    const itemId = Number(req.params.item_id);
    if (!itemId) {
      return res.status(400).json({ message: "Valid item_id zaroori hai." });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();
    txStarted = true;

    await conn.execute(`DELETE FROM item_images WHERE item_id = ?`, [itemId]);
    await conn.execute(`DELETE FROM cart WHERE item_id = ?`, [itemId]);
    const [delResult] = await conn.execute(`DELETE FROM items WHERE item_id = ?`, [itemId]);

    if (delResult.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ message: "Item nahi mila." });
    }

    await conn.commit();
    txStarted = false;
    return res.status(200).json({ message: "Item delete ho gaya." });
  } catch (err) {
    if (conn && txStarted) {
      try {
        await conn.rollback();
      } catch (e) {
        console.error("Rollback failed:", e);
      }
    }
    console.error("Delete item error:", err);
    return res.status(500).json({ message: "Item delete karne mein error aaya." });
  } finally {
    if (conn) conn.release();
  }
});
});

module.exports = router;