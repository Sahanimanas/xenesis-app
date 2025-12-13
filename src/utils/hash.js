// src/utils/hash.js
import bcrypt from "bcrypt";
import dotenv from "dotenv";
dotenv.config();

const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || "12", 10);

export function hashPassword(password) {
  return bcrypt.hash(password, saltRounds);
}

export function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}
