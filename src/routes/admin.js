// src/routes/admin.js
import express from "express";
import { requireAdmin } from "../middleware/auth.js";
import { query } from "../../config/db.js";
import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcrypt";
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
router.post("/users/:id/deactivate", async (req, res) => {
  try {
    const { id } = req.params;
    await query("UPDATE users SET active=false WHERE id=$1", [id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.post("/users/:id/activate", async (req, res) => {
  try {
    const { id } = req.params;
    await query("UPDATE users SET active=true WHERE id=$1", [id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});
router.post("/add-user", async (req, res) => { 
  const { name, email,password,role} = req.body;
  if (!name || !email || !password || !role) return res.status(400).json({ error: "name, email, password, role required" });

  try {
    const id = uuidv4();
    const passwordHash = await bcrypt.hash(password, 10);
    await query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1,$2,$3,$4,$5)`,
      [id, name, email.toLowerCase(), passwordHash, role]
    );
    res.status(201).json({ user: { id, email: email.toLowerCase(), name, role } });
  } catch (err) {
    if (err?.code === "23505") return res.status(409).json({ error: "Email exists" });
    console.error(err); res.status(500).json({ error: "Server error" });
  }

});

router.get("/suppliers", async (req, res) => {
  try {
    const r = await query("SELECT * FROM suppliers ORDER BY created_at DESC");
    res.json(r.rows);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await query("DELETE FROM users WHERE id=$1", [id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});   

router.get("/stats",async (req, res) => {
  try{
    const sales = await query("SELECT COUNT(*) FROM users where role='sales'");
    const purchase = await query("SELECT COUNT(*) FROM users where role='purchase'");
    const admin = await query("SELECT COUNT(*) FROM users where role='admin'");
    const productCountR = await query("SELECT COUNT(*) FROM products");
    const supplierCountR = await query("SELECT COUNT(*) FROM suppliers");
    const completed_tickets = await query("SELECT COUNT(*) FROM tickets where status!='completed'");
    const pending_tickets = await query("SELECT COUNT(*) FROM tickets where status!='pending'");
    res.json({
     user:{ sales: parseInt(sales.rows[0].count,10),
      purchase: parseInt(purchase.rows[0].count,10),
      admin: parseInt(admin.rows[0].count,10),
     },
     inventory:{
      productCount: parseInt(productCountR.rows[0].count,10),
      supplierCount: parseInt(supplierCountR.rows[0].count,10),
     },
      tickets:{ completed: parseInt(completed_tickets.rows[0].count,10),
      pending: parseInt(pending_tickets.rows[0].count,10),
     }  
    }); 
  } 
  catch(err){ console.error(err); res.status(500).json({ error: "Server error" }); }
    
  });  
  
export default router;
