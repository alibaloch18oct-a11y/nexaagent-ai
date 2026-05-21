import { useEffect, useMemo, useState } from "react";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5050";

const knowledgeTemplates = {
  FAQ: {
    title: "FAQ - Installment",
    category: "FAQ",
    content:
      "Question: Do you offer installment?\nAnswer: Yes, installment is available on selected products. Customer must share product model, budget, and preferred installment duration. Final installment details are confirmed by staff."
  },
  Policy: {
    title: "Warranty Policy",
    category: "Policy",
    content:
      "Policy: Warranty depends on product type and condition. Used phones usually include checking warranty if mentioned in product details. Accessories may have limited or no warranty. Final warranty must be confirmed before purchase."
  },
  SalesScript: {
    title: "Sales Script - Price Inquiry",
    category: "Sales Script",
    content:
      "When customer asks price: Give exact price if available. Mention stock, PTA status, and warranty. Then ask: Would you like to reserve it or visit our shop today?"
  },
  ObjectionHandling: {
    title: "Objection - Price is High",
    category: "Objection Handling",
    content:
      "If customer says price is high: Reply politely that price depends on condition, PTA status, warranty, and market rate. Offer to suggest a lower-budget alternative if available."
  },
  HandoffRule: {
    title: "Human Handoff Rule",
    category: "Human Handoff",
    content:
      "If customer asks final discount, urgent delivery, repair estimate, bulk order, or complaint resolution, collect name, phone, product/service details, and mark as hot lead for staff follow-up."
  }
};

