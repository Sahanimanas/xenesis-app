// src/routes/admin.js
import express from "express";
import { requireAdmin } from "../middleware/auth.js";
import { query } from "../../config/db.js";

const router = express.Router();
router.use(requireAdmin);

router.get("/users", async (req, res) => {
  try {
    const r = await query("SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC");
    res.json(r.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.put("/users/:id/role", async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    if (!["admin","sales","purchase"].includes(role)) return res.status(400).json({ error: "Invalid role" });
    await query("UPDATE users SET role=$1 WHERE id=$2", [role, id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.get("/suppliers", async (req, res) => {
  try {
    const r = await query("SELECT * FROM suppliers ORDER BY created_at DESC");
    res.json(r.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

export default router;
