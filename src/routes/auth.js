// src/routes/auth.js
import express from "express";
import { query } from "../../config/db.js";
import { hashPassword, comparePassword } from "../utils/hash.js";
import { generateToken } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const router = express.Router();

router.post("/register", async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: "name, email, password required" });
  if(role =="admin") return res.status(400).json({ error: "Cannot register as admin" });
  try {
    const hashed = await hashPassword(password);
    const id = uuidv4();
    await query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1,$2,$3,$4,$5)`,
      [id, name, email.toLowerCase(), hashed, role || "sales"]
    );
    const token = generateToken({ id, email: email.toLowerCase(), name, role: role || "sales" });
    res.status(201).json({ token, user: { id, email: email.toLowerCase(), name, role: role || "sales" } });
  } catch (err) {
    if (err?.code === "23505") return res.status(409).json({ error: "Email exists" });
    console.error(err); res.status(500).json({ error: "Server error" });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: "email and password required" });
  try {
    const r = await query("SELECT id, name, email, password_hash, role FROM users WHERE email = $1", [email.toLowerCase()]);
    if (!r.rows.length) return res.status(401).json({ error: "Invalid credentials" });
    const user = r.rows[0];
    const ok = await comparePassword(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });
    const token = generateToken({ id: user.id, email: user.email, name: user.name, role: user.role });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    console.error(err); res.status(500).json({ error: "Server error" });
  }
});

export default router;
