// src/routes/inventory.js
import express from "express";
import { query } from "../../config/db.js";
import { requireAdmin } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const router = express.Router();

router.post("/adjust", requireAdmin, async (req, res) => {
  try {
    const { product_id, new_stock, change_type, reason } = req.body;
    if (!product_id || new_stock === undefined) return res.status(400).json({ error: "product_id and new_stock required" });
    const prev = await query("SELECT stock FROM products WHERE id=$1", [product_id]);
    if (!prev.rows.length) return res.status(404).json({ error: "Product not found" });
    const oldStock = prev.rows[0].stock;
    await query("UPDATE products SET stock=$1 WHERE id=$2", [new_stock, product_id]);
    await query("INSERT INTO inventory_logs (id, product_id, change_type, old_stock, new_stock, changed_by) VALUES ($1,$2,$3,$4,$5,$6)", [uuidv4(), product_id, change_type || "update", oldStock, new_stock, req.user.id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.get("/logs", requireAdmin, async (req, res) => {
  try {
    const r = await query("SELECT il.*, p.name as product_name, u.name as changed_by_name FROM inventory_logs il LEFT JOIN products p ON p.id = il.product_id LEFT JOIN users u ON u.id = il.changed_by ORDER BY il.created_at DESC");
    res.json(r.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

export default router;
