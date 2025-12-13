// src/routes/products.js
import express from "express";
import multer from "multer";
import { query } from "../../config/db.js";
import { uploadBufferToS3 } from "../../config/s3.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { v4 as uuidv4 } from "uuid";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

/** list products (public) */
router.get("/", async (req, res) => {
  try {
    // Get all products with their primary image
    const productsResult = await query(`
      SELECT 
        p.id, 
        p.product_name, 
        p.sku, 
        p.price, 
        p.stock, 
        p.category_id, 
        p.subcategory_id,
        p.image_url,
        p.created_at
      FROM products p
      ORDER BY p.created_at DESC
    `);

    // Get all product images
    const imagesResult = await query(`
      SELECT 
        product_id, 
        id as image_id, 
        url,
        alt_text
      FROM product_images 
      ORDER BY product_id, created_at
    `);

    // Group images by product_id
    const imagesByProduct = {};
    imagesResult.rows.forEach(img => {
      if (!imagesByProduct[img.product_id]) {
        imagesByProduct[img.product_id] = [];
      }
      imagesByProduct[img.product_id].push({
        id: img.image_id,
        url: img.url,
        alt_text: img.alt_text
      });
    });

    // Combine products with their images
    const products = productsResult.rows.map(product => ({
      ...product,
      images: imagesByProduct[product.id] || []
    }));

    res.json(products);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

/** get product details including images & attributes */
router.get("/:id", async (req, res) => {
  try {
    const r = await query("SELECT * FROM products WHERE id=$1", [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ error: "Not found" });

    const imgs = await query("SELECT id, url, alt_text FROM product_images WHERE product_id=$1 ORDER BY created_at ASC", [req.params.id]);
    const attrs = await query("SELECT attribute_name, attribute_value FROM product_subcategory_details WHERE product_id=$1", [req.params.id]);

    res.json({ ...r.rows[0], images: imgs.rows, attributes: attrs.rows });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

/**
 * create product (purchase or admin)
 * multipart/form-data:
 *  - fields: name, sku, description, price, stock, category_id, subcategory_id, attributes (JSON string)
 *  - files: images (multiple)
 */
// Helper function to validate UUID format
// Helper function to validate UUID format
function isValidUUID(str) {
  if (!str) return false;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
}

// Helper function to convert ID to UUID or return null
async function resolveToUUID(value, tableName) {
  if (!value) return null;
  
  // If already a valid UUID, return it
  if (isValidUUID(value)) {
    return value;
  }
  
  // If not a valid UUID, try to look up in database but don't fail
  try {
    const result = await query(
      `SELECT id FROM ${tableName} WHERE name = $1 OR id::text = $1 LIMIT 1`,
      [value]
    );
    
    if (result.rows.length > 0) {
      return result.rows[0].id;
    }
    
    // Not found - just return null, don't throw error
    return null;
  } catch (err) {
    // Database lookup failed - just return null
    console.warn(`Could not resolve ${tableName} for value '${value}':`, err.message);
    return null;
  }
}

router.post("/", requireAuth, upload.array("images", 6), async (req, res) => {
  try {
    const { 
      productName, 
      sku, 
      description, 
      price = 0, 
      stock = 0, 
      category_id, 
      subcategory_id,
      supplier_id,
      attributes 
    } = req.body;

    // Validate required fields
    if (!productName) {
      return res.status(400).json({ error: "name required" });
    }
    const name = productName;
    

    const id = uuidv4();
    const createdBy = req.user.id;

    // Verify created_by is valid UUID (from auth middleware)
    if (!isValidUUID(createdBy)) {
      return res.status(400).json({ 
        error: "Invalid user ID from authentication" 
      });
    }

    // Convert category_id and subcategory_id to UUIDs if needed
    let resolvedCategoryId = null;
    let resolvedSubcategoryId = null;

    if (category_id) {
      resolvedCategoryId = await resolveToUUID(category_id, 'categories');
    }

    if (subcategory_id) {
      resolvedSubcategoryId = await resolveToUUID(subcategory_id, 'subcategories');
    }

    // Upload images FIRST before any database insertion
    const uploadedImages = [];
    if (req.files && req.files.length) {
      for (const file of req.files) {
        try {
          const url = await uploadBufferToS3(file.buffer, file.originalname, file.mimetype);
          uploadedImages.push({
            id: uuidv4(),
            url: url
          });
        } catch (err) {
          console.error("Image upload failed:", err?.message || err);
          // If any image fails, return error without creating product
          return res.status(500).json({ 
            error: "Failed to upload images. Product not created.",
            details: err?.message || "Image upload error"
          });
        }
      }
    }

    // Only insert product AFTER all images are uploaded successfully
    await query(
      `INSERT INTO products (id, product_name, sku, description, price, stock, category_id, subcategory_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id, 
        name, 
        sku || null, 
        description || null, 
        price, 
        stock, 
        resolvedCategoryId,
        resolvedSubcategoryId,
        createdBy
      ]
    );

    // Insert uploaded images into database
    for (const img of uploadedImages) {
      await query(
        "INSERT INTO product_images (id, product_id, url) VALUES ($1,$2,$3)", 
        [img.id, id, img.url]
      );
    }

    // Handle attributes
    let attrs = [];
    try {
      attrs = attributes ? JSON.parse(attributes) : [];
    } catch (err) {
      console.warn("Failed to parse attributes:", err.message);
      attrs = [];
    }

    for (const attr of attrs) {
      if (attr.name && attr.value) {
        await query(
          "INSERT INTO product_subcategory_details (id, product_id, attribute_name, attribute_value) VALUES ($1,$2,$3,$4)", 
          [uuidv4(), id, attr.name, attr.value]
        );
      }
    }

    // Fetch and return created product with category details
    const created = await query(
      `SELECT 
        p.id, p.product_name, p.sku, p.price, p.stock,
        c.name as category_name,
        s.name as subcategory_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN subcategories s ON p.subcategory_id = s.id
       WHERE p.id=$1`, 
      [id]
    );
    
    res.status(201).json({
      ...created.rows[0],
      images: uploadedImages.map(img => img.url),
      images_count: uploadedImages.length
    });

  } catch (err) {
    console.error("Product creation error:", err);
    
    // Handle specific PostgreSQL errors
    if (err.code === '23503') {
      return res.status(400).json({ 
        error: "Invalid foreign key reference. Category or subcategory does not exist." 
      });
    }
    
    if (err.code === '23505') {
      return res.status(400).json({ 
        error: "SKU already exists. Please use a unique SKU." 
      });
    }
    
    res.status(500).json({ error: "Server error" });
  }
});
/** update product (admin) */
router.put("/:id", requireAdmin, upload.array("images", 6), async (req, res) => {
  try {
    const id = req.params.id;
    const exr = await query("SELECT * FROM products WHERE id=$1", [id]);
    if (!exr.rows.length) return res.status(404).json({ error: "Not found" });
    const ex = exr.rows[0];

    const { name, sku, description, price, stock, category_id, subcategory_id, attributes, replace_images } = req.body;

    await query(
      `UPDATE products SET product_name=$1, sku=$2, description=$3, price=$4, stock=$5, category_id=$6, subcategory_id=$7, created_at=created_at WHERE id=$8`,
      [
        name || ex.name,
        sku || ex.sku,
        description !== undefined ? description : ex.description,
        price !== undefined ? price : ex.price,
        stock !== undefined ? stock : ex.stock,
        category_id || ex.category_id,
        subcategory_id || ex.subcategory_id,
        id
      ]
    );

    // if replace_images === 'true', delete existing images (DB only) before adding new
    if (replace_images === "true") {
      await query("DELETE FROM product_images WHERE product_id = $1", [id]);
    }

    if (req.files && req.files.length) {
      for (const file of req.files) {
        try {
          const url = await uploadBufferToS3(file.buffer, file.originalname, file.mimetype);
          const imgId = uuidv4();
          await query("INSERT INTO product_images (id, product_id, url) VALUES ($1,$2,$3)", [imgId, id, url]);
        } catch (err) {
          console.warn("image upload failed", err?.message || err);
        }
      }
    }

    // replace attributes if provided
    if (attributes) {
      await query("DELETE FROM product_subcategory_details WHERE product_id=$1", [id]);
      let attrs = [];
      try { attrs = JSON.parse(attributes); } catch { attrs = []; }
      for (const a of attrs) if (a.name && a.value) await query("INSERT INTO product_subcategory_details (id, product_id, attribute_name, attribute_value) VALUES ($1,$2,$3,$4)", [uuidv4(), id, a.name, a.value]);
    }

    const r = await query("SELECT id, product_name, sku, price, stock FROM products WHERE id=$1", [id]);
    res.json(r.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

/** delete a product image (admin) */
router.delete("/:productId/images/:imageId", requireAdmin, async (req, res) => {
  try {
    const { productId, imageId } = req.params;
    await query("DELETE FROM product_images WHERE id=$1 AND product_id=$2", [imageId, productId]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

export default router;
