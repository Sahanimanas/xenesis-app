    // src/db.js
import pkg from "pg";
import dotenv from "dotenv";
dotenv.config();

const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Optionally add ssl: { rejectUnauthorized: false } for some hosts
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export default pool;
