const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

require("./db");

app.get("/", (req, res) => {
  res.send("Server is running successfully!");
});

const itemsRoute = require("./item");
app.use("/api/items", itemsRoute);
const authRoutes = require("./auth");
const cartRoutes = require("./cart");
const orderRoutes = require("./order");

app.use("/api/auth", authRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);

app.get("/ping", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});