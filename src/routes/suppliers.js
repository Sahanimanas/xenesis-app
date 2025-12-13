// src/routes/suppliers.js
import express from "express";
import { query } from "../../config/db.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const router = express.Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const totalResult = await query("SELECT COUNT(*) FROM suppliers");
    const totalCount = parseInt(totalResult.rows[0].count);
    const totalPages = Math.ceil(totalCount / limit);
    const result = await query(
      "SELECT * FROM suppliers ORDER BY created_at DESC LIMIT $1 OFFSET $2",
      [limit, offset]
    );
    
    res.json({  page, limit,totalPages, suppliers: result.rows , });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});
router.get("/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query("SELECT * FROM suppliers WHERE id = $1", [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Supplier not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});
router.post("/", requireAuth, async (req, res) => {
  try {
    const {
      companyName,
      phoneNumber,
      emailAddress,
      contactPerson,
      gst,
      address,
      websiteUrl,
      productsServices
    } = req.body;

    if (!companyName) {
      return res.status(400).json({ error: "companyName is required" });
    }

    const id = uuidv4();

    await query(
      `INSERT INTO suppliers 
      (id, company_name, phone_number, email, contact_person, gst, address, website_url, product_offered)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        companyName,
        phoneNumber || null,
        emailAddress || null,
        contactPerson || null,
        gst || null,
        address || null,
        websiteUrl || null,
        productsServices || null,
      ]
    );

    res.status(201).json({ id, companyName });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query("DELETE FROM suppliers WHERE id = $1 RETURNING id", [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Supplier not found" });
    }

    res.json({ message: "Supplier deleted", id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});


export default router;
