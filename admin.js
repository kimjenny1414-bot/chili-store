"use strict";

(function () {
  const cfg = window.CHILI_CONFIG || {};
  const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;
  const $ = id => document.getElementById(id);
  const COMMISSION_RATE = 0.10;
  let currentProducts = [], currentOrders = [], currentConversations = [];
  let selectedConversationId = null;
  let currentUser = null;

  function requireDatabase() {
    if (!db) throw new Error("Supabase is not configured. Check config.js and the Supabase script.");
  }
  function money(value) { return Number(value || 0).toFixed(2); }
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);
  }
  function message(id, text, error) {
    const el = $(id);
    if (el) { el.textContent = text || ""; el.style.color = error ? "#dc2626" : "#15803d"; }
  }
  function showLogin() {
    $("loginPanel")?.classList.remove("hidden");
    $("dashboard")?.classList.add("hidden");
  }
  function showDashboard() {
    $("loginPanel")?.classList.add("hidden");
    $("dashboard")?.classList.remove("hidden");
  }
  function goToPage(id) {
    const pages = [...document.querySelectorAll(".admin-page")];
    if (!pages.some(p => p.id === id)) return;
    pages.forEach(p => p.classList.toggle("active", p.id === id));
    document.querySelectorAll(".bottom-nav [data-go]").forEach(b =>
      b.classList.toggle("active", b.dataset.go === id)
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function bindNavigation() {
    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => goToPage(button.dataset.go));
    });
  }
  async function checkSession() {
    try {
      requireDatabase();
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      if (data.session) {
        currentUser = data.session.user;
        showDashboard();
        await loadDashboard();
        await loadSettings();
      } else showLogin();
    } catch (e) {
      console.error("Session check:", e);
      showLogin();
      message("loginError", e.message, true);
    }
  }
  async function login(event) {
    event.preventDefault();
    const email = $("email").value.trim(), password = $("password").value;
    const button = $("loginForm").querySelector('button[type="submit"]');
    if (!email || !password) return message("loginError", "Enter your email and password.", true);
    button.disabled = true; button.textContent = "Signing in…";
    try {
      requireDatabase();
      const { data, error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error("Login was not completed.");
      currentUser = data.user;
      showDashboard();
      message("loginError", "");
      await loadDashboard();
      await loadSettings();
    } catch (e) {
      console.error("Login failed:", e);
      showLogin();
      message("loginError", e.message, true);
    } finally {
      button.disabled = false; button.textContent = "Sign in";
    }
  }
  async function logout() {
    try {
      requireDatabase();
      const { error } = await db.auth.signOut();
      if (error) throw error;
      currentUser = null; showLogin(); $("loginForm")?.reset();
    } catch (e) { alert("Could not log out: " + e.message); }
  }

  async function loadDashboard() {
    requireDatabase();
    const results = await Promise.allSettled([loadProducts(), loadOrders(), loadConversations()]);
    results.forEach((r, i) => { if (r.status === "rejected") console.error("Dashboard load section " + i, r.reason); });
    updateStats();
    renderSalesChart();
    renderRecentOrders();
  }
  function updateStats() {
    const sales = currentOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const customers = new Set(currentOrders.map(o => o.phone || o.customer_name).filter(Boolean));
    if ($("orderCount")) $("orderCount").textContent = currentOrders.length;
    if ($("revenueCount")) $("revenueCount").textContent = money(sales) + " د.ل";
    if ($("customerCount")) $("customerCount").textContent = customers.size;
    if ($("commissionCount")) $("commissionCount").textContent = money(sales * COMMISSION_RATE) + " د.ل";
    if ($("productCount")) $("productCount").textContent = currentProducts.length;
    if ($("messageCount")) $("messageCount").textContent = currentConversations.length;
  }
  function renderSalesChart() {
    const box = $("salesChart"); if (!box) return;
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push({ key:d.toDateString(), label:d.toLocaleDateString(undefined,{weekday:"short"}), total:0 });
    }
    currentOrders.forEach(o => {
      const d = new Date(o.created_at), day = days.find(x => x.key === d.toDateString());
      if (day) day.total += Number(o.total || 0);
    });
    const max = Math.max(1, ...days.map(d => d.total));
    box.innerHTML = '<div class="chart-bars">' + days.map(d => {
      const h = Math.max(5, d.total / max * 105);
      return '<div style="flex:1;min-width:0;text-align:center"><div style="font-size:10px;margin-bottom:5px;color:#eaf2ff">' +
        money(d.total) + '</div><div style="height:' + h + 'px;background:#fff;border-radius:7px 7px 0 0;opacity:.95"></div><small style="display:block;margin-top:7px;color:#eaf2ff">' +
        esc(d.label) + '</small></div>';
    }).join("") + "</div>";
  }
  function renderRecentOrders() {
    const box = $("recentOrders"); if (!box) return;
    if (!currentOrders.length) { box.innerHTML = '<p class="empty-state">No orders yet.</p>'; return; }
    box.innerHTML = currentOrders.slice(0, 5).map(o =>
      '<div class="recent-order"><div><strong>Order #' + esc(o.id) + '</strong><small>' +
      esc(o.customer_name || "Customer") + ' · ' + esc(o.status || "pending") +
      '</small></div><b>' + money(o.total) + ' د.ل</b></div>'
    ).join("");
  }

  async function loadProducts() {
    const { data, error } = await db.from("products").select("*").order("created_at", { ascending:false });
    if (error) throw error;
    currentProducts = data || [];
    renderProducts(); renderPendingProducts(); updateStats();
  }
  function renderProducts() {
    const box = $("adminProducts"); if (!box) return;
    if (!currentProducts.length) { box.innerHTML = '<p class="empty-state">No products yet.</p>'; return; }
    box.innerHTML = currentProducts.map(p =>
      '<article class="admin-product-card"><div class="admin-product-photo">' +
      (p.image_url ? '<img src="' + esc(p.image_url) + '" alt="' + esc(p.name) + '">' : '<div class="admin-no-photo">📦</div>') +
      '</div><div class="admin-product-details"><h3>' + esc(p.name) + '</h3><p class="admin-product-price">' +
      money(p.price) + ' د.ل</p><p>Stock: ' + Number(p.stock || 0) + '</p><p>Status: ' +
      esc(p.approval_status || "approved") + '</p><div class="admin-product-actions"><button type="button" data-edit="' +
      esc(p.id) + '">Edit</button><button type="button" data-delete="' + esc(p.id) + '">Delete</button></div></div></article>'
    ).join("");
    box.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editProduct(b.dataset.edit)));
    box.querySelectorAll("[data-delete]").forEach(b => b.addEventListener("click", () => deleteProduct(b.dataset.delete)));
  }
  function renderPendingProducts() {
    const box = $("pendingProducts"); if (!box) return;
    const pending = currentProducts.filter(p => p.approval_status === "pending");
    if ($("pendingCount")) $("pendingCount").textContent = pending.length;
    if (!pending.length) { box.innerHTML = '<p class="empty-state">No products waiting for approval.</p>'; return; }
    box.innerHTML = pending.map(p =>
      '<article class="panel"><b>' + esc(p.name) + '</b><p>' + money(p.price) +
      ' د.ل</p><p>' + esc(p.description || "") + '</p><button class="primary" data-approve="' +
      esc(p.id) + '" type="button">Approve</button> <button class="secondary" data-reject="' +
      esc(p.id) + '" type="button">Reject</button></article>'
    ).join("");
    box.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", () => setApproval(b.dataset.approve, "approved")));
    box.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => setApproval(b.dataset.reject, "rejected")));
  }
  async function setApproval(id, status) {
    try {
      const { error } = await db.from("products").update({ approval_status:status }).eq("id", id);
      if (error) throw error;
      await loadProducts(); alert("Product " + status + ".");
    } catch (e) { alert("Could not update product: " + e.message); }
  }
  function editProduct(id) {
    const p = currentProducts.find(x => String(x.id) === String(id)); if (!p) return;
    $("productId").value = p.id; $("productName").value = p.name || "";
    $("productCategory").value = p.category || "Other"; $("productPrice").value = p.price ?? "";
    $("productStock").value = p.stock ?? 0; $("productDescription").value = p.description || "";
    $("formTitle").textContent = "Edit product"; $("cancelEdit").classList.remove("hidden");
    $("productFormSection").scrollIntoView({ behavior:"smooth" });
  }
  function resetProductForm() {
    $("productForm")?.reset(); $("productId").value = "";
    $("formTitle").textContent = "Add a product"; $("cancelEdit").classList.add("hidden");
  }
  async function uploadImage(file, folder) {
    if (!file) return "";
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2) + "." + ext;
    const { error } = await db.storage.from("products").upload(path, file, { cacheControl:"3600", upsert:false });
    if (error) throw error;
    return db.storage.from("products").getPublicUrl(path).data.publicUrl;
  }
  async function saveProduct(event) {
    event.preventDefault();
    try {
      const id = $("productId").value, name = $("productName").value.trim();
      const category = $("productCategory").value, price = Number($("productPrice").value);
      const stock = Number($("productStock").value), description = $("productDescription").value.trim();
      const file = $("productImage").files[0];
      if (!name || !Number.isFinite(price) || price <= 0) throw new Error("Enter a product name and a valid price.");
      const product = { name, category, price, stock:Number.isFinite(stock) ? stock : 0, description, active:true };
      if (file) product.image_url = await uploadImage(file, "products");
      if (id) {
        const { error } = await db.from("products").update(product).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await db.auth.getUser(); if (error) throw error;
        if (!data.user) throw new Error("Please sign in again.");
        product.seller_id = data.user.id; product.approval_status = "approved";
        const { error: insertError } = await db.from("products").insert(product);
        if (insertError) throw insertError;
      }
      resetProductForm(); message("productMessage", "Product saved successfully.");
      await loadProducts();
    } catch (e) { console.error(e); message("productMessage", e.message, true); }
  }
  async function deleteProduct(id) {
    if (!confirm("Delete this product?")) return;
    try {
      const { error } = await db.from("products").delete().eq("id", id);
      if (error) throw error; await loadProducts();
    } catch (e) { alert("Could not delete product: " + e.message); }
  }

  async function loadOrders() {
    const { data, error } = await db.from("orders").select("*").order("created_at", { ascending:false });
    if (error) throw error;
    currentOrders = data || []; renderOrders(); updateStats(); renderSalesChart(); renderRecentOrders();
  }
  function renderOrders() {
    const box = $("adminOrders"); if (!box) return;
    if (!currentOrders.length) { box.innerHTML = '<p class="empty-state">No orders yet.</p>'; return; }
    box.innerHTML = currentOrders.map(o =>
      '<article class="panel order-card"><b>Order #' + esc(o.id) + '</b><p>Customer: ' +
      esc(o.customer_name || "Customer") + '</p><p>Phone: ' + esc(o.phone || "—") +
      '</p><p>Address: ' + esc(o.address || "—") + '</p><p>Total: <b>' + money(o.total) +
      ' د.ل</b></p><p>Status: ' + esc(o.status || "pending") + '</p><label>Update status<select data-order-status="' +
      esc(o.id) + '">' + ["pending","processing","shipped","delivered","cancelled"].map(s =>
        '<option value="' + s + '"' + (String(o.status || "pending").toLowerCase() === s ? " selected" : "") + '>' +
        s.charAt(0).toUpperCase() + s.slice(1) + '</option>').join("") + '</select></label></article>'
    ).join("");
    box.querySelectorAll("[data-order-status]").forEach(s => s.addEventListener("change", () => updateOrderStatus(s.dataset.orderStatus, s.value)));
  }
  async function updateOrderStatus(id, status) {
    try {
      const { error } = await db.from("orders").update({ status }).eq("id", id);
      if (error) throw error; await loadOrders();
    } catch (e) { alert("Could not update order: " + e.message); }
  }

  async function loadConversations() {
    const { data, error } = await db.from("chili_conversations").select("*").order("created_at", { ascending:false });
    if (error) throw error;
    currentConversations = data || []; renderConversations(); updateStats();
  }
  function renderConversations() {
    const box = $("adminConversations"); if (!box) return;
    if (!currentConversations.length) { box.innerHTML = '<p class="empty-state">No customer messages yet.</p>'; return; }
    box.innerHTML = currentConversations.map(c =>
      '<button type="button" class="panel conversation-item" data-conversation="' + esc(c.id) +
      '"><b>' + esc(c.customer_name || "Customer") + '</b><p>' + esc(c.product_name || "Product enquiry") +
      '</p><small>' + (c.created_at ? esc(new Date(c.created_at).toLocaleString()) : "") + '</small></button>'
    ).join("");
    box.querySelectorAll("[data-conversation]").forEach(b => b.addEventListener("click", () => openConversation(b.dataset.conversation)));
  }
  async function openConversation(id) {
    selectedConversationId = id;
    const c = currentConversations.find(x => String(x.id) === String(id));
    $("conversationTitle").textContent = c?.customer_name || "Customer conversation";
    $("conversationChat").style.display = "block";
    try { await loadConversationMessages(); }
    catch (e) { message("replyMessage", e.message, true); }
  }
  async function loadConversationMessages() {
    if (!selectedConversationId) return;
    const { data, error } = await db.from("chili_messages").select("*")
      .eq("conversation_id", selectedConversationId).order("created_at", { ascending:true });
    if (error) throw error;
    const box = $("conversationMessages"); if (!box) return;
    box.innerHTML = (data || []).map(m =>
      '<div class="message ' + (m.sender === "owner" ? "owner" : "") + '"><b>' + esc(m.sender || "Message") +
      '</b><p>' + esc(m.message || "") + '</p><small>' +
      (m.created_at ? esc(new Date(m.created_at).toLocaleString()) : "") + '</small></div>'
    ).join("");
    box.scrollTop = box.scrollHeight;
  }
  async function sendReply(event) {
    event.preventDefault();
    const text = $("adminReplyText").value.trim();
    if (!text || !selectedConversationId) return;
    try {
      const { error } = await db.from("chili_messages").insert({
        conversation_id:selectedConversationId, sender:"owner", message:text
      });
      if (error) throw error;
      $("adminReplyText").value = ""; message("replyMessage", "Reply sent.");
      await loadConversationMessages();
    } catch (e) { message("replyMessage", e.message, true); }
  }

  async function loadSettings() {
    try {
      if (!currentUser) {
        const { data } = await db.auth.getUser(); currentUser = data.user;
      }
      if (!currentUser) return;
      const { data, error } = await db.from("store_settings").select("*")
        .eq("owner_id", currentUser.id).maybeSingle();
      if (error) throw error;
      if (!data) return;
      $("storeName").value = data.store_name || "";
      $("storePhone").value = data.phone || "";
      $("storeWhatsapp").value = data.whatsapp || "";
      $("storeAddress").value = data.address || "";
      $("storeLogoUrl").value = data.logo_url || "";
      if (data.logo_url) { $("storeLogoPreview").src = data.logo_url; $("storeLogoPreview").style.display = "block"; }
    } catch (e) { console.error("Settings load failed:", e); message("settingsMessage", e.message, true); }
  }
  async function saveSettings(event) {
    event.preventDefault();
    try {
      if (!currentUser) {
        const { data } = await db.auth.getUser(); currentUser = data.user;
      }
      if (!currentUser) throw new Error("Please sign in again.");
      let logo = $("storeLogoUrl").value;
      const file = $("storeLogoFile").files[0];
      if (file) logo = await uploadImage(file, "store-logos");
      const row = {
        owner_id:currentUser.id,
        store_name:$("storeName").value.trim(),
        phone:$("storePhone").value.trim(),
        whatsapp:$("storeWhatsapp").value.trim(),
        address:$("storeAddress").value.trim(),
        logo_url:logo,
        updated_at:new Date().toISOString()
      };
      const { error } = await db.from("store_settings").upsert(row, { onConflict:"owner_id" });
      if (error) throw error;
      $("storeLogoUrl").value = logo;
      if (logo) { $("storeLogoPreview").src = logo; $("storeLogoPreview").style.display = "block"; }
      message("settingsMessage", "Settings saved successfully.");
    } catch (e) { console.error(e); message("settingsMessage", e.message, true); }
  }

  function bindEvents() {
    bindNavigation();
    $("loginForm")?.addEventListener("submit", login);
    $("logoutBtn")?.addEventListener("click", logout);
    $("productForm")?.addEventListener("submit", saveProduct);
    $("cancelEdit")?.addEventListener("click", resetProductForm);
    $("refreshBtn")?.addEventListener("click", () => loadProducts().catch(e => message("productMessage", e.message, true)));
    $("refreshPending")?.addEventListener("click", () => loadProducts().catch(e => alert(e.message)));
    $("refreshOrders")?.addEventListener("click", () => loadOrders().catch(e => alert(e.message)));
    $("refreshMessages")?.addEventListener("click", () => loadConversations().catch(e => alert(e.message)));
    $("adminReplyForm")?.addEventListener("submit", sendReply);
    $("settingsForm")?.addEventListener("submit", saveSettings);
    $("storeLogoFile")?.addEventListener("change", () => {
      const file = $("storeLogoFile").files[0]; if (!file) return;
      $("storeLogoPreview").src = URL.createObjectURL(file);
      $("storeLogoPreview").style.display = "block";
    });
  }
  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    checkSession();
  });
})();
