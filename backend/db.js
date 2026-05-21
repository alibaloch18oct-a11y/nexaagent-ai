import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

const dbPath = process.env.DB_PATH || "nexaagent.sqlite";
const dbDir = path.dirname(dbPath);

if (dbDir && dbDir !== "." && !fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS business_profile (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_name TEXT NOT NULL,
    niche TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    timings TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS knowledge_base (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT DEFAULT 'General',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'General',
    price TEXT DEFAULT 'Ask staff',
    stock TEXT DEFAULT 'Available',
    pta_status TEXT DEFAULT 'Not applicable',
    warranty TEXT DEFAULT 'Ask staff',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT DEFAULT 'Unknown Customer',
    customer_phone TEXT UNIQUE NOT NULL,
    source TEXT DEFAULT 'unknown',
    last_interest TEXT DEFAULT 'General inquiry',
    last_status TEXT DEFAULT 'new',
    highest_intent_score INTEGER DEFAULT 0,
    total_messages INTEGER DEFAULT 0,
    last_message TEXT DEFAULT '',
    last_reply TEXT DEFAULT '',
    first_seen_at TEXT DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TEXT DEFAULT CURRENT_TIMESTAMP,
    notes TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT DEFAULT 'Unknown Customer',
    customer_phone TEXT DEFAULT 'Unknown',
    user_message TEXT NOT NULL,
    ai_reply TEXT NOT NULL,
    lead_status TEXT DEFAULT 'new',
    intent_score INTEGER DEFAULT 0,
    source TEXT DEFAULT 'simulator',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT DEFAULT 'Unknown Customer',
    customer_phone TEXT DEFAULT 'Unknown',
    interest TEXT,
    budget TEXT,
    urgency TEXT,
    status TEXT DEFAULT 'new',
    intent_score INTEGER DEFAULT 0,
    summary TEXT,
    follow_up_at TEXT,
    notes TEXT DEFAULT '',
    source TEXT DEFAULT 'simulator',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_phone TEXT NOT NULL,
    customer_name TEXT DEFAULT 'WhatsApp Customer',
    incoming_message TEXT NOT NULL,
    ai_reply TEXT NOT NULL,
    lead_status TEXT DEFAULT 'new',
    intent_score INTEGER DEFAULT 0,
    status TEXT DEFAULT 'simulated',
    raw_payload TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

function addColumnIfMissing(tableName, columnName, definition) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const exists = columns.some((column) => column.name === columnName);

  if (!exists) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

addColumnIfMissing("leads", "intent_score", "INTEGER DEFAULT 0");
addColumnIfMissing("leads", "follow_up_at", "TEXT");
addColumnIfMissing("leads", "notes", "TEXT DEFAULT ''");
addColumnIfMissing("leads", "source", "TEXT DEFAULT 'simulator'");
addColumnIfMissing("leads", "updated_at", "TEXT");

addColumnIfMissing("conversations", "intent_score", "INTEGER DEFAULT 0");
addColumnIfMissing("conversations", "source", "TEXT DEFAULT 'simulator'");

db.prepare(`
  UPDATE leads
  SET updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)
  WHERE updated_at IS NULL OR updated_at = ''
`).run();

const existingProfile = db.prepare("SELECT * FROM business_profile LIMIT 1").get();

if (!existingProfile) {
  db.prepare(`
    INSERT INTO business_profile 
    (business_name, niche, phone, address, timings)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    "Nexa Mobile Store",
    "Mobile Shop",
    "+92 300 0000000",
    "Karachi, Pakistan",
    "Monday to Saturday, 11 AM to 10 PM"
  );
}

const kbCount = db.prepare("SELECT COUNT(*) AS count FROM knowledge_base").get();

if (kbCount.count === 0) {
  const insertKnowledge = db.prepare(`
    INSERT INTO knowledge_base (title, content, category)
    VALUES (?, ?, ?)
  `);

  insertKnowledge.run(
    "Business Overview",
    "Nexa Mobile Store sells new and used mobile phones, PTA and non-PTA phones, accessories, chargers, covers, handsfree, smart watches, and repair services.",
    "Business"
  );

  insertKnowledge.run(
    "Customer Policy",
    "Prices can change depending on market rate, PTA status, storage, condition, and warranty. If a price is not listed in products, collect customer details and tell them staff will confirm.",
    "Policy"
  );

  insertKnowledge.run(
    "Lead Collection Rule",
    "When a customer shows buying interest, ask for name, phone number, required product, budget, and urgency. Mark serious customers as hot leads.",
    "Sales"
  );

  insertKnowledge.run(
    "Reservation Rule",
    "If a customer says reserve, book, hold, final, confirm, or order, treat it as a hot lead. Confirm that the reservation request is noted, but do not guarantee final reservation until staff confirms availability.",
    "Sales Script"
  );
}

const productCount = db.prepare("SELECT COUNT(*) AS count FROM products").get();

if (productCount.count === 0) {
  const insertProduct = db.prepare(`
    INSERT INTO products 
    (name, category, price, stock, pta_status, warranty, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertProduct.run(
    "iPhone 13 Pro 128GB",
    "iPhone",
    "Rs. 185,000",
    "Available",
    "PTA Approved",
    "7 days checking warranty",
    "Used condition, price can change with market."
  );

  insertProduct.run(
    "iPhone 12 128GB",
    "iPhone",
    "Rs. 135,000",
    "Limited Stock",
    "PTA Approved",
    "7 days checking warranty",
    "Good for customers asking for premium iPhone in lower budget."
  );

  insertProduct.run(
    "Samsung S21 Ultra",
    "Samsung",
    "Rs. 145,000",
    "Available",
    "PTA Approved",
    "7 days checking warranty",
    "Best option for camera and display lovers."
  );

  insertProduct.run(
    "Fast Charger 20W",
    "Accessories",
    "Rs. 2,500",
    "Available",
    "Not applicable",
    "No warranty",
    "Compatible with many Type-C supported phones."
  );
}

export default db;