import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import db from "./db.js";
import { askAgent } from "./agent.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5050;

function normalizePhone(phone) {
  return String(phone || "Not provided")
    .replace(/[^\d+]/g, "")
    .trim() || "Not provided";
}

function normalizeText(value) {
  return String(value || "").trim();
}

function getBetterStatus(oldStatus, newStatus) {
  const rank = {
    new: 1,
    warm: 2,
    hot: 3,
    contacted: 4,
    converted: 5,
    lost: 0
  };

  return (rank[newStatus] || 1) >= (rank[oldStatus] || 1)
    ? newStatus
    : oldStatus;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getBusinessProfile() {
  return db.prepare("SELECT * FROM business_profile LIMIT 1").get();
}

function getTomorrowFollowUp() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(12, 0, 0, 0);
  return date.toISOString().slice(0, 16);
}

function upsertCustomerProfile({
  customerName,
  customerPhone,
  message,
  reply,
  lead,
  source
}) {
  const cleanPhone = normalizePhone(customerPhone);
  const cleanName = normalizeText(customerName) || "Unknown Customer";

  const existing = db
    .prepare("SELECT * FROM customers WHERE customer_phone = ?")
    .get(cleanPhone);

  if (!existing) {
    db.prepare(`
      INSERT INTO customers
      (customer_name, customer_phone, source, last_interest, last_status, highest_intent_score, total_messages, last_message, last_reply, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cleanName,
      cleanPhone,
      source || "unknown",
      lead.interest || "General inquiry",
      lead.status || "new",
      Number(lead.intent_score || 0),
      1,
      message,
      reply,
      `Customer created from ${source || "unknown"}.`
    );

    return;
  }

  const bestName =
    existing.customer_name === "Unknown Customer" || existing.customer_name === "Website Customer"
      ? cleanName
      : existing.customer_name;

  const bestStatus = getBetterStatus(existing.last_status, lead.status || "new");
  const highestIntent = Math.max(
    Number(existing.highest_intent_score || 0),
    Number(lead.intent_score || 0)
  );

  db.prepare(`
    UPDATE customers
    SET customer_name = ?,
        source = ?,
        last_interest = ?,
        last_status = ?,
        highest_intent_score = ?,
        total_messages = ?,
        last_message = ?,
        last_reply = ?,
        last_seen_at = CURRENT_TIMESTAMP
    WHERE customer_phone = ?
  `).run(
    bestName,
    source || existing.source || "unknown",
    lead.interest || existing.last_interest || "General inquiry",
    bestStatus,
    highestIntent,
    Number(existing.total_messages || 0) + 1,
    message,
    reply,
    cleanPhone
  );
}

function findExistingActiveLead(customerPhone, interest) {
  const cleanPhone = normalizePhone(customerPhone);
  const cleanInterest = normalizeText(interest).toLowerCase();

  const activeLeads = db
    .prepare(`
      SELECT *
      FROM leads
      WHERE customer_phone = ?
      AND status NOT IN ('converted', 'lost')
      ORDER BY id DESC
      LIMIT 10
    `)
    .all(cleanPhone);

  if (activeLeads.length === 0) return null;

  const exact = activeLeads.find(
    (lead) => normalizeText(lead.interest).toLowerCase() === cleanInterest
  );

  if (exact) return exact;

  const related = activeLeads.find((lead) => {
    const oldInterest = normalizeText(lead.interest).toLowerCase();

    if (!oldInterest || !cleanInterest) return false;

    return (
      oldInterest.includes(cleanInterest) ||
      cleanInterest.includes(oldInterest) ||
      oldInterest.split(/\s+/).some((word) => word.length > 3 && cleanInterest.includes(word))
    );
  });

  return related || activeLeads[0];
}

function upsertLead({
  lead,
  message,
  customerName,
  customerPhone,
  source
}) {
  const cleanPhone = normalizePhone(customerPhone);
  const cleanName = normalizeText(customerName) || lead.customer_name || "Unknown Customer";

  const shouldSaveLead =
    lead.status === "hot" ||
    lead.status === "warm" ||
    Number(lead.intent_score || 0) >= 40;

  if (!shouldSaveLead) return;

  const existingLead = findExistingActiveLead(cleanPhone, lead.interest);

  if (!existingLead) {
    db.prepare(`
      INSERT INTO leads
      (customer_name, customer_phone, interest, budget, urgency, status, intent_score, summary, follow_up_at, notes, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      lead.customer_name || cleanName,
      cleanPhone,
      lead.interest || "General inquiry",
      lead.budget || "Not confirmed",
      lead.urgency || "low",
      lead.status || "new",
      Number(lead.intent_score || 0),
      lead.summary || message,
      getTomorrowFollowUp(),
      `Auto-created by NexaAgent AI from ${source || "unknown"}. Follow up with this customer.`,
      source || "unknown"
    );

    return;
  }

  const mergedStatus = getBetterStatus(existingLead.status, lead.status || "new");
  const mergedIntent = Math.max(
    Number(existingLead.intent_score || 0),
    Number(lead.intent_score || 0)
  );

  const mergedBudget =
    existingLead.budget && existingLead.budget !== "Not confirmed"
      ? existingLead.budget
      : lead.budget || "Not confirmed";

  const mergedUrgency =
    lead.urgency === "high" || existingLead.urgency === "high"
      ? "high"
      : lead.urgency === "medium" || existingLead.urgency === "medium"
        ? "medium"
        : "low";

  const mergedSummary = `${existingLead.summary || ""}\n\nLatest: ${lead.summary || message}`.trim();

  const mergedNotes = `${existingLead.notes || ""}\nUpdated from ${source || "unknown"}: ${message}`.trim();

  db.prepare(`
    UPDATE leads
    SET customer_name = ?,
        interest = ?,
        budget = ?,
        urgency = ?,
        status = ?,
        intent_score = ?,
        summary = ?,
        notes = ?,
        source = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    lead.customer_name || cleanName,
    lead.interest || existingLead.interest || "General inquiry",
    mergedBudget,
    mergedUrgency,
    mergedStatus,
    mergedIntent,
    mergedSummary,
    mergedNotes,
    source || existingLead.source || "unknown",
    existingLead.id
  );
}

function saveConversationAndLead({
  message,
  reply,
  lead,
  customerName,
  customerPhone,
  source
}) {
  const cleanPhone = normalizePhone(customerPhone);
  const cleanName = normalizeText(customerName) || lead.customer_name || "Unknown Customer";
  const cleanSource = source || "unknown";

  db.prepare(`
    INSERT INTO conversations
    (customer_name, customer_phone, user_message, ai_reply, lead_status, intent_score, source)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    lead.customer_name || cleanName,
    cleanPhone,
    message,
    reply,
    lead.status || "new",
    Number(lead.intent_score || 0),
    cleanSource
  );

  upsertCustomerProfile({
    customerName: lead.customer_name || cleanName,
    customerPhone: cleanPhone,
    message,
    reply,
    lead,
    source: cleanSource
  });

  upsertLead({
    lead,
    message,
    customerName: lead.customer_name || cleanName,
    customerPhone: cleanPhone,
    source: cleanSource
  });
}

function buildReportHtml({ title, subtitle, body }) {
  const profile = getBusinessProfile();

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      background: #f3f6fb;
      color: #0f172a;
      font-family: Arial, Helvetica, sans-serif;
    }
    .report {
      max-width: 1100px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 20px 60px rgba(15, 23, 42, 0.12);
    }
    .header {
      background: linear-gradient(135deg, #07111f, #0f3d5e, #0ea5e9);
      color: white;
      padding: 34px;
      position: relative;
    }
    .eyebrow {
      text-transform: uppercase;
      letter-spacing: 2px;
      font-size: 12px;
      opacity: 0.85;
      margin: 0 0 8px;
      font-weight: 700;
    }
    h1 { margin: 0; font-size: 34px; letter-spacing: -0.5px; }
    .subtitle { margin: 10px 0 0; opacity: 0.9; line-height: 1.5; }
    .business-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      padding: 22px 34px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }
    .info-box {
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 14px;
      background: white;
    }
    .info-box span {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #64748b;
      font-weight: 800;
      margin-bottom: 6px;
    }
    .info-box strong { font-size: 14px; color: #0f172a; }
    .content { padding: 34px; }
    .section-title { margin: 0 0 16px; font-size: 22px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
    th { text-align: left; background: #0f172a; color: white; padding: 12px; border: 1px solid #0f172a; }
    td { padding: 12px; border: 1px solid #e2e8f0; vertical-align: top; line-height: 1.45; }
    tr:nth-child(even) td { background: #f8fafc; }
    .badge {
      display: inline-block;
      padding: 5px 9px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 11px;
      background: #e0f2fe;
      color: #0369a1;
      text-transform: uppercase;
    }
    .badge.hot { background: #dcfce7; color: #166534; }
    .badge.warm { background: #fef3c7; color: #92400e; }
    .summary-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 26px; }
    .summary-card { border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px; background: #f8fafc; }
    .summary-card span { display: block; font-size: 12px; color: #64748b; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; }
    .summary-card strong { display: block; margin-top: 8px; font-size: 30px; color: #0f172a; }
    .quotation-box { border: 1px solid #e2e8f0; border-radius: 18px; padding: 24px; background: #f8fafc; margin-bottom: 24px; }
    .quotation-row { display: flex; justify-content: space-between; gap: 20px; border-bottom: 1px solid #e2e8f0; padding: 12px 0; }
    .quotation-row:last-child { border-bottom: none; }
    .quotation-row span { color: #64748b; font-weight: 700; }
    .quotation-row strong { text-align: right; }
    .footer { padding: 22px 34px; background: #0f172a; color: white; font-size: 12px; display: flex; justify-content: space-between; gap: 20px; }
    .print-actions { max-width: 1100px; margin: 0 auto 18px; display: flex; justify-content: flex-end; gap: 10px; }
    button { border: none; padding: 12px 18px; border-radius: 12px; background: #0ea5e9; color: white; font-weight: 800; cursor: pointer; }
    .secondary { background: #0f172a; }
    @media print {
      body { background: white; padding: 0; }
      .report { box-shadow: none; border-radius: 0; }
      .print-actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="print-actions">
    <button onclick="window.print()">Print / Save PDF</button>
    <button class="secondary" onclick="window.close()">Close</button>
  </div>

  <div class="report">
    <div class="header">
      <p class="eyebrow">NexaAgent AI Report</p>
      <h1>${escapeHtml(title)}</h1>
      <p class="subtitle">${escapeHtml(subtitle)}</p>
    </div>

    <div class="business-grid">
      <div class="info-box">
        <span>Business</span>
        <strong>${escapeHtml(profile?.business_name || "Nexa Business")}</strong>
      </div>
      <div class="info-box">
        <span>Niche</span>
        <strong>${escapeHtml(profile?.niche || "Business")}</strong>
      </div>
      <div class="info-box">
        <span>Phone</span>
        <strong>${escapeHtml(profile?.phone || "Not set")}</strong>
      </div>
      <div class="info-box">
        <span>Timings</span>
        <strong>${escapeHtml(profile?.timings || "Not set")}</strong>
      </div>
    </div>

    <div class="content">${body}</div>

    <div class="footer">
      <span>Generated by NexaAgent AI</span>
      <span>${new Date().toLocaleString()}</span>
    </div>
  </div>
</body>
</html>
`;
}

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "NexaAgent AI backend is running",
    version: "1.8.0",
    upgrade: "Customer CRM, duplicate lead merge, public chat source, and reservation memory enabled"
  });
});

app.get("/api/dashboard", (req, res) => {
  const totalConversations = db.prepare("SELECT COUNT(*) AS count FROM conversations").get();
  const totalCustomers = db.prepare("SELECT COUNT(*) AS count FROM customers").get();
  const totalLeads = db.prepare("SELECT COUNT(*) AS count FROM leads").get();
  const hotLeads = db.prepare("SELECT COUNT(*) AS count FROM leads WHERE status = 'hot'").get();
  const warmLeads = db.prepare("SELECT COUNT(*) AS count FROM leads WHERE status = 'warm'").get();
  const convertedLeads = db.prepare("SELECT COUNT(*) AS count FROM leads WHERE status = 'converted'").get();
  const knowledgeItems = db.prepare("SELECT COUNT(*) AS count FROM knowledge_base").get();
  const products = db.prepare("SELECT COUNT(*) AS count FROM products").get();
  const avgIntent = db.prepare("SELECT ROUND(AVG(intent_score), 0) AS score FROM leads").get();
  const whatsappMessages = db.prepare("SELECT COUNT(*) AS count FROM whatsapp_logs").get();

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString().slice(0, 16);

  const todayFollowUps = db
    .prepare("SELECT COUNT(*) AS count FROM leads WHERE follow_up_at LIKE ?")
    .get(`${today}%`);

  const overdueFollowUps = db
    .prepare(`
      SELECT COUNT(*) AS count 
      FROM leads 
      WHERE follow_up_at IS NOT NULL 
      AND follow_up_at != '' 
      AND follow_up_at < ?
      AND status NOT IN ('converted', 'lost')
    `)
    .get(now);

  res.json({
    success: true,
    stats: {
      totalConversations: totalConversations.count,
      totalCustomers: totalCustomers.count,
      totalLeads: totalLeads.count,
      hotLeads: hotLeads.count,
      warmLeads: warmLeads.count,
      convertedLeads: convertedLeads.count,
      knowledgeItems: knowledgeItems.count,
      products: products.count,
      avgIntentScore: avgIntent.score || 0,
      todayFollowUps: todayFollowUps.count,
      overdueFollowUps: overdueFollowUps.count,
      whatsappMessages: whatsappMessages.count
    }
  });
});

app.get("/api/business-profile", (req, res) => {
  const profile = db.prepare("SELECT * FROM business_profile LIMIT 1").get();
  res.json({ success: true, profile });
});

app.put("/api/business-profile", (req, res) => {
  const { business_name, niche, phone, address, timings } = req.body;
  const existing = db.prepare("SELECT * FROM business_profile LIMIT 1").get();

  if (!existing) {
    db.prepare(`
      INSERT INTO business_profile 
      (business_name, niche, phone, address, timings)
      VALUES (?, ?, ?, ?, ?)
    `).run(business_name, niche, phone, address, timings);
  } else {
    db.prepare(`
      UPDATE business_profile 
      SET business_name = ?, niche = ?, phone = ?, address = ?, timings = ?
      WHERE id = ?
    `).run(business_name, niche, phone, address, timings, existing.id);
  }

  res.json({ success: true, message: "Business profile updated" });
});

app.get("/api/knowledge", (req, res) => {
  const items = db.prepare("SELECT * FROM knowledge_base ORDER BY id DESC").all();
  res.json({ success: true, items });
});

app.post("/api/knowledge", (req, res) => {
  const { title, content, category } = req.body;

  if (!title || !content) {
    return res.status(400).json({
      success: false,
      message: "Title and content are required"
    });
  }

  const result = db.prepare(`
    INSERT INTO knowledge_base (title, content, category)
    VALUES (?, ?, ?)
  `).run(title, content, category || "General");

  res.json({ success: true, message: "Knowledge added", id: result.lastInsertRowid });
});

app.delete("/api/knowledge/:id", (req, res) => {
  db.prepare("DELETE FROM knowledge_base WHERE id = ?").run(req.params.id);
  res.json({ success: true, message: "Knowledge deleted" });
});

app.get("/api/products", (req, res) => {
  const products = db.prepare("SELECT * FROM products ORDER BY id DESC").all();
  res.json({ success: true, products });
});

app.post("/api/products", (req, res) => {
  const { name, category, price, stock, pta_status, warranty, notes } = req.body;

  if (!name) {
    return res.status(400).json({
      success: false,
      message: "Product name is required"
    });
  }

  const result = db.prepare(`
    INSERT INTO products 
    (name, category, price, stock, pta_status, warranty, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    category || "General",
    price || "Ask staff",
    stock || "Available",
    pta_status || "Not applicable",
    warranty || "Ask staff",
    notes || ""
  );

  res.json({ success: true, message: "Product added", id: result.lastInsertRowid });
});

app.put("/api/products/:id", (req, res) => {
  const { name, category, price, stock, pta_status, warranty, notes } = req.body;

  db.prepare(`
    UPDATE products
    SET name = ?, category = ?, price = ?, stock = ?, pta_status = ?, warranty = ?, notes = ?
    WHERE id = ?
  `).run(name, category, price, stock, pta_status, warranty, notes, req.params.id);

  res.json({ success: true, message: "Product updated" });
});

app.delete("/api/products/:id", (req, res) => {
  db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
  res.json({ success: true, message: "Product deleted" });
});

app.get("/api/customers", (req, res) => {
  const customers = db
    .prepare(`
      SELECT *
      FROM customers
      ORDER BY last_seen_at DESC, id DESC
      LIMIT 300
    `)
    .all();

  res.json({
    success: true,
    customers
  });
});

app.get("/api/customers/:phone/timeline", (req, res) => {
  const phone = normalizePhone(req.params.phone);

  const customer = db
    .prepare("SELECT * FROM customers WHERE customer_phone = ?")
    .get(phone);

  const conversations = db
    .prepare(`
      SELECT *
      FROM conversations
      WHERE customer_phone = ?
      ORDER BY id ASC
    `)
    .all(phone);

  const leads = db
    .prepare(`
      SELECT *
      FROM leads
      WHERE customer_phone = ?
      ORDER BY id DESC
    `)
    .all(phone);

  res.json({
    success: true,
    customer,
    conversations,
    leads
  });
});

app.get("/api/leads", (req, res) => {
  const leads = db.prepare("SELECT * FROM leads ORDER BY updated_at DESC, id DESC").all();
  res.json({ success: true, leads });
});

app.put("/api/leads/:id", (req, res) => {
  const {
    customer_name,
    customer_phone,
    interest,
    budget,
    urgency,
    status,
    intent_score,
    summary,
    follow_up_at,
    notes
  } = req.body;

  db.prepare(`
    UPDATE leads
    SET customer_name = ?,
        customer_phone = ?,
        interest = ?,
        budget = ?,
        urgency = ?,
        status = ?,
        intent_score = ?,
        summary = ?,
        follow_up_at = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    customer_name || "Unknown Customer",
    normalizePhone(customer_phone || "Unknown"),
    interest || "General inquiry",
    budget || "Not confirmed",
    urgency || "low",
    status || "new",
    Number(intent_score || 0),
    summary || "",
    follow_up_at || "",
    notes || "",
    req.params.id
  );

  res.json({ success: true, message: "Lead updated" });
});

app.delete("/api/leads/:id", (req, res) => {
  db.prepare("DELETE FROM leads WHERE id = ?").run(req.params.id);
  res.json({ success: true, message: "Lead deleted" });
});

app.get("/api/follow-ups", (req, res) => {
  const now = new Date().toISOString().slice(0, 16);
  const today = new Date().toISOString().slice(0, 10);

  const todayFollowUps = db
    .prepare(`
      SELECT * FROM leads
      WHERE follow_up_at LIKE ?
      AND status NOT IN ('converted', 'lost')
      ORDER BY follow_up_at ASC
    `)
    .all(`${today}%`);

  const overdueFollowUps = db
    .prepare(`
      SELECT * FROM leads
      WHERE follow_up_at IS NOT NULL
      AND follow_up_at != ''
      AND follow_up_at < ?
      AND status NOT IN ('converted', 'lost')
      ORDER BY follow_up_at ASC
    `)
    .all(now);

  const upcomingFollowUps = db
    .prepare(`
      SELECT * FROM leads
      WHERE follow_up_at IS NOT NULL
      AND follow_up_at != ''
      AND follow_up_at > ?
      AND status NOT IN ('converted', 'lost')
      ORDER BY follow_up_at ASC
      LIMIT 20
    `)
    .all(now);

  res.json({
    success: true,
    todayFollowUps,
    overdueFollowUps,
    upcomingFollowUps
  });
});

app.get("/api/conversations", (req, res) => {
  const conversations = db
    .prepare("SELECT * FROM conversations ORDER BY id DESC LIMIT 100")
    .all();

  res.json({ success: true, conversations });
});

app.post("/api/chat", async (req, res) => {
  try {
    const {
      message,
      customer_name,
      customer_phone,
      source
    } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        message: "Message is required"
      });
    }

    const cleanSource = source || "owner_simulator";
    const cleanPhone = normalizePhone(customer_phone || "Not provided");
    const cleanName = customer_name || "Website Customer";

    const recentConversations = db
      .prepare(`
        SELECT user_message, ai_reply, lead_status, intent_score, created_at
        FROM conversations
        WHERE customer_phone = ?
        ORDER BY id DESC
        LIMIT 6
      `)
      .all(cleanPhone)
      .reverse();

    const conversationContext = recentConversations
      .map(
        (item) =>
          `Customer: ${item.user_message}\nAgent: ${item.ai_reply}\nLead Status: ${item.lead_status}, Intent: ${item.intent_score}%`
      )
      .join("\n\n");

    const agentResult = await askAgent(
      message,
      cleanName,
      cleanPhone,
      {
        source: cleanSource,
        conversationContext
      }
    );

    const lead = agentResult.lead;

    saveConversationAndLead({
      message,
      reply: agentResult.reply,
      lead,
      customerName: cleanName,
      customerPhone: cleanPhone,
      source: cleanSource
    });

    res.json({
      success: true,
      reply: agentResult.reply,
      lead,
      source: cleanSource
    });
  } catch (error) {
    console.error("Chat error:", error.message);

    res.status(500).json({
      success: false,
      message: "AI agent error",
      error: error.message
    });
  }
});

app.get("/webhook/whatsapp", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }

  return res.status(403).send("Webhook verification failed");
});

app.post("/webhook/whatsapp", async (req, res) => {
  try {
    const payload = req.body;

    const entry = payload?.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const messageObject = value?.messages?.[0];
    const contactObject = value?.contacts?.[0];

    const incomingMessage = messageObject?.text?.body || "";
    const customerPhone = normalizePhone(messageObject?.from || "Unknown");
    const customerName = contactObject?.profile?.name || "WhatsApp Customer";

    if (!incomingMessage) {
      return res.status(200).json({
        success: true,
        message: "No text message found in webhook payload"
      });
    }

    const recentConversations = db
      .prepare(`
        SELECT user_message, ai_reply, lead_status, intent_score
        FROM conversations
        WHERE customer_phone = ?
        ORDER BY id DESC
        LIMIT 6
      `)
      .all(customerPhone)
      .reverse();

    const conversationContext = recentConversations
      .map(
        (item) =>
          `Customer: ${item.user_message}\nAgent: ${item.ai_reply}\nLead Status: ${item.lead_status}, Intent: ${item.intent_score}%`
      )
      .join("\n\n");

    const agentResult = await askAgent(incomingMessage, customerName, customerPhone, {
      source: "whatsapp",
      conversationContext
    });

    const lead = agentResult.lead;

    saveConversationAndLead({
      message: incomingMessage,
      reply: agentResult.reply,
      lead,
      customerName,
      customerPhone,
      source: "whatsapp"
    });

    db.prepare(`
      INSERT INTO whatsapp_logs
      (customer_phone, customer_name, incoming_message, ai_reply, lead_status, intent_score, status, raw_payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      customerPhone,
      customerName,
      incomingMessage,
      agentResult.reply,
      lead.status || "new",
      lead.intent_score || 0,
      "received_webhook_demo_reply_not_sent",
      JSON.stringify(payload)
    );

    return res.status(200).json({
      success: true,
      message: "WhatsApp webhook processed",
      reply: agentResult.reply,
      lead
    });
  } catch (error) {
    console.error("WhatsApp webhook error:", error.message);

    return res.status(500).json({
      success: false,
      message: "WhatsApp webhook error",
      error: error.message
    });
  }
});

app.post("/api/whatsapp/simulate", async (req, res) => {
  try {
    const {
      customer_phone,
      customer_name,
      message
    } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        message: "Message is required"
      });
    }

    const phone = normalizePhone(customer_phone || "03000000000");
    const name = customer_name || "WhatsApp Demo Customer";

    const recentConversations = db
      .prepare(`
        SELECT user_message, ai_reply, lead_status, intent_score
        FROM conversations
        WHERE customer_phone = ?
        ORDER BY id DESC
        LIMIT 6
      `)
      .all(phone)
      .reverse();

    const conversationContext = recentConversations
      .map(
        (item) =>
          `Customer: ${item.user_message}\nAgent: ${item.ai_reply}\nLead Status: ${item.lead_status}, Intent: ${item.intent_score}%`
      )
      .join("\n\n");

    const agentResult = await askAgent(message, name, phone, {
      source: "whatsapp_simulator",
      conversationContext
    });

    const lead = agentResult.lead;

    saveConversationAndLead({
      message,
      reply: agentResult.reply,
      lead,
      customerName: name,
      customerPhone: phone,
      source: "whatsapp_simulator"
    });

    db.prepare(`
      INSERT INTO whatsapp_logs
      (customer_phone, customer_name, incoming_message, ai_reply, lead_status, intent_score, status, raw_payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      phone,
      name,
      message,
      agentResult.reply,
      lead.status || "new",
      lead.intent_score || 0,
      "simulated",
      JSON.stringify(req.body)
    );

    res.json({
      success: true,
      reply: agentResult.reply,
      lead
    });
  } catch (error) {
    console.error("WhatsApp simulation error:", error.message);

    res.status(500).json({
      success: false,
      message: "WhatsApp simulation error",
      error: error.message
    });
  }
});

app.get("/api/whatsapp/logs", (req, res) => {
  const logs = db
    .prepare("SELECT * FROM whatsapp_logs ORDER BY id DESC LIMIT 200")
    .all();

  res.json({
    success: true,
    logs
  });
});

app.delete("/api/whatsapp/logs/:id", (req, res) => {
  db.prepare("DELETE FROM whatsapp_logs WHERE id = ?").run(req.params.id);

  res.json({
    success: true,
    message: "WhatsApp log deleted"
  });
});

app.get("/api/reports/leads/html", (req, res) => {
  const leads = db
    .prepare("SELECT * FROM leads ORDER BY intent_score DESC, id DESC")
    .all();

  const total = leads.length;
  const hot = leads.filter((lead) => lead.status === "hot").length;
  const converted = leads.filter((lead) => lead.status === "converted").length;
  const avg =
    total === 0
      ? 0
      : Math.round(leads.reduce((sum, lead) => sum + Number(lead.intent_score || 0), 0) / total);

  const rows = leads
    .map(
      (lead) => `
      <tr>
        <td>${escapeHtml(lead.customer_name)}</td>
        <td>${escapeHtml(lead.customer_phone)}</td>
        <td>${escapeHtml(lead.interest)}</td>
        <td>${escapeHtml(lead.budget)}</td>
        <td>${escapeHtml(lead.urgency)}</td>
        <td><span class="badge ${lead.status === "hot" ? "hot" : lead.status === "warm" ? "warm" : ""}">${escapeHtml(lead.status)}</span></td>
        <td><strong>${escapeHtml(lead.intent_score || 0)}%</strong></td>
        <td>${escapeHtml(lead.source || "simulator")}</td>
        <td>${escapeHtml(lead.follow_up_at || "Not set")}</td>
        <td>${escapeHtml(lead.summary)}</td>
      </tr>
    `
    )
    .join("");

  const body = `
    <div class="summary-cards">
      <div class="summary-card"><span>Total Leads</span><strong>${total}</strong></div>
      <div class="summary-card"><span>Hot Leads</span><strong>${hot}</strong></div>
      <div class="summary-card"><span>Converted</span><strong>${converted}</strong></div>
      <div class="summary-card"><span>Avg Intent</span><strong>${avg}%</strong></div>
    </div>

    <h2 class="section-title">Lead Intelligence Report</h2>

    <table>
      <thead>
        <tr>
          <th>Customer</th>
          <th>Phone</th>
          <th>Interest</th>
          <th>Budget</th>
          <th>Urgency</th>
          <th>Status</th>
          <th>Intent</th>
          <th>Source</th>
          <th>Follow-Up</th>
          <th>Summary</th>
        </tr>
      </thead>
      <tbody>
        ${rows || `<tr><td colspan="10">No leads available yet.</td></tr>`}
      </tbody>
    </table>
  `;

  res.send(
    buildReportHtml({
      title: "Lead Intelligence Report",
      subtitle: "Complete lead report generated from NexaAgent AI conversations.",
      body
    })
  );
});

app.get("/api/reports/follow-ups/html", (req, res) => {
  const leads = db
    .prepare(`
      SELECT * FROM leads 
      WHERE follow_up_at IS NOT NULL 
      AND follow_up_at != ''
      AND status NOT IN ('converted', 'lost')
      ORDER BY follow_up_at ASC
    `)
    .all();

  const rows = leads
    .map(
      (lead) => `
      <tr>
        <td>${escapeHtml(lead.follow_up_at)}</td>
        <td>${escapeHtml(lead.customer_name)}</td>
        <td>${escapeHtml(lead.customer_phone)}</td>
        <td>${escapeHtml(lead.interest)}</td>
        <td>${escapeHtml(lead.status)}</td>
        <td>${escapeHtml(lead.intent_score || 0)}%</td>
        <td>${escapeHtml(lead.source || "simulator")}</td>
        <td>${escapeHtml(lead.notes || lead.summary)}</td>
      </tr>
    `
    )
    .join("");

  const body = `
    <h2 class="section-title">Follow-Up Reminder Report</h2>
    <p>Contact these customers according to the follow-up schedule.</p>

    <table>
      <thead>
        <tr>
          <th>Follow-Up Time</th>
          <th>Customer</th>
          <th>Phone</th>
          <th>Interest</th>
          <th>Status</th>
          <th>Intent</th>
          <th>Source</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>
        ${rows || `<tr><td colspan="8">No follow-ups scheduled yet.</td></tr>`}
      </tbody>
    </table>
  `;

  res.send(
    buildReportHtml({
      title: "Follow-Up Reminder Report",
      subtitle: "Scheduled follow-ups for active leads.",
      body
    })
  );
});

app.get("/api/reports/hot-leads/html", (req, res) => {
  const leads = db
    .prepare("SELECT * FROM leads WHERE status = 'hot' ORDER BY intent_score DESC, id DESC")
    .all();

  const rows = leads
    .map(
      (lead) => `
      <tr>
        <td>${escapeHtml(lead.customer_name)}</td>
        <td>${escapeHtml(lead.customer_phone)}</td>
        <td>${escapeHtml(lead.interest)}</td>
        <td>${escapeHtml(lead.budget)}</td>
        <td>${escapeHtml(lead.urgency)}</td>
        <td><strong>${escapeHtml(lead.intent_score || 0)}%</strong></td>
        <td>${escapeHtml(lead.source || "simulator")}</td>
        <td>${escapeHtml(lead.follow_up_at || "Not set")}</td>
        <td>${escapeHtml(lead.summary)}</td>
      </tr>
    `
    )
    .join("");

  const body = `
    <h2 class="section-title">Hot Leads Follow-Up List</h2>
    <p>This report shows only the highest buying-intent customers that should be contacted first.</p>

    <table>
      <thead>
        <tr>
          <th>Customer</th>
          <th>Phone</th>
          <th>Interest</th>
          <th>Budget</th>
          <th>Urgency</th>
          <th>Intent</th>
          <th>Source</th>
          <th>Follow-Up</th>
          <th>Summary</th>
        </tr>
      </thead>
      <tbody>
        ${rows || `<tr><td colspan="9">No hot leads available yet.</td></tr>`}
      </tbody>
    </table>
  `;

  res.send(
    buildReportHtml({
      title: "Hot Leads Report",
      subtitle: "Priority follow-up report for customers with high buying intent.",
      body
    })
  );
});

app.get("/api/reports/products/html", (req, res) => {
  const products = db.prepare("SELECT * FROM products ORDER BY category, name").all();

  const rows = products
    .map(
      (product) => `
      <tr>
        <td>${escapeHtml(product.name)}</td>
        <td>${escapeHtml(product.category)}</td>
        <td><strong>${escapeHtml(product.price)}</strong></td>
        <td>${escapeHtml(product.stock)}</td>
        <td>${escapeHtml(product.pta_status)}</td>
        <td>${escapeHtml(product.warranty)}</td>
        <td>${escapeHtml(product.notes)}</td>
      </tr>
    `
    )
    .join("");

  const body = `
    <h2 class="section-title">Product / Service Price List</h2>
    <p>This list is used by NexaAgent AI to answer customer price and availability questions.</p>

    <table>
      <thead>
        <tr>
          <th>Product / Service</th>
          <th>Category</th>
          <th>Price</th>
          <th>Stock</th>
          <th>PTA Status</th>
          <th>Warranty</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>
        ${rows || `<tr><td colspan="7">No products available yet.</td></tr>`}
      </tbody>
    </table>
  `;

  res.send(
    buildReportHtml({
      title: "Product Price List",
      subtitle: "Printable business price list generated from NexaAgent AI product database.",
      body
    })
  );
});

app.get("/api/reports/quotation/html", (req, res) => {
  const { product_id, customer_name, customer_phone, quantity } = req.query;

  const product = db.prepare("SELECT * FROM products WHERE id = ?").get(product_id);

  if (!product) {
    return res.status(404).send(
      buildReportHtml({
        title: "Quotation Error",
        subtitle: "Product not found.",
        body: `<p>Please provide a valid product_id. Example: /api/reports/quotation/html?product_id=1&customer_name=Ali</p>`
      })
    );
  }

  const body = `
    <h2 class="section-title">Customer Quotation</h2>

    <div class="quotation-box">
      <div class="quotation-row"><span>Customer Name</span><strong>${escapeHtml(customer_name || "Customer")}</strong></div>
      <div class="quotation-row"><span>Customer Phone</span><strong>${escapeHtml(customer_phone || "Not provided")}</strong></div>
      <div class="quotation-row"><span>Product / Service</span><strong>${escapeHtml(product.name)}</strong></div>
      <div class="quotation-row"><span>Category</span><strong>${escapeHtml(product.category)}</strong></div>
      <div class="quotation-row"><span>Price</span><strong>${escapeHtml(product.price)}</strong></div>
      <div class="quotation-row"><span>Quantity</span><strong>${escapeHtml(quantity || "1")}</strong></div>
      <div class="quotation-row"><span>Stock Status</span><strong>${escapeHtml(product.stock)}</strong></div>
      <div class="quotation-row"><span>PTA Status</span><strong>${escapeHtml(product.pta_status)}</strong></div>
      <div class="quotation-row"><span>Warranty</span><strong>${escapeHtml(product.warranty)}</strong></div>
      <div class="quotation-row"><span>Notes</span><strong>${escapeHtml(product.notes || "No extra notes")}</strong></div>
    </div>

    <p><strong>Terms:</strong> Price and availability can change based on market rate, stock condition, PTA status, and final confirmation by staff.</p>
  `;

  res.send(
    buildReportHtml({
      title: "Customer Quotation",
      subtitle: "Professional quotation generated by NexaAgent AI.",
      body
    })
  );
});

app.get('/api/health', async (req, res) => {
  try {
    res.json({
      status: 'ok',
      app: 'NexaAgent AI',
      backend: 'online',
      database: 'connected',
      modules: {
        aiChat: 'enabled',
        knowledgeBase: 'enabled',
        leadCapture: 'enabled',
        customerChat: 'enabled',
        dashboard: 'enabled'
      },
      platform: 'Render',
      time: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      app: 'NexaAgent AI',
      backend: 'online',
      database: 'error',
      error: error.message,
      time: new Date().toISOString()
    });
  }
});

app.listen(PORT, () => {
  console.log(`NexaAgent AI backend running on http://localhost:${PORT}`);
});