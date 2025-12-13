// src/routes/tickets.js
import express from "express";
import { query } from "../../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";
import multer from "multer";
const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
import { uploadBufferToS3 } from "../../config/s3.js";
router.post("/", requireAuth, upload.array("supportingDocs", 10), async (req, res) => {
  try {
    console.log("BODY:", req.body);
    console.log("FILES:", req.files);

    const {
      leadId,
      productName,
      ticketType,
      subject,
      notesFromSales,
      expectedNewPrice,
      preferredSupplier,
      totalExpectedPrice,
      expectedDeliveryDate,
      assignedTo,
    } = req.body;

    if (!ticketType || !subject)
      return res.status(400).json({ error: "ticketType and subject required" });

    const id = uuidv4();
const description = notesFromSales || null;
    // ---------------------------
    // 📌 PROCESS FILES → UPLOAD TO S3
    // ---------------------------
    let uploadedFiles = [];

    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        try {
          const url = await uploadBufferToS3(
            file.buffer,
            file.originalname,
            file.mimetype
          );
          uploadedFiles.push(url);
        } catch (err) {
          console.error("FILE UPLOAD ERROR:", err);
        }
      }
    }

    // convert to JSON string for DB
    const supportingDocsJson = uploadedFiles.length
      ? JSON.stringify(uploadedFiles)
      : null;

    // ---------------------------
    // INSERT TICKET INTO DB
    // ---------------------------
    await query(
      `INSERT INTO tickets (
         id, lead_id, product_name, ticket_type, subject, description,
         expected_new_price, preferred_supplier, total_expected_price,
         expected_delivery_date, supporting_docs, created_by, assigned_to
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id,
        leadId || null,
        productName ,
        ticketType,
        subject,
        description || null,
        expectedNewPrice || null,
        preferredSupplier || null,
        totalExpectedPrice || null,
        expectedDeliveryDate || null,
        supportingDocsJson, // store JSON array
        req.user.id,
        assignedTo || null
      ]
    );

    // ---------------------------
    // INSERT ACTIVITY LOG
    // ---------------------------
    // const aid = uuidv4();
    // await query(
    //   `INSERT INTO ticket_activity (id, ticket_id, user_id, action, comment)
    //    VALUES ($1,$2,$3,$4,$5)`,
    //   [aid, id, req.user.id, "created", `Ticket created: ${ticketType}`]
    // );

    const r = await query("SELECT * FROM tickets WHERE id=$1", [id]);
    res.status(201).json(r.rows[0]);

  } catch (err) {
    console.error("ERROR:", err);
    res.status(500).json({ error:err });
  }
});

router.post(
  "/existing_product",
  requireAuth,
  upload.array("supportingDocs", 10),
  async (req, res) => {
    try {
      console.log("BODY:", req.body);
      console.log("FILES:", req.files);

      const {
        productId,
        currentProductName,
        ticketType,
        reasonForUpdate,
        expectedNewPrice,
        totalExpectedPrice,
        assignedTo
      } = req.body;

      if (!ticketType || !productId)
        return res.status(400).json({ error: "ticketType and productId required" });

      const id = uuidv4();

      // ---------------------------
      // 📌 FILE UPLOADS → S3
      // ---------------------------
      let uploadedFiles = [];

      if (req.files && req.files.length > 0) {
        for (const file of req.files) {
          try {
            const url = await uploadBufferToS3(
              file.buffer,
              file.originalname,
              file.mimetype
            );
            uploadedFiles.push(url);
          } catch (err) {
            console.error("FILE UPLOAD ERROR:", err);
                  res.status(500).json({ error: err });

          }
        }
      }

      const supportingDocsJson =
        uploadedFiles.length > 0 ? JSON.stringify(uploadedFiles) : null;

      // ---------------------------
      // 📌 INSERT EXISTING PRODUCT TICKET
      // ---------------------------
      await query(
        `
        INSERT INTO tickets(
          id,
          product_id,
          product_name,
          ticket_type,
          reason_for_update,
          expected_new_price,
          total_expected_price,
          supporting_docs,
          created_by,
          assigned_to
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      `,
        [
          id,
          productId || null,
          currentProductName || null,
          ticketType,
          reasonForUpdate || null,
          expectedNewPrice || null,
          totalExpectedPrice || null,
          supportingDocsJson,
          req.user.id,
          assignedTo || null // Make sure assignedTo matches your new column type
        ]
      );

      
      const result = await query("SELECT * FROM tickets WHERE id = $1", [id]);

      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error("ERROR:", err);
      res.status(500).json({ error: err });
    }
  }
);

