// src/routes/leads.js
import express from "express";
import { query } from "../../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  try {
    const { product_id, quantity, expected_price, customer_name } = req.body;
    if (!product_id || !quantity) return res.status(400).json({ error: "product_id and quantity required" });
    const id = uuidv4();
    await query(
      `INSERT INTO leads (id, product_id, quantity, expected_price, customer_name, created_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, product_id, quantity, expected_price || null, customer_name || null, req.user.id]
    );
    const r = await query("SELECT * FROM leads WHERE id=$1", [id]);
    res.status(201).json(r.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.get("/", requireAuth, async (req, res) => {
  try {
    if (req.user.role === "admin") {
      const r = await query("SELECT * FROM leads ORDER BY created_at DESC");
      return res.json(r.rows);
    }
    const r = await query("SELECT * FROM leads WHERE created_by=$1 ORDER BY created_at DESC", [req.user.id]);
    res.json(r.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.put("/:id/status", requireAuth, async (req, res) => {
  try {
    const { status } = req.body;
    await query("UPDATE leads SET status=$1 WHERE id=$2", [status, req.params.id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

export default router;