function App() {
  const isPublicChatRoute = window.location.pathname.startsWith("/chat");

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [activePage, setActivePage] = useState("dashboard");

  const [stats, setStats] = useState({
    totalConversations: 0,
    totalLeads: 0,
    hotLeads: 0,
    warmLeads: 0,
    convertedLeads: 0,
    knowledgeItems: 0,
    products: 0,
    avgIntentScore: 0,
    todayFollowUps: 0,
    overdueFollowUps: 0,
    whatsappMessages: 0
  });

  const [knowledge, setKnowledge] = useState([]);
  const [products, setProducts] = useState([]);
  const [leads, setLeads] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [whatsappLogs, setWhatsappLogs] = useState([]);

  const [followUps, setFollowUps] = useState({
    todayFollowUps: [],
    overdueFollowUps: [],
    upcomingFollowUps: []
  });

  const [profile, setProfile] = useState({
    business_name: "",
    niche: "",
    phone: "",
    address: "",
    timings: ""
  });

  const [loginForm, setLoginForm] = useState({
    username: "admin",
    password: "admin123"
  });

  const [chatForm, setChatForm] = useState({
    customer_name: "Demo Customer",
    customer_phone: "03000000000",
    message: ""
  });

  const [publicChatForm, setPublicChatForm] = useState({
    customer_name: "",
    customer_phone: "",
    message: ""
  });

  const [publicMessages, setPublicMessages] = useState([
    {
      sender: "agent",
      text: "Hi! I am NexaAgent AI. How can I help you today?"
    }
  ]);

  const [whatsappForm, setWhatsappForm] = useState({
    customer_name: "WhatsApp Demo Customer",
    customer_phone: "923000000000",
    message: ""
  });

  const [chatMessages, setChatMessages] = useState([
    {
      sender: "agent",
      text: "NexaAgent AI is online. Send a customer message to test advanced lead intelligence."
    }
  ]);

  const [knowledgeForm, setKnowledgeForm] = useState({
    title: "",
    category: "FAQ",
    content: ""
  });

  const [advancedKnowledgeForm, setAdvancedKnowledgeForm] = useState({
    type: "FAQ",
    title: "",
    question: "",
    answer: "",
    details: "",
    tags: ""
  });

  const [productForm, setProductForm] = useState({
    name: "",
    category: "General",
    price: "",
    stock: "Available",
    pta_status: "Not applicable",
    warranty: "",
    notes: ""
  });

  const [editingLead, setEditingLead] = useState(null);
  const [loading, setLoading] = useState(false);
  const [systemStatus, setSystemStatus] = useState("Checking backend...");

  const hotLeadScore = useMemo(() => {
    if (!stats.totalLeads) return 0;
    return Math.round((stats.hotLeads / stats.totalLeads) * 100);
  }, [stats.totalLeads, stats.hotLeads]);

  async function checkBackend() {
    try {
      const res = await axios.get(`${API_BASE}/`);
      setSystemStatus(res.data?.success ? "Backend Online" : "Backend Error");
    } catch {
      setSystemStatus("Backend Offline");
    }
  }

  async function loadDashboard() {
    try {
      const res = await axios.get(`${API_BASE}/api/dashboard`);
      if (res.data?.success) setStats(res.data.stats);
    } catch (error) {
      console.error("Dashboard error:", error.message);
    }
  }

  async function loadKnowledge() {
    try {
      const res = await axios.get(`${API_BASE}/api/knowledge`);
      if (res.data?.success) setKnowledge(res.data.items);
    } catch (error) {
      console.error("Knowledge error:", error.message);
    }
  }

  async function loadProducts() {
    try {
      const res = await axios.get(`${API_BASE}/api/products`);
      if (res.data?.success) setProducts(res.data.products);
    } catch (error) {
      console.error("Products error:", error.message);
    }
  }

  async function loadLeads() {
    try {
      const res = await axios.get(`${API_BASE}/api/leads`);
      if (res.data?.success) setLeads(res.data.leads);
    } catch (error) {
      console.error("Leads error:", error.message);
    }
  }

  async function loadFollowUps() {
    try {
      const res = await axios.get(`${API_BASE}/api/follow-ups`);
      if (res.data?.success) {
        setFollowUps({
          todayFollowUps: res.data.todayFollowUps || [],
          overdueFollowUps: res.data.overdueFollowUps || [],
          upcomingFollowUps: res.data.upcomingFollowUps || []
        });
      }
    } catch (error) {
      console.error("Follow-ups error:", error.message);
    }
  }

  async function loadConversations() {
    try {
      const res = await axios.get(`${API_BASE}/api/conversations`);
      if (res.data?.success) setConversations(res.data.conversations);
    } catch (error) {
      console.error("Conversations error:", error.message);
    }
  }

  async function loadWhatsappLogs() {
    try {
      const res = await axios.get(`${API_BASE}/api/whatsapp/logs`);
      if (res.data?.success) setWhatsappLogs(res.data.logs);
    } catch (error) {
      console.error("WhatsApp logs error:", error.message);
    }
  }

  async function loadProfile() {
    try {
      const res = await axios.get(`${API_BASE}/api/business-profile`);
      if (res.data?.success && res.data.profile) setProfile(res.data.profile);
    } catch (error) {
      console.error("Profile error:", error.message);
    }
  }

  async function refreshAll() {
    await checkBackend();
    await loadDashboard();
    await loadKnowledge();
    await loadProducts();
    await loadLeads();
    await loadFollowUps();
    await loadConversations();
    await loadWhatsappLogs();
    await loadProfile();
  }

  useEffect(() => {
    refreshAll();
  }, []);

  function handleLogin(event) {
    event.preventDefault();

    if (loginForm.username === "admin" && loginForm.password === "admin123") {
      setIsLoggedIn(true);
    } else {
      alert("Use username: admin and password: admin123");
    }
  }

  async function sendChatMessage(event) {
    event.preventDefault();

    if (!chatForm.message.trim()) {
      alert("Please type a customer message first.");
      return;
    }

    const userText = chatForm.message;

    setChatMessages((old) => [...old, { sender: "customer", text: userText }]);
    setChatForm((old) => ({ ...old, message: "" }));
    setLoading(true);

    try {
      const res = await axios.post(`${API_BASE}/api/chat`, {
  message: userText,
  customer_name: chatForm.customer_name,
  customer_phone: chatForm.customer_phone,
  source: "owner_test_chat"
});

      if (res.data?.success) {
        setChatMessages((old) => [
          ...old,
          {
            sender: "agent",
            text: res.data.reply,
            lead: res.data.lead
          }
        ]);

        await loadDashboard();
        await loadLeads();
        await loadFollowUps();
        await loadConversations();
      }
    } catch {
      setChatMessages((old) => [
        ...old,
        {
          sender: "agent",
          text: "Could not connect to AI backend. Make sure backend is running on http://localhost:5050"
        }
      ]);
    }

    setLoading(false);
  }

  async function sendPublicChatMessage(event) {
    event.preventDefault();

    if (!publicChatForm.message.trim()) {
      alert("Please type a message first.");
      return;
    }

    const userText = publicChatForm.message;

    setPublicMessages((old) => [...old, { sender: "customer", text: userText }]);
    setPublicChatForm((old) => ({ ...old, message: "" }));
    setLoading(true);

    try {
      const res = await axios.post(`${API_BASE}/api/chat`, {
  message: userText,
  customer_name: publicChatForm.customer_name || "Website Customer",
  customer_phone: publicChatForm.customer_phone || "Not provided",
  source: "public_customer_chat"
}); 

      if (res.data?.success) {
        setPublicMessages((old) => [
          ...old,
          {
            sender: "agent",
            text: res.data.reply,
            lead: res.data.lead
          }
        ]);

        await loadDashboard();
        await loadLeads();
        await loadFollowUps();
        await loadConversations();
      }
    } catch {
      setPublicMessages((old) => [
        ...old,
        {
          sender: "agent",
          text: "Sorry, the agent is temporarily offline. Please try again later."
        }
      ]);
    }

    setLoading(false);
  }

  async function sendWhatsappSimulation(event) {
    event.preventDefault();

    if (!whatsappForm.message.trim()) {
      alert("Please type a WhatsApp message first.");
      return;
    }

    setLoading(true);

    try {
      const res = await axios.post(`${API_BASE}/api/whatsapp/simulate`, {
        customer_name: whatsappForm.customer_name,
        customer_phone: whatsappForm.customer_phone,
        message: whatsappForm.message
      });

      if (res.data?.success) {
        setWhatsappForm((old) => ({ ...old, message: "" }));
        await loadWhatsappLogs();
        await loadDashboard();
        await loadLeads();
        await loadFollowUps();
        await loadConversations();
        alert("WhatsApp simulation processed successfully.");
      }
    } catch {
      alert("WhatsApp simulation failed. Check backend terminal.");
    }

    setLoading(false);
  }

  async function addKnowledge(event) {
    event.preventDefault();

    if (!knowledgeForm.title.trim() || !knowledgeForm.content.trim()) {
      alert("Title and content are required.");
      return;
    }

    await axios.post(`${API_BASE}/api/knowledge`, knowledgeForm);

    setKnowledgeForm({
      title: "",
      category: "FAQ",
      content: ""
    });

    await loadKnowledge();
    await loadDashboard();
  }

  async function addAdvancedKnowledge(event) {
    event.preventDefault();

    if (!advancedKnowledgeForm.title.trim() || !advancedKnowledgeForm.answer.trim()) {
      alert("Title and answer are required.");
      return;
    }

    const content = `
Type: ${advancedKnowledgeForm.type}
Question / Trigger: ${advancedKnowledgeForm.question || "Not specified"}
Answer / Rule:
${advancedKnowledgeForm.answer}

Extra Details:
${advancedKnowledgeForm.details || "None"}

Tags:
${advancedKnowledgeForm.tags || "None"}
`.trim();

    await axios.post(`${API_BASE}/api/knowledge`, {
      title: advancedKnowledgeForm.title,
      category: advancedKnowledgeForm.type,
      content
    });

    setAdvancedKnowledgeForm({
      type: "FAQ",
      title: "",
      question: "",
      answer: "",
      details: "",
      tags: ""
    });

    await loadKnowledge();
    await loadDashboard();
  }

  function useTemplate(templateKey) {
    const template = knowledgeTemplates[templateKey];

    setAdvancedKnowledgeForm({
      type: template.category,
      title: template.title,
      question: "",
      answer: template.content,
      details: "",
      tags: template.category
    });
  }

  async function deleteKnowledge(id) {
    if (!window.confirm("Delete this knowledge item?")) return;

    await axios.delete(`${API_BASE}/api/knowledge/${id}`);
    await loadKnowledge();
    await loadDashboard();
  }

  async function addProduct(event) {
    event.preventDefault();

    if (!productForm.name.trim()) {
      alert("Product name is required.");
      return;
    }

    await axios.post(`${API_BASE}/api/products`, productForm);

    setProductForm({
      name: "",
      category: "General",
      price: "",
      stock: "Available",
      pta_status: "Not applicable",
      warranty: "",
      notes: ""
    });

    await loadProducts();
    await loadDashboard();
  }

  async function deleteProduct(id) {
    if (!window.confirm("Delete this product?")) return;

    await axios.delete(`${API_BASE}/api/products/${id}`);
    await loadProducts();
    await loadDashboard();
  }

  async function deleteLead(id) {
    if (!window.confirm("Delete this lead?")) return;

    await axios.delete(`${API_BASE}/api/leads/${id}`);
    await loadLeads();
    await loadFollowUps();
    await loadDashboard();
  }

  async function saveLead(event) {
    event.preventDefault();

    if (!editingLead) return;

    await axios.put(`${API_BASE}/api/leads/${editingLead.id}`, editingLead);

    setEditingLead(null);
    await loadLeads();
    await loadFollowUps();
    await loadDashboard();
  }

  async function quickUpdateLead(lead, status) {
    const updatedLead = {
      ...lead,
      status,
      notes:
        status === "converted"
          ? `${lead.notes || ""} Converted successfully.`
          : status === "lost"
            ? `${lead.notes || ""} Marked as lost.`
            : status === "contacted"
              ? `${lead.notes || ""} Customer contacted.`
              : lead.notes || ""
    };

    await axios.put(`${API_BASE}/api/leads/${lead.id}`, updatedLead);

    await loadLeads();
    await loadFollowUps();
    await loadDashboard();
  }

  async function updateProfile(event) {
    event.preventDefault();

    await axios.put(`${API_BASE}/api/business-profile`, profile);
    await loadProfile();
    alert("Business profile updated.");
  }

  function openReport(path) {
    window.open(`${API_BASE}${path}`, "_blank");
  }

  if (isPublicChatRoute) {
    return (
      <PublicChatOnly
        profile={profile}
        publicChatForm={publicChatForm}
        setPublicChatForm={setPublicChatForm}
        publicMessages={publicMessages}
        sendPublicChatMessage={sendPublicChatMessage}
        loading={loading}
        systemStatus={systemStatus}
      />
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="login-screen">
        <div className="login-grid-glow"></div>

        <div className="login-card">
          <div className="brand-orb large-orb">
            <span></span>
          </div>

          <p className="eyebrow">AI Business Automation Platform</p>
          <h1>NexaAgent AI</h1>
          <p className="login-subtitle">
            Professional AI Business Agent with advanced knowledge, public chat,
            lead scoring, follow-ups, reports, and WhatsApp-ready structure.
          </p>

          <form onSubmit={handleLogin} className="login-form">
            <label>Username</label>
            <input
              value={loginForm.username}
              onChange={(e) =>
                setLoginForm({ ...loginForm, username: e.target.value })
              }
            />

            <label>Password</label>
            <input
              type="password"
              value={loginForm.password}
              onChange={(e) =>
                setLoginForm({ ...loginForm, password: e.target.value })
              }
            />

            <button type="submit">Enter Command Center</button>
          </form>

          <div className="login-hint">
            Demo Login: <b>admin</b> / <b>admin123</b>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-orb">
            <span></span>
          </div>
          <div>
            <h2>NexaAgent</h2>
            <p>AI Command Center</p>
          </div>
        </div>

        <nav className="nav-menu">
          <NavButton page="dashboard" activePage={activePage} setActivePage={setActivePage} label="Dashboard" />
          <NavButton page="customer-chat" activePage={activePage} setActivePage={setActivePage} label="Customer Chat" />
          <NavButton page="chat" activePage={activePage} setActivePage={setActivePage} label="AI Chat Simulator" />
          <NavButton page="whatsapp" activePage={activePage} setActivePage={setActivePage} label="WhatsApp Ready" />
          <NavButton page="advanced-knowledge" activePage={activePage} setActivePage={setActivePage} label="Advanced Knowledge" />
          <NavButton page="products" activePage={activePage} setActivePage={setActivePage} label="Products / Prices" />
          <NavButton page="knowledge" activePage={activePage} setActivePage={setActivePage} label="Knowledge Records" />
          <NavButton page="leads" activePage={activePage} setActivePage={setActivePage} label="Lead Intelligence" />
          <NavButton page="followups" activePage={activePage} setActivePage={setActivePage} label="Follow-Ups" />
          <NavButton page="reports" activePage={activePage} setActivePage={setActivePage} label="Reports" />
          <NavButton page="conversations" activePage={activePage} setActivePage={setActivePage} label="Conversations" />
          <NavButton page="settings" activePage={activePage} setActivePage={setActivePage} label="Settings" />
        </nav>

        <div className="sidebar-status">
          <div className="pulse-dot"></div>
          <div>
            <p>System Status</p>
            <strong>{systemStatus}</strong>
          </div>
        </div>

        <button className="logout-btn" onClick={() => setIsLoggedIn(false)}>
          Logout
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">Local MVP Version 1.7</p>
            <h1>{getPageTitle(activePage)}</h1>
          </div>

          <div className="topbar-actions">
            <button onClick={refreshAll}>Refresh</button>
            <button onClick={() => window.open("/chat", "_blank")}>Open Public Chat</button>
            <div className="agent-online">
              <span></span>
              Agent Online
            </div>
          </div>
        </header>

        {activePage === "dashboard" && (
          <Dashboard
            stats={stats}
            hotLeadScore={hotLeadScore}
            profile={profile}
            products={products}
            followUps={followUps}
            knowledge={knowledge}
          />
        )}

        {activePage === "customer-chat" && (
          <PublicCustomerChat
            profile={profile}
            publicChatForm={publicChatForm}
            setPublicChatForm={setPublicChatForm}
            publicMessages={publicMessages}
            sendPublicChatMessage={sendPublicChatMessage}
            loading={loading}
          />
        )}

        {activePage === "chat" && (
          <ChatSimulator
            chatForm={chatForm}
            setChatForm={setChatForm}
            chatMessages={chatMessages}
            sendChatMessage={sendChatMessage}
            loading={loading}
          />
        )}

        {activePage === "whatsapp" && (
          <WhatsAppSimulator
            whatsappForm={whatsappForm}
            setWhatsappForm={setWhatsappForm}
            whatsappLogs={whatsappLogs}
            sendWhatsappSimulation={sendWhatsappSimulation}
            loading={loading}
          />
        )}

        {activePage === "advanced-knowledge" && (
          <AdvancedKnowledgeCenter
            advancedKnowledgeForm={advancedKnowledgeForm}
            setAdvancedKnowledgeForm={setAdvancedKnowledgeForm}
            addAdvancedKnowledge={addAdvancedKnowledge}
            useTemplate={useTemplate}
            knowledge={knowledge}
            deleteKnowledge={deleteKnowledge}
          />
        )}

        {activePage === "products" && (
          <Products
            products={products}
            productForm={productForm}
            setProductForm={setProductForm}
            addProduct={addProduct}
            deleteProduct={deleteProduct}
          />
        )}

        {activePage === "knowledge" && (
          <KnowledgeBase
            knowledge={knowledge}
            knowledgeForm={knowledgeForm}
            setKnowledgeForm={setKnowledgeForm}
            addKnowledge={addKnowledge}
            deleteKnowledge={deleteKnowledge}
          />
        )}

        {activePage === "leads" && (
          <Leads
            leads={leads}
            deleteLead={deleteLead}
            setEditingLead={setEditingLead}
            quickUpdateLead={quickUpdateLead}
          />
        )}

        {activePage === "followups" && (
          <FollowUps
            followUps={followUps}
            setEditingLead={setEditingLead}
            quickUpdateLead={quickUpdateLead}
          />
        )}

        {activePage === "reports" && (
          <Reports openReport={openReport} products={products} />
        )}

        {activePage === "conversations" && (
          <Conversations conversations={conversations} />
        )}

        {activePage === "settings" && (
          <Settings
            profile={profile}
            setProfile={setProfile}
            updateProfile={updateProfile}
          />
        )}

        {editingLead && (
          <LeadEditor
            editingLead={editingLead}
            setEditingLead={setEditingLead}
            saveLead={saveLead}
          />
        )}
      </main>
    </div>
  );
}

function NavButton({ page, activePage, setActivePage, label }) {
  return (
    <button
      className={activePage === page ? "active" : ""}
      onClick={() => setActivePage(page)}
    >
      {label}
    </button>
  );
}

function getPageTitle(page) {
  const titles = {
    dashboard: "Business Intelligence Dashboard",
    "customer-chat": "Customer Chat With NexaAgent",
    chat: "AI Chat Simulator",
    whatsapp: "WhatsApp Webhook Simulator",
    "advanced-knowledge": "Advanced Knowledge Center",
    products: "Products & Price Intelligence",
    knowledge: "Knowledge Records",
    leads: "Advanced Lead Intelligence",
    followups: "Follow-Up Reminders",
    reports: "Reports & PDF Center",
    conversations: "Customer Conversations",
    settings: "Business Settings"
  };

  return titles[page] || "NexaAgent AI";
}

function PublicChatOnly({
  profile,
  publicChatForm,
  setPublicChatForm,
  publicMessages,
  sendPublicChatMessage,
  loading,
  systemStatus
}) {
  return (
    <div className="login-screen">
      <div className="login-grid-glow"></div>

      <div className="public-chat-page">
        <div className="public-chat-header">
          <div className="sidebar-brand">
            <div className="brand-orb">
              <span></span>
            </div>
            <div>
              <h2>{profile.business_name || "NexaAgent AI"}</h2>
              <p>{profile.niche || "AI Business Assistant"}</p>
            </div>
          </div>

          <div className="agent-online">
            <span></span>
            {systemStatus === "Backend Online" ? "Agent Online" : "Connecting"}
          </div>
        </div>

        <div className="public-chat-layout">
          <div className="panel chat-panel">
            <div className="panel-header">
              <div>
                <h3>Chat With Our AI Assistant</h3>
                <p>Ask about products, prices, services, timing, location, warranty, or booking.</p>
              </div>
              <span className="status-badge hot">Live Chat</span>
            </div>

            <div className="chat-window">
              {publicMessages.map((msg, index) => (
                <div
                  className={msg.sender === "customer" ? "chat-bubble customer" : "chat-bubble agent"}
                  key={`${msg.sender}-${index}`}
                >
                  <p>{msg.text}</p>
                </div>
              ))}

              {loading && (
                <div className="chat-bubble agent">
                  <p>NexaAgent is replying...</p>
                </div>
              )}
            </div>

            <form onSubmit={sendPublicChatMessage} className="chat-form">
              <input
                value={publicChatForm.customer_name}
                onChange={(e) =>
                  setPublicChatForm({ ...publicChatForm, customer_name: e.target.value })
                }
                placeholder="Your Name"
              />

              <input
                value={publicChatForm.customer_phone}
                onChange={(e) =>
                  setPublicChatForm({ ...publicChatForm, customer_phone: e.target.value })
                }
                placeholder="Your Phone / WhatsApp"
              />

              <textarea
                value={publicChatForm.message}
                onChange={(e) =>
                  setPublicChatForm({ ...publicChatForm, message: e.target.value })
                }
                placeholder="Type your message..."
              />

              <button type="submit" disabled={loading}>
                {loading ? "Sending..." : "Send Message"}
              </button>
            </form>
          </div>

          <div className="panel">
            <p className="eyebrow">Powered by NexaAgent AI</p>
            <h3>{profile.business_name || "Business Assistant"}</h3>
            <p>
              This AI assistant can answer business questions, collect your requirements,
              and forward serious inquiries to the team.
            </p>

            <div className="hero-tags">
              <span>Fast Replies</span>
              <span>Lead Support</span>
              <span>Product Help</span>
              <span>24/7 Assistant</span>
            </div>

            <div className="webhook-info">
              <p><b>Business Phone:</b> {profile.phone || "Not set"}</p>
              <p><b>Address:</b> {profile.address || "Not set"}</p>
              <p><b>Timings:</b> {profile.timings || "Not set"}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Dashboard({ stats, hotLeadScore, profile, products, followUps, knowledge }) {
  return (
    <div className="page-grid">
      <section className="stats-grid">
        <StatCard label="Conversations" value={stats.totalConversations} note="Customer messages handled" />
        <StatCard label="Total Leads" value={stats.totalLeads} note="Saved opportunities" />
        <StatCard label="Knowledge" value={knowledge.length} note="Agent brain records" />
        <StatCard label="Follow-Ups Today" value={stats.todayFollowUps || 0} note="Customers to contact" />
      </section>

      <section className="dashboard-layout">
        <div className="panel hero-panel">
          <div>
            <p className="eyebrow">Business Agent</p>
            <h2>{profile.business_name || "Nexa Mobile Store"}</h2>
            <p>
              NexaAgent AI can now answer with advanced knowledge, business rules,
              sales scripts, objection handling, product prices, lead capture, and public customer chat.
            </p>

            <div className="hero-tags">
              <span>Public Chat</span>
              <span>Advanced Knowledge</span>
              <span>WhatsApp Ready</span>
              <span>Lead Scoring</span>
            </div>
          </div>

          <div className="agent-core">
            <div className="core-ring ring-one"></div>
            <div className="core-ring ring-two"></div>
            <div className="core-dot"></div>
          </div>
        </div>

        <div className="panel score-panel">
          <p className="eyebrow">Hot Lead Ratio</p>
          <h2>{hotLeadScore}%</h2>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${hotLeadScore}%` }}></div>
          </div>
          <p>Overdue follow-ups: <b>{stats.overdueFollowUps || 0}</b></p>
        </div>
      </section>

      <section className="two-column">
        <div className="panel">
          <div className="panel-header">
            <h3>Today’s Follow-Ups</h3>
            <span>{followUps.todayFollowUps.length} active</span>
          </div>

          {followUps.todayFollowUps.length === 0 ? (
            <EmptyState text="No follow-ups scheduled for today." />
          ) : (
            <div className="mini-list">
              {followUps.todayFollowUps.slice(0, 5).map((lead) => (
                <div className="mini-item" key={lead.id}>
                  <div>
                    <strong>{lead.customer_name}</strong>
                    <p>{lead.interest} | {formatDateTime(lead.follow_up_at)}</p>
                  </div>
                  <span className={lead.status === "hot" ? "status-badge hot" : "status-badge"}>
                    {lead.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3>Latest Products</h3>
            <span>{products.slice(0, 5).length} shown</span>
          </div>

          {products.length === 0 ? (
            <EmptyState text="No products yet." />
          ) : (
            <div className="mini-list">
              {products.slice(0, 5).map((product) => (
                <div className="mini-item" key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <p>{product.price} | {product.stock}</p>
                  </div>
                  <span className="status-badge hot">{product.category}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, note }) {
  return (
    <div className="stat-card">
      <p>{label}</p>
      <h2>{value}</h2>
      <span>{note}</span>
    </div>
  );
}

function PublicCustomerChat({
  profile,
  publicChatForm,
  setPublicChatForm,
  publicMessages,
  sendPublicChatMessage,
  loading
}) {
  return (
    <div className="chat-layout">
      <div className="panel chat-panel">
        <div className="panel-header">
          <div>
            <h3>{profile.business_name || "Business"} AI Assistant</h3>
            <p>This is the customer-facing chat preview. Public URL is now available at /chat.</p>
          </div>
          <span className="status-badge hot">Public Chat</span>
        </div>

        <div className="chat-window">
          {publicMessages.map((msg, index) => (
            <div
              className={msg.sender === "customer" ? "chat-bubble customer" : "chat-bubble agent"}
              key={`${msg.sender}-${index}`}
            >
              <p>{msg.text}</p>
              {msg.lead && (
                <div className="message-meta">
                  Lead: {msg.lead.status} | Intent: {msg.lead.intent_score}%
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="chat-bubble agent">
              <p>NexaAgent is replying...</p>
            </div>
          )}
        </div>

        <form onSubmit={sendPublicChatMessage} className="chat-form">
          <input
            value={publicChatForm.customer_name}
            onChange={(e) =>
              setPublicChatForm({ ...publicChatForm, customer_name: e.target.value })
            }
            placeholder="Your Name"
          />

          <input
            value={publicChatForm.customer_phone}
            onChange={(e) =>
              setPublicChatForm({ ...publicChatForm, customer_phone: e.target.value })
            }
            placeholder="Your Phone / WhatsApp"
          />

          <textarea
            value={publicChatForm.message}
            onChange={(e) =>
              setPublicChatForm({ ...publicChatForm, message: e.target.value })
            }
            placeholder="Ask about products, prices, services, timing, location, warranty..."
          />

          <button type="submit" disabled={loading}>
            {loading ? "Sending..." : "Chat With NexaAgent"}
          </button>
        </form>
      </div>

      <div className="panel">
        <h3>Public Customer Link</h3>
        <p>Customers can now open this link without owner login:</p>
        <code>http://localhost:5177/chat</code>
        <p>Later, when hosted online, this becomes:</p>
        <code>https://yourdomain.com/chat</code>
      </div>
    </div>
  );
}

function ChatSimulator({ chatForm, setChatForm, chatMessages, sendChatMessage, loading }) {
  return (
    <div className="chat-layout">
      <div className="panel chat-panel">
        <div className="panel-header">
          <div>
            <h3>Owner Test Chat</h3>
            <p>Use this to test how your AI replies before giving it to customers.</p>
          </div>
          <span className="status-badge hot">AI Active</span>
        </div>

        <div className="chat-window">
          {chatMessages.map((msg, index) => (
            <div className={msg.sender === "customer" ? "chat-bubble customer" : "chat-bubble agent"} key={index}>
              <p>{msg.text}</p>
              {msg.lead && (
                <div className="message-meta">
                  Lead: {msg.lead.status} | Interest: {msg.lead.interest} | Intent: {msg.lead.intent_score}%
                </div>
              )}
            </div>
          ))}
          {loading && <div className="chat-bubble agent"><p>NexaAgent is thinking...</p></div>}
        </div>

        <form onSubmit={sendChatMessage} className="chat-form">
          <input value={chatForm.customer_name} onChange={(e) => setChatForm({ ...chatForm, customer_name: e.target.value })} placeholder="Customer Name" />
          <input value={chatForm.customer_phone} onChange={(e) => setChatForm({ ...chatForm, customer_phone: e.target.value })} placeholder="Customer Phone" />
          <textarea value={chatForm.message} onChange={(e) => setChatForm({ ...chatForm, message: e.target.value })} placeholder="Example: Do you have iPhone 13 Pro 128GB?" />
          <button type="submit" disabled={loading}>{loading ? "Analyzing..." : "Send to Agent"}</button>
        </form>
      </div>

      <div className="panel script-panel">
        <h3>Demo Prompts</h3>
        <div className="demo-prompts">
          <button onClick={() => setChatForm({ ...chatForm, message: "My name is Ali. I want iPhone 13 Pro 128GB today. My budget is 180000. Is it available?" })}>Hot lead with budget</button>
          <button onClick={() => setChatForm({ ...chatForm, message: "Do you offer installment and warranty?" })}>Policy question</button>
          <button onClick={() => setChatForm({ ...chatForm, message: "Your price is high. Any lower option?" })}>Objection handling</button>
          <button onClick={() => setChatForm({ ...chatForm, message: "I want final discount from owner." })}>Human handoff</button>
        </div>
      </div>
    </div>
  );
}

function WhatsAppSimulator({ whatsappForm, setWhatsappForm, whatsappLogs, sendWhatsappSimulation, loading }) {
  return (
    <div className="chat-layout">
      <div className="panel chat-panel">
        <div className="panel-header">
          <div>
            <h3>WhatsApp Webhook Simulator</h3>
            <p>Test WhatsApp-style messages before connecting real Meta WhatsApp API.</p>
          </div>
          <span className="status-badge hot">Webhook Ready</span>
        </div>

        <form onSubmit={sendWhatsappSimulation} className="data-form">
          <label>WhatsApp Customer Name</label>
          <input value={whatsappForm.customer_name} onChange={(e) => setWhatsappForm({ ...whatsappForm, customer_name: e.target.value })} />

          <label>WhatsApp Phone Number</label>
          <input value={whatsappForm.customer_phone} onChange={(e) => setWhatsappForm({ ...whatsappForm, customer_phone: e.target.value })} />

          <label>Incoming WhatsApp Message</label>
          <textarea value={whatsappForm.message} onChange={(e) => setWhatsappForm({ ...whatsappForm, message: e.target.value })} placeholder="Example: Hello, I want iPhone 13 Pro today. What is price?" />

          <button type="submit" disabled={loading}>{loading ? "Processing..." : "Simulate WhatsApp Message"}</button>
        </form>

        <div className="webhook-info">
          <h3>Webhook Routes</h3>
          <p>Verification URL:<br /><code>GET http://localhost:5050/webhook/whatsapp</code></p>
          <p>Incoming URL:<br /><code>POST http://localhost:5050/webhook/whatsapp</code></p>
          <p>Verify Token:<br /><code>nexaagent_verify_12345</code></p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3>WhatsApp Logs</h3>
            <p>All simulated and webhook messages appear here.</p>
          </div>
          <span>{whatsappLogs.length} records</span>
        </div>

        {whatsappLogs.length === 0 ? (
          <EmptyState text="No WhatsApp logs yet." />
        ) : (
          <div className="conversation-list">
            {whatsappLogs.map((log) => (
              <div className="conversation-card" key={log.id}>
                <div className="conversation-head">
                  <div>
                    <h4>{log.customer_name}</h4>
                    <p>{log.customer_phone}</p>
                  </div>
                  <span className={log.lead_status === "hot" ? "status-badge hot" : "status-badge"}>
                    {log.lead_status} · {log.intent_score || 0}%
                  </span>
                </div>
                <div className="conversation-body">
                  <p><b>Incoming:</b> {log.incoming_message}</p>
                  <p><b>Reply:</b> {log.ai_reply}</p>
                  <p><b>Status:</b> {log.status}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AdvancedKnowledgeCenter({
  advancedKnowledgeForm,
  setAdvancedKnowledgeForm,
  addAdvancedKnowledge,
  useTemplate,
  knowledge,
  deleteKnowledge
}) {
  return (
    <div className="knowledge-layout">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h3>Add Advanced Knowledge</h3>
            <p>Train the agent with FAQs, policies, sales rules, objections, and handoff rules.</p>
          </div>
        </div>

        <div className="demo-prompts">
          <button onClick={() => useTemplate("FAQ")}>Use FAQ Template</button>
          <button onClick={() => useTemplate("Policy")}>Use Policy Template</button>
          <button onClick={() => useTemplate("SalesScript")}>Use Sales Script</button>
          <button onClick={() => useTemplate("ObjectionHandling")}>Use Objection Handling</button>
          <button onClick={() => useTemplate("HandoffRule")}>Use Handoff Rule</button>
        </div>

        <form onSubmit={addAdvancedKnowledge} className="data-form">
          <label>Knowledge Type</label>
          <select
            value={advancedKnowledgeForm.type}
            onChange={(e) =>
              setAdvancedKnowledgeForm({ ...advancedKnowledgeForm, type: e.target.value })
            }
          >
            <option value="FAQ">FAQ</option>
            <option value="Policy">Policy</option>
            <option value="Sales Script">Sales Script</option>
            <option value="Objection Handling">Objection Handling</option>
            <option value="Human Handoff">Human Handoff</option>
            <option value="Business Detail">Business Detail</option>
            <option value="Service Detail">Service Detail</option>
            <option value="Custom Rule">Custom Rule</option>
          </select>

          <label>Title</label>
          <input
            value={advancedKnowledgeForm.title}
            onChange={(e) =>
              setAdvancedKnowledgeForm({ ...advancedKnowledgeForm, title: e.target.value })
            }
            placeholder="Example: Installment Policy"
          />

          <label>Question / Trigger</label>
          <input
            value={advancedKnowledgeForm.question}
            onChange={(e) =>
              setAdvancedKnowledgeForm({ ...advancedKnowledgeForm, question: e.target.value })
            }
            placeholder="Example: Do you offer installment?"
          />

          <label>Answer / Rule</label>
          <textarea
            value={advancedKnowledgeForm.answer}
            onChange={(e) =>
              setAdvancedKnowledgeForm({ ...advancedKnowledgeForm, answer: e.target.value })
            }
            placeholder="Write the exact answer or rule the AI should follow..."
          />

          <label>Extra Details</label>
          <textarea
            value={advancedKnowledgeForm.details}
            onChange={(e) =>
              setAdvancedKnowledgeForm({ ...advancedKnowledgeForm, details: e.target.value })
            }
            placeholder="Add conditions, exceptions, examples, or staff instructions..."
          />

          <label>Tags</label>
          <input
            value={advancedKnowledgeForm.tags}
            onChange={(e) =>
              setAdvancedKnowledgeForm({ ...advancedKnowledgeForm, tags: e.target.value })
            }
            placeholder="installment, warranty, sales, discount"
          />

          <button type="submit">Save Advanced Knowledge</button>
        </form>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h3>Agent Brain Records</h3>
          <span>{knowledge.length} records</span>
        </div>

        {knowledge.length === 0 ? (
          <EmptyState text="No knowledge added yet." />
        ) : (
          <div className="knowledge-list">
            {knowledge.map((item) => (
              <div className="knowledge-item" key={item.id}>
                <div>
                  <span className="category-pill">{item.category}</span>
                  <h4>{item.title}</h4>
                  <p>{item.content}</p>
                </div>
                <button className="danger-btn" onClick={() => deleteKnowledge(item.id)}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Products({ products, productForm, setProductForm, addProduct, deleteProduct }) {
  return (
    <div className="knowledge-layout">
      <div className="panel">
        <h3>Add Product / Service</h3>
        <form onSubmit={addProduct} className="data-form">
          <label>Name</label>
          <input value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} />
          <label>Category</label>
          <input value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} />
          <label>Price</label>
          <input value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} />
          <label>Stock</label>
          <input value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} />
          <label>PTA Status</label>
          <input value={productForm.pta_status} onChange={(e) => setProductForm({ ...productForm, pta_status: e.target.value })} />
          <label>Warranty</label>
          <input value={productForm.warranty} onChange={(e) => setProductForm({ ...productForm, warranty: e.target.value })} />
          <label>Notes</label>
          <textarea value={productForm.notes} onChange={(e) => setProductForm({ ...productForm, notes: e.target.value })} />
          <button type="submit">Add Product</button>
        </form>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h3>Product Price List</h3>
          <span>{products.length} records</span>
        </div>

        {products.length === 0 ? (
          <EmptyState text="No products added yet." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>PTA</th>
                  <th>Warranty</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>{product.name}</td>
                    <td>{product.category}</td>
                    <td>{product.price}</td>
                    <td>{product.stock}</td>
                    <td>{product.pta_status}</td>
                    <td>{product.warranty}</td>
                    <td><button className="danger-btn" onClick={() => deleteProduct(product.id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function KnowledgeBase({ knowledge, knowledgeForm, setKnowledgeForm, addKnowledge, deleteKnowledge }) {
  return (
    <div className="knowledge-layout">
      <div className="panel">
        <h3>Simple Knowledge Record</h3>
        <form onSubmit={addKnowledge} className="data-form">
          <label>Title</label>
          <input value={knowledgeForm.title} onChange={(e) => setKnowledgeForm({ ...knowledgeForm, title: e.target.value })} />
          <label>Category</label>
          <input value={knowledgeForm.category} onChange={(e) => setKnowledgeForm({ ...knowledgeForm, category: e.target.value })} />
          <label>Content</label>
          <textarea value={knowledgeForm.content} onChange={(e) => setKnowledgeForm({ ...knowledgeForm, content: e.target.value })} />
          <button type="submit">Add Knowledge</button>
        </form>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h3>Current Knowledge</h3>
          <span>{knowledge.length} records</span>
        </div>

        <div className="knowledge-list">
          {knowledge.map((item) => (
            <div className="knowledge-item" key={item.id}>
              <div>
                <span className="category-pill">{item.category}</span>
                <h4>{item.title}</h4>
                <p>{item.content}</p>
              </div>
              <button className="danger-btn" onClick={() => deleteKnowledge(item.id)}>Delete</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Leads({ leads, deleteLead, setEditingLead, quickUpdateLead }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Lead Intelligence</h3>
          <p>Manage lead status, notes, and follow-up schedule.</p>
        </div>
        <span>{leads.length} total</span>
      </div>

      {leads.length === 0 ? (
        <EmptyState text="No leads yet." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Interest</th>
                <th>Budget</th>
                <th>Status</th>
                <th>Intent</th>
                <th>Source</th>
                <th>Follow-Up</th>
                <th>Notes</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id}>
                  <td>{lead.customer_name}</td>
                  <td>{lead.customer_phone}</td>
                  <td>{lead.interest}</td>
                  <td>{lead.budget}</td>
                  <td><span className={lead.status === "hot" ? "status-badge hot" : "status-badge"}>{lead.status}</span></td>
                  <td><strong>{lead.intent_score || 0}%</strong></td>
                  <td>{lead.source || "simulator"}</td>
                  <td>{lead.follow_up_at ? formatDateTime(lead.follow_up_at) : "Not set"}</td>
                  <td>{lead.notes || lead.summary}</td>
                  <td>
                    <div className="action-stack">
                      <button onClick={() => setEditingLead(lead)}>Edit</button>
                      <button onClick={() => quickUpdateLead(lead, "converted")}>Convert</button>
                      <button className="danger-btn" onClick={() => deleteLead(lead.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FollowUps({ followUps, setEditingLead, quickUpdateLead }) {
  return (
    <div className="page-grid">
      <FollowUpPanel title="Overdue Follow-Ups" items={followUps.overdueFollowUps} setEditingLead={setEditingLead} quickUpdateLead={quickUpdateLead} />
      <FollowUpPanel title="Today’s Follow-Ups" items={followUps.todayFollowUps} setEditingLead={setEditingLead} quickUpdateLead={quickUpdateLead} />
      <FollowUpPanel title="Upcoming Follow-Ups" items={followUps.upcomingFollowUps} setEditingLead={setEditingLead} quickUpdateLead={quickUpdateLead} />
    </div>
  );
}

function FollowUpPanel({ title, items, setEditingLead, quickUpdateLead }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <h3>{title}</h3>
        <span>{items.length} leads</span>
      </div>
      {items.length === 0 ? (
        <EmptyState text="No follow-ups here." />
      ) : (
        <div className="followup-grid">
          {items.map((lead) => (
            <div className="followup-card" key={lead.id}>
              <div className="conversation-head">
                <div>
                  <h4>{lead.customer_name}</h4>
                  <p>{lead.customer_phone}</p>
                </div>
                <span className={lead.status === "hot" ? "status-badge hot" : "status-badge"}>{lead.status}</span>
              </div>
              <p><b>Interest:</b> {lead.interest}</p>
              <p><b>Budget:</b> {lead.budget}</p>
              <p><b>Source:</b> {lead.source || "simulator"}</p>
              <p><b>Follow-Up:</b> {formatDateTime(lead.follow_up_at)}</p>
              <p><b>Notes:</b> {lead.notes || lead.summary}</p>
              <div className="quick-actions">
                <button onClick={() => setEditingLead(lead)}>Edit</button>
                <button onClick={() => quickUpdateLead(lead, "contacted")}>Contacted</button>
                <button onClick={() => quickUpdateLead(lead, "converted")}>Converted</button>
                <button className="danger-btn" onClick={() => quickUpdateLead(lead, "lost")}>Lost</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Reports({ openReport, products }) {
  const firstProductId = products?.[0]?.id || 1;

  return (
    <div className="reports-grid">
      <ReportCard title="Lead Intelligence Report" text="Complete report of leads, scores, sources, and summaries." button="Open Lead Report" onClick={() => openReport("/api/reports/leads/html")} />
      <ReportCard title="Hot Leads Report" text="Priority customer list for highest buying-intent leads." button="Open Hot Leads" onClick={() => openReport("/api/reports/hot-leads/html")} />
      <ReportCard title="Follow-Up Report" text="Printable schedule of all follow-up reminders." button="Open Follow-Ups" onClick={() => openReport("/api/reports/follow-ups/html")} />
      <ReportCard title="Product Price List" text="Printable product/service price list." button="Open Price List" onClick={() => openReport("/api/reports/products/html")} />
      <ReportCard title="Customer Quotation" text="Generate a quotation from product data." button="Open Demo Quotation" onClick={() => openReport(`/api/reports/quotation/html?product_id=${firstProductId}&customer_name=Demo Customer&customer_phone=03000000000&quantity=1`)} />
    </div>
  );
}

function ReportCard({ title, text, button, onClick }) {
  return (
    <div className="panel report-card">
      <h3>{title}</h3>
      <p>{text}</p>
      <button onClick={onClick}>{button}</button>
    </div>
  );
}

function LeadEditor({ editingLead, setEditingLead, saveLead }) {
  return (
    <div className="modal-backdrop">
      <div className="lead-modal">
        <div className="panel-header">
          <div>
            <h3>Edit Lead</h3>
            <p>Update status, notes, and follow-up date.</p>
          </div>
          <button className="danger-btn" onClick={() => setEditingLead(null)}>Close</button>
        </div>

        <form onSubmit={saveLead} className="data-form">
          <label>Customer Name</label>
          <input value={editingLead.customer_name || ""} onChange={(e) => setEditingLead({ ...editingLead, customer_name: e.target.value })} />
          <label>Phone</label>
          <input value={editingLead.customer_phone || ""} onChange={(e) => setEditingLead({ ...editingLead, customer_phone: e.target.value })} />
          <label>Interest</label>
          <input value={editingLead.interest || ""} onChange={(e) => setEditingLead({ ...editingLead, interest: e.target.value })} />
          <label>Budget</label>
          <input value={editingLead.budget || ""} onChange={(e) => setEditingLead({ ...editingLead, budget: e.target.value })} />
          <label>Status</label>
          <select value={editingLead.status || "new"} onChange={(e) => setEditingLead({ ...editingLead, status: e.target.value })}>
            <option value="new">new</option>
            <option value="warm">warm</option>
            <option value="hot">hot</option>
            <option value="contacted">contacted</option>
            <option value="converted">converted</option>
            <option value="lost">lost</option>
          </select>
          <label>Urgency</label>
          <select value={editingLead.urgency || "low"} onChange={(e) => setEditingLead({ ...editingLead, urgency: e.target.value })}>
            <option value="low">low</option>
            <option value="medium">medium</option>
            <option value="high">high</option>
          </select>
          <label>Intent Score</label>
          <input type="number" min="0" max="100" value={editingLead.intent_score || 0} onChange={(e) => setEditingLead({ ...editingLead, intent_score: e.target.value })} />
          <label>Follow-Up Date/Time</label>
          <input type="datetime-local" value={editingLead.follow_up_at || ""} onChange={(e) => setEditingLead({ ...editingLead, follow_up_at: e.target.value })} />
          <label>Summary</label>
          <textarea value={editingLead.summary || ""} onChange={(e) => setEditingLead({ ...editingLead, summary: e.target.value })} />
          <label>Internal Notes</label>
          <textarea value={editingLead.notes || ""} onChange={(e) => setEditingLead({ ...editingLead, notes: e.target.value })} />
          <button type="submit">Save Lead</button>
        </form>
      </div>
    </div>
  );
}

function Conversations({ conversations }) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Conversation History</h3>
          <p>Every customer message, AI reply, source, and intent score is saved locally.</p>
        </div>
        <span>{conversations.length} records</span>
      </div>

      {conversations.length === 0 ? (
        <EmptyState text="No conversations yet." />
      ) : (
        <div className="conversation-list">
          {conversations.map((item) => (
            <div className="conversation-card" key={item.id}>
              <div className="conversation-head">
                <div>
                  <h4>{item.customer_name}</h4>
                  <p>{item.customer_phone}</p>
                </div>
                <span className={item.lead_status === "hot" ? "status-badge hot" : "status-badge"}>
                  {item.lead_status} · {item.intent_score || 0}%
                </span>
              </div>
              <div className="conversation-body">
                <p><b>Source:</b> {item.source || "simulator"}</p>
                <p><b>Customer:</b> {item.user_message}</p>
                <p><b>NexaAgent:</b> {item.ai_reply}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Settings({ profile, setProfile, updateProfile }) {
  return (
    <div className="settings-layout">
      <div className="panel">
        <h3>Business Profile</h3>
        <form onSubmit={updateProfile} className="data-form">
          <label>Business Name</label>
          <input value={profile.business_name || ""} onChange={(e) => setProfile({ ...profile, business_name: e.target.value })} />
          <label>Niche</label>
          <input value={profile.niche || ""} onChange={(e) => setProfile({ ...profile, niche: e.target.value })} />
          <label>Phone</label>
          <input value={profile.phone || ""} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
          <label>Address</label>
          <input value={profile.address || ""} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
          <label>Timings</label>
          <input value={profile.timings || ""} onChange={(e) => setProfile({ ...profile, timings: e.target.value })} />
          <button type="submit">Save Business Profile</button>
        </form>
      </div>

      <div className="panel">
        <h3>Access Links</h3>
        <div className="roadmap-list">
          <div><span>01</span><p>Owner dashboard: <code>http://localhost:5177</code></p></div>
          <div><span>02</span><p>Public customer chat: <code>http://localhost:5177/chat</code></p></div>
          <div><span>03</span><p>Later online dashboard: <code>https://yourdomain.com</code></p></div>
          <div><span>04</span><p>Later online customer chat: <code>https://yourdomain.com/chat</code></p></div>
        </div>
      </div>
    </div>
  );
}

function formatDateTime(value) {
  if (!value) return "Not set";
  return String(value).replace("T", " ");
}

function EmptyState({ text }) {
  return (
    <div className="empty-state">
      <div>
        <div className="empty-orb"></div>
        <p>{text}</p>
      </div>
    </div>
  );
}

export default App;