// src/server.js
import express from "express";
import dotenv from "dotenv";
dotenv.config();
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./src/routes/auth.js";
import adminRoutes from "./src/routes/admin.js";
import categoryRoutes from "./src/routes/categories.js";
import productRoutes from "./src/routes/products.js";
import leadRoutes from "./src/routes/leads.js";
import ticketRoutes from "./src/routes/tickets.js";
import supplierRoutes from "./src/routes/suppliers.js";
import inventoryRoutes from "./src/routes/inventory.js";

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => res.json({ ok: true, time: new Date() }));

app.use("/auth", authRoutes);
app.use("/admin", adminRoutes);
app.use("/categories", categoryRoutes);
app.use("/products", productRoutes);
app.use("/leads", leadRoutes);
app.use("/tickets", ticketRoutes);
app.use("/suppliers", supplierRoutes);
app.use("/inventory", inventoryRoutes);

app.use((err, req, res, next) => {
  console.error("Unhandled:", err);
  res.status(500).json({ error: "Internal server error" });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Server listening on ${port}`));
