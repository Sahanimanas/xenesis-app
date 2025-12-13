// import express from "express";
// import { query } from "../../config/db.js";
// import { requireAdmin, requireAuth } from "../middleware/auth.js";
// import { v4 as uuidv4 } from "uuid";
// router.get("/", requireAuth, async (req, res) => {

//     try{
//         const {name} = req.params;
        
//         const result = await query(
//           "SELECT * FROM users where name = $1 ",[name]
//         );
//     }

// });
// const router = express.Router();