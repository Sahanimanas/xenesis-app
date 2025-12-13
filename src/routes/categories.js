// src/routes/categories.js
import express from "express";
import { query } from "../../config/db.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const router = express.Router();

/** create category */
router.post("/", requireAuth, async (req, res) => {
  const { name, slug } = req.body;
  if (!name || !slug) return res.status(400).json({ error: "name and slug required" });
  try {
    const id = uuidv4();
    await query("INSERT INTO categories (id, name, slug) VALUES ($1,$2,$3)", [id, name, slug]);
    res.status(201).json({ id, name, slug });
  } catch (err) {
    if (err?.code === "23505") return res.status(409).json({ error: "slug exists" });
    console.error(err); res.status(500).json({ error: "Server error" });
  }
});

/** create subcategory */
router.post("/sub", requireAuth, async (req, res) => {
  const { category_id, name, slug } = req.body;
  if (!category_id || !name || !slug) return res.status(400).json({ error: "category_id, name, slug required" });
  try {
    const id = uuidv4();
    await query("INSERT INTO subcategories (id, category_id, name, slug) VALUES ($1,$2,$3,$4)", [id, category_id, name, slug]);
    res.status(201).json({ id, category_id, name, slug });
  } catch (err) {
    if (err?.code === "23505") return res.status(409).json({ error: "slug exists" });
    console.error(err); res.status(500).json({ error: "Server error" });
  }
});

/** list categories + subs */
router.get("/", async (req, res) => {
  try {
    const cats = await query("SELECT id, name, slug FROM categories ORDER BY name");
    const subs = await query("SELECT id, category_id, name, slug FROM subcategories ORDER BY name");
    const map = {};
    cats.rows.forEach(c => map[c.id] = { ...c, subcategories: [] });
    subs.rows.forEach(s => { if (map[s.category_id]) map[s.category_id].subcategories.push(s); });
    res.json(Object.values(map));
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

export default router;
