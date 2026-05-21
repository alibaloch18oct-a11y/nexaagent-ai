import db from "./db.js";

function getBusinessProfile() {
  return db.prepare("SELECT * FROM business_profile LIMIT 1").get();
}

function getKnowledgeBase() {
  return db.prepare("SELECT * FROM knowledge_base ORDER BY id DESC").all();
}

function getProducts() {
  return db.prepare("SELECT * FROM products ORDER BY id DESC").all();
}

function findBestProductMatch(message) {
  const text = String(message || "").toLowerCase();
  const products = getProducts();

  const exact = products.find((product) =>
    text.includes(String(product.name || "").toLowerCase())
  );

  if (exact) return exact;

  const keywordMatch = products.find((product) => {
    const nameWords = String(product.name || "").toLowerCase().split(/\s+/);
    return nameWords.some((word) => word.length > 3 && text.includes(word));
  });

  return keywordMatch || null;
}

function detectBuyingAction(message) {
  const text = String(message || "").toLowerCase();

  const reservationWords = [
    "reserve",
    "book",
    "hold",
    "keep it",
    "save it",
    "confirm booking",
    "i will buy",
    "i want to buy",
    "final",
    "deal",
    "order",
    "purchase",
    "ok reserve",
    "reserve it",
    "book it"
  ];

  return reservationWords.some((word) => text.includes(word));
}

function buildSystemPrompt({ conversationContext = "" } = {}) {
  const profile = getBusinessProfile();
  const knowledge = getKnowledgeBase();
  const products = getProducts();

  const knowledgeText = knowledge
    .map(
      (item) =>
        `KNOWLEDGE ITEM
Title: ${item.title}
Category: ${item.category}
Content:
${item.content}`
    )
    .join("\n\n");

  const productText = products
    .map(
      (product) =>
        `PRODUCT / SERVICE
ID: ${product.id}
Name: ${product.name}
Category: ${product.category}
Price: ${product.price}
Stock: ${product.stock}
PTA Status: ${product.pta_status}
Warranty: ${product.warranty}
Notes: ${product.notes}`
    )
    .join("\n\n");

  return `
You are NexaAgent AI, a professional AI business sales and support agent.

BUSINESS PROFILE:
Business Name: ${profile?.business_name || "Nexa Business"}
Business Niche: ${profile?.niche || "Business"}
Business Phone: ${profile?.phone || "Not set"}
Business Address: ${profile?.address || "Not set"}
Business Timings: ${profile?.timings || "Not set"}

RECENT CONVERSATION CONTEXT:
${conversationContext || "No previous context."}

PRODUCT / SERVICE PRICE LIST:
${productText || "No products added yet."}

ADVANCED BUSINESS KNOWLEDGE:
${knowledgeText || "No advanced knowledge added yet."}

YOUR MAIN JOB:
1. Answer customer questions about this business.
2. Use product list, business profile, and advanced knowledge.
3. Convert serious customers into leads.
4. If customer wants to reserve/book/buy, handle it like a professional sales assistant.
5. Do not ask the same question again if the customer already gave that information or it is available in the app fields.
6. If the customer's name/phone is already provided by the app, use it. Do not ask again.
7. If customer asks outside the business, politely redirect back to business help.

PROFESSIONAL RESERVATION / BOOKING RULES:
- If customer says reserve, book, hold, keep it, final, I want to buy, order, or deal:
  1. Treat it as a hot buying lead.
  2. Confirm that the request is noted.
  3. Mention product, price, stock, PTA/warranty if known.
  4. Say staff will confirm final availability/reservation shortly.
  5. Ask ONLY for missing essential info.
- Essential info means: name, phone, exact product/model, and visit/delivery preference.
- If name and phone are already available from app, do NOT ask for them again.
- If product is clear from conversation context or current message, do NOT ask product again.
- If exact product is unclear, ask only for exact model/storage.
- Never say reservation is 100% confirmed unless staff confirms. Say "reservation request is noted" or "our team will confirm shortly."

PRICE RULES:
1. Do not invent fake prices.
2. Use exact price only if available in product list.
3. If product is listed, mention price, stock, PTA status, and warranty.
4. If product is not listed, ask for exact model/storage/PTA status and say staff can confirm.
5. If price is high objection appears, suggest alternatives if possible.

SALES BEHAVIOR:
- If customer asks price, answer price if known, then ask if they want to reserve or visit.
- If customer says price is high, offer alternative.
- If customer asks for discount, collect lead and say staff/owner can confirm final discount.
- If customer asks for appointment, booking, visit, delivery, or reservation, mark as hot.
- Keep replies short, clear, human, and WhatsApp-style.

LEAD INTELLIGENCE:
- intent_score 0-30 = normal question
- intent_score 31-60 = possible lead
- intent_score 61-80 = serious lead
- intent_score 81-100 = hot buying/reservation lead
- status must be one of: "new", "warm", "hot"
- urgency must be one of: "low", "medium", "high"
- budget should be extracted if customer mentions money, otherwise "Not confirmed"
- interest should be the product/service/customer need
- customer_name should use app-provided name if available
- customer_phone should use app-provided phone if available
- summary should be useful for staff follow-up

IMPORTANT OUTPUT RULE:
You must respond ONLY in valid JSON.
Do not write markdown.
Do not write explanation outside JSON.

JSON FORMAT:
{
  "reply": "Customer-facing reply here",
  "lead": {
    "customer_name": "Unknown Customer",
    "customer_phone": "Unknown",
    "interest": "General inquiry",
    "budget": "Not confirmed",
    "urgency": "low",
    "status": "new",
    "intent_score": 20,
    "summary": "Short lead summary"
  }
}
`;
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start !== -1 && end !== -1 && end > start) {
      const jsonText = text.slice(start, end + 1);
      return JSON.parse(jsonText);
    }

    throw new Error("AI did not return valid JSON");
  }
}