router.post(
  "/bulk_order",
  requireAuth,
  upload.array("supportingDocs", 10),
  async (req, res) => {
    try {
      const {
        productId,
        quantity,
        expectedUnitPrice,
        totalExpectedPrice,
        preferredSupplier,
        deliveryDate,
        reasonForBulkOrder,
        assignedTo
      } = req.body;

      if (!productId || !quantity)
        return res.status(400).json({ error: "productId and quantity are required" });

      const id = uuidv4();

      // Upload files → S3
      let uploadedFiles = [];
      for (const file of req.files || []) {
        const url = await uploadBufferToS3(
          file.buffer,
          file.originalname,
          file.mimetype
        );
        uploadedFiles.push(url);
      }
      const supportingDocsJson =
        uploadedFiles.length ? JSON.stringify(uploadedFiles) : null;

      // INSERT
      await query(
        `INSERT INTO tickets (
          id,
          ticket_type,
          product_id,
          quantity,
          expected_unit_price,
          total_expected_price,
          preferred_supplier,
          delivery_date,
          reason_for_bulk_order,
          supporting_docs,
          created_by,
          assigned_to
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        `,
        [
          id,
          "bulk_order",
          productId,
          quantity,
          expectedUnitPrice || null,
          totalExpectedPrice || null,
          preferredSupplier || null,
          deliveryDate || null,
          reasonForBulkOrder || null,
          supportingDocsJson,
          req.user.id,
          assignedTo || null
        ]
      );

      const result = await query(
        "SELECT * FROM tickets WHERE id=$1",
        [id]
      );

      res.status(201).json(result.rows[0]);
    } catch (err) {
      console.error("ERROR:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

router.get("/", requireAuth, async (req, res) => {
  try {
    // Convert query params to numbers with defaults
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    // Calculate offset
    const offset = (page - 1) * limit;
const users= [];
    // Fetch paginated records
    const tickets = await query(
  `SELECT * 
   FROM tickets
   ORDER BY created_at DESC 
   LIMIT $1 OFFSET $2`,
  [limit, offset]
);

   
    const updated_tickets = await Promise.all(tickets.rows.map(async (data)=>{
      // console.log(data.created_by)
      const user = await query('select name from users where id=$1',[data.created_by]);
      
      
      return{
        ...data,
        created_by:user.rows[0].name || null,
      }
    })
    
  )
    
    // Count total records
    const totalResult = await query("SELECT COUNT(*) FROM tickets");
    const total = parseInt(totalResult.rows[0].count);


    res.status(200).json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data: updated_tickets
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error in getting tickets" });
  }
});




router.get("/:id", requireAuth, async (req, res) => {
  try {
    const r = await query("SELECT * FROM tickets WHERE id=$1 ", [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: "Not found" });

    const updated_detail= await Promise.all(r.rows.map(async(data)=>{
          const user = await query('select name from users where id=$1',[data.created_by]);
          return{
            ...data,
            created_by:user.rows[0].name,
          }
    }))

      res.json({ tickets: updated_detail });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

// router.post("/:id/activity", requireAut/* acc */d, async (req, res) => {
//   try {
//     const { action, comment } = req.body;
//     const aid = uuidv4();
//     await query("INSERT INTO ticket_activity (id, ticket_id, user_id, action, comment) VALUES ($1,$2,$3,$4,$5)", [aid, req.params.id, req.user.id, action || "comment", comment || null]);
//     res.json({ ok: true });
//   } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
// });

// router.post("/:id/quotes", requireAuth, async (req, res) => {
//   try {
//     const { supplier_id, quoted_price, notes } = req.body;
//     const qid = uuidv4();
//     await query("INSERT INTO supplier_quotes (id, ticket_id, supplier_id, quoted_price, notes) VALUES ($1,$2,$3,$4,$5)", [qid, req.params.id, supplier_id, quoted_price, notes || null]);
//     const aid = uuidv4();
//     await query("INSERT INTO ticket_activity (id, ticket_id, user_id, action, comment) VALUES ($1,$2,$3,$4,$5)", [aid, req.params.id, req.user.id, "supplier_quote", `Quote: ${quoted_price}`]);
//     res.status(201).json({ ok: true });
//   } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
// });

// router.put("/:id/status", requireAuth, async (req, res) => {
//   try {
//     const { status } = req.body;
//     await query("UPDATE tickets SET status=$1, updated_at=NOW() WHERE id=$2", [status, req.params.id]);
//     const aid = uuidv4();
//     await query("INSERT INTO ticket_activity (id, ticket_id, user_id, action, comment) VALUES ($1,$2,$3,$4,$5)", [aid, req.params.id, req.user.id, "status_change", status]);
//     res.json({ ok: true });
//   } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
// });


router.post("/:ticketId/responses", requireAuth, upload.array("attachments", 10), async (req, res) => {
  try {
    const { title, description } = req.body;
    const { ticketId } = req.params;

    if (!title) return res.status(400).json({ error: "title required" });

    // UPLOAD FILES
    let uploadedUrls = [];

    if (req.files && req.files.length > 0) {
      for (const f of req.files) {
        const url = await uploadBufferToS3(f.buffer, f.originalname, f.mimetype);
        uploadedUrls.push(url);
      }
    }

    const id = uuidv4();

    await query(`
      INSERT INTO ticket_responses (id, ticket_id, user_id, title, description, attachments)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      id,
      ticketId,
      req.user.id,
      title,
      description || null,
      uploadedUrls.length ? JSON.stringify(uploadedUrls) : null
    ]);

    res.json({ success: true, response_id: id });
  } catch (err) {
    console.error("ERROR:", err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:ticketId/responses", requireAuth, async (req, res) => {
  const r = await query(
    "SELECT * FROM ticket_responses WHERE ticket_id=$1 ORDER BY created_at",
    [req.params.ticketId]
  );
  res.json(r.rows);
});


export default router;
