**API Routes**

- **Base:** `http://<host>:<port>` (default `4000`)
- **Mount points:** See `server.js` for route mounts.

**Auth Routes** (`/auth`)
- **POST /auth/register**
  - **Auth:** public
  - **Body:** `{"name","email","password","role?"}`
  - **Success (201):** `{"token", "user": { id, email, name, role }}`
  - **Errors:** `400` missing fields, `409` email exists

- **POST /auth/login**
  - **Auth:** public
  - **Body:** `{"email","password"}`
  - **Success:** `{"token", "user": { id, name, email, role }}`
  - **Errors:** `400` missing, `401` invalid credentials

**Admin Routes** (`/admin`) — all endpoints require admin (`requireAdmin`)
- **GET /admin/users**
  - **Auth:** admin
  - **Success:** `[{ id, name, email, role, created_at }, ...]`

- **PUT /admin/users/:id/role**
  - **Auth:** admin
  - **Body:** `{"role"}` (allowed: `admin`, `sales`, `purchase`)
  - **Success:** `{"ok": true}`

- **GET /admin/suppliers**
  - **Auth:** admin
  - **Success:** `[{ ...supplier }]`

**Categories Routes** (`/categories`)
- **GET /categories/**
  - **Auth:** public
  - **Success:** `[{ id, name, slug, subcategories: [{ id, category_id, name, slug }] }]`

- **POST /categories/**
  - **Auth:** admin
  - **Body:** `{"name","slug"}`
  - **Success (201):** `{"id","name","slug"}`

- **POST /categories/sub**
  - **Auth:** admin
  - **Body:** `{"category_id","name","slug"}`
  - **Success (201):** `{"id","category_id","name","slug"}`

**Products Routes** (`/products`)
- **GET /products/**
  - **Auth:** public
  - **Success:** `[{ id, name, sku, price, stock, category_id, subcategory_id }, ...]`

- **GET /products/:id**
  - **Auth:** public
  - **Success:** `{ ...product, images: [{ id, url, alt_text }], attributes: [{ attribute_name, attribute_value }] }`

- **POST /products/**
  - **Auth:** authenticated (`requireAuth`)
  - **Content-Type:** `multipart/form-data`
  - **Fields:** `name (required), sku, description, price, stock, category_id, subcategory_id, attributes` (JSON string array)
  - **Files:** `images` (up to 6 files, max 8MB each)
  - **Success (201):** `created product summary { id, name, sku, price, stock }`

- **PUT /products/:id**
  - **Auth:** admin (`requireAdmin`)
  - **Content-Type:** `multipart/form-data`
  - **Fields:** any product fields to update; `attributes` to replace attributes (JSON); `replace_images`=`true` to delete existing images before upload
  - **Files:** `images` (new images)
  - **Success:** updated product summary

- **DELETE /products/:productId/images/:imageId**
  - **Auth:** admin
  - **Success:** `{"ok": true}` (deletes DB record; S3 deletion handled separately if configured)

**Leads Routes** (`/leads`)
- **POST /leads/**
  - **Auth:** authenticated
  - **Body:** `{ product_id, quantity, expected_price?, customer_name? }`
  - **Success (201):** created lead record

- **GET /leads/**
  - **Auth:** authenticated
  - **Behavior:** admin sees all leads; other users see leads created by them
  - **Success:** `[{ ...lead }]`

- **PUT /leads/:id/status**
  - **Auth:** authenticated
  - **Body:** `{ status }`
  - **Success:** `{"ok": true}`

**Tickets Routes** (`/tickets`)
- **POST /tickets/**
  - **Auth:** authenticated
  - **Body (partial):** `{ lead_id?, product_id?, ticket_type, subject, description?, expected_new_price?, preferred_supplier?, total_expected_price?, expected_delivery_date?, supporting_docs?, assigned_to? }`
  - **Success (201):** created ticket

- **GET /tickets/:id**
  - **Auth:** authenticated
  - **Success:** `{ ticket: {...}, activity: [...], supplier_quotes: [...] }`

- **POST /tickets/:id/activity**
  - **Auth:** authenticated
  - **Body:** `{ action?, comment? }`
  - **Success:** `{"ok": true}`

- **POST /tickets/:id/quotes**
  - **Auth:** authenticated
  - **Body:** `{ supplier_id, quoted_price, notes? }`
  - **Success (201):** `{"ok": true}`

- **PUT /tickets/:id/status**
  - **Auth:** authenticated
  - **Body:** `{ status }`
  - **Side-effect:** inserts a `ticket_activity` entry
  - **Success:** `{"ok": true}`

**Suppliers Routes** (`/suppliers`)
- **GET /suppliers/**
  - **Auth:** authenticated (`requireAuth`)
  - **Success:** `[{ ...supplier }]`

- **POST /suppliers/**
  - **Auth:** admin
  - **Body:** `{ name (required), contact?, email? }`
  - **Success (201):** `{ id, name }`

**Inventory Routes** (`/inventory`)
- **POST /inventory/adjust**
  - **Auth:** admin
  - **Body:** `{ product_id, new_stock, change_type?, reason? }`
  - **Behavior:** updates `products.stock` and inserts `inventory_logs`
  - **Success:** `{"ok": true}`

- **GET /inventory/logs**
  - **Auth:** admin
  - **Success:** `[{ ...inventory_log, product_name, changed_by_name }]`

**Middleware & Auth Notes**
- `requireAuth`: protects endpoints; sets `req.user` from JWT token (see `src/middleware/auth.js`).
- `requireAdmin`: requires user role `admin` (used for many admin routes).

**File Uploads (Products)**
- Product images are uploaded via multipart and temporarily stored in memory by `multer` (limit 8MB per file). The server then calls `uploadBufferToS3` and stores URLs in `product_images`.

**Where to look in code**
- Route definitions: `src/routes/*.js`
- Mounts: `server.js` (top-level paths)
- Auth/middleware: `src/middleware/auth.js`
- DB access: `config/db.js`

If you want, I can:
- add example `curl` snippets for each endpoint
- generate an OpenAPI spec (YAML/JSON)

File: `docs/ROUTES.md`