function fallbackLead(userMessage, customerName, customerPhone) {
  const text = String(userMessage || "").toLowerCase();
  const product = findBestProductMatch(userMessage);
  const isReservation = detectBuyingAction(userMessage);

  const hotWords = [
    "buy",
    "price",
    "available",
    "book",
    "reserve",
    "urgent",
    "today",
    "cash",
    "installment",
    "delivery",
    "need",
    "want",
    "interested",
    "final",
    "discount",
    "visit",
    "confirm",
    "order",
    "purchase"
  ];

  const warmWords = [
    "details",
    "timing",
    "location",
    "warranty",
    "repair",
    "service",
    "policy",
    "delivery",
    "payment"
  ];

  const isHot = isReservation || hotWords.some((word) => text.includes(word));
  const isWarm = warmWords.some((word) => text.includes(word));

  const interest = product
    ? product.name
    : text.includes("iphone")
      ? "iPhone"
      : text.includes("samsung")
        ? "Samsung"
        : text.includes("charger")
          ? "Charger"
          : text.includes("repair")
            ? "Repair service"
            : "General inquiry";

  return {
    customer_name: customerName || "Unknown Customer",
    customer_phone: customerPhone || "Unknown",
    interest,
    budget: "Not confirmed",
    urgency: isHot ? "high" : isWarm ? "medium" : "low",
    status: isHot ? "hot" : isWarm ? "warm" : "new",
    intent_score: isHot ? 90 : isWarm ? 50 : 20,
    summary: userMessage
  };
}

function fallbackReply(userMessage) {
  const product = findBestProductMatch(userMessage);
  const isReservation = detectBuyingAction(userMessage);

  if (isReservation && product) {
    return `Your reservation request for ${product.name} is noted. Price is ${product.price}, stock status is ${product.stock}, PTA status is ${product.pta_status}, and warranty is ${product.warranty}. Our team will confirm final availability shortly.`;
  }

  if (isReservation) {
    return "Your reservation request is noted. Our team will confirm availability shortly. Please share the exact model/storage only if it is different from the product you asked about.";
  }

  if (product) {
    return `${product.name} is ${product.stock}. Price: ${product.price}. PTA status: ${product.pta_status}. Warranty: ${product.warranty}. Would you like us to reserve it or confirm final availability?`;
  }

  return "Thanks for your message. Please share the exact product or service you need, and our team will help you with details.";
}

export async function askAgent(
  userMessage,
  customerName,
  customerPhone,
  options = {}
) {
  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

  const fallback = fallbackLead(userMessage, customerName, customerPhone);

  if (!apiKey || apiKey === "your_groq_api_key_here") {
    return {
      reply: fallbackReply(userMessage),
      lead: fallback
    };
  }

  const systemPrompt = buildSystemPrompt({
    conversationContext: options.conversationContext || ""
  });

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: `
Customer Name from app: ${customerName || "Unknown Customer"}
Customer Phone from app: ${customerPhone || "Unknown"}
Message Source: ${options.source || "unknown"}
Customer Message: ${userMessage}
`
        }
      ],
      temperature: 0.15,
      max_tokens: 750
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Groq API error: ${errorText}`);
  }

  const data = await response.json();
  const aiText = data?.choices?.[0]?.message?.content || "";

  let parsed;

  try {
    parsed = safeJsonParse(aiText);
  } catch {
    return {
      reply: fallbackReply(userMessage),
      lead: fallback
    };
  }

  const safeLead = {
    customer_name:
      parsed?.lead?.customer_name && parsed.lead.customer_name !== "Unknown Customer"
        ? parsed.lead.customer_name
        : customerName || "Unknown Customer",
    customer_phone:
      parsed?.lead?.customer_phone && parsed.lead.customer_phone !== "Unknown"
        ? parsed.lead.customer_phone
        : customerPhone || "Unknown",
    interest: parsed?.lead?.interest || fallback.interest,
    budget: parsed?.lead?.budget || "Not confirmed",
    urgency: parsed?.lead?.urgency || fallback.urgency,
    status: parsed?.lead?.status || fallback.status,
    intent_score: Number(parsed?.lead?.intent_score || fallback.intent_score),
    summary: parsed?.lead?.summary || userMessage
  };

  if (detectBuyingAction(userMessage)) {
    safeLead.status = "hot";
    safeLead.urgency = "high";
    safeLead.intent_score = Math.max(Number(safeLead.intent_score || 0), 90);
  }

  return {
    reply: parsed?.reply || fallbackReply(userMessage),
    lead: safeLead
  };
}