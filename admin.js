
"use strict";

(function () {
  const cfg = window.CHILI_CONFIG || {};

  const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  const $ = id => document.getElementById(id);
  const COMMISSION_RATE = 0.10;

  let currentProducts = [];
  let currentOrders = [];
  let currentConversations = [];
  let selectedConversationId = null;

  // ------------------------------
  // GENERAL HELPERS
  // ------------------------------

  function requireDatabase() {
    if (!db) {
      throw new Error(
        "Supabase is not configured. Check config.js and the Supabase script."
      );
    }
  }

  function showMessage(id, message, isError = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#dc2626" : "#15803d";
  }

  function money(value) {
    return Number(value || 0).toFixed(2);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function showLogin() {
    const login = $("loginPanel");
    const dashboard = $("dashboard");

    if (login) {
      login.hidden = false;
      login.classList.remove("hidden");
      login.style.display = "block";
    }

    if (dashboard) {
      dashboard.hidden = true;
      dashboard.classList.add("hidden");
      dashboard.style.display = "none";
    }
  }

  function showDashboard() {
    const login = $("loginPanel");
    const dashboard = $("dashboard");

    if (login) {
      login.hidden = true;
      login.classList.add("hidden");
      login.style.display = "none";
    }

    if (dashboard) {
      dashboard.hidden = false;
      dashboard.classList.remove("hidden");
      dashboard.style.display = "block";
    }
  }

  // ------------------------------
  // LOGIN AND LOGOUT
  // ------------------------------

  async function checkSession() {
    try {
      requireDatabase();

      const { data, error } = await db.auth.getSession();
      if (error) throw error;

      if (data.session) {
        showDashboard();
        await loadDashboard();
      } else {
        showLogin();
      }
    } catch (error) {
      console.error("Session check failed:", error);
      showLogin();
      showMessage("loginError", error.message, true);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();

    const email = $("email")?.value.trim();
    const password = $("password")?.value;
    const button = $("loginForm")?.querySelector('button[type="submit"]');

    if (!email || !password) {
      showMessage("loginError", "Enter your email and password.", true);
      return;
    }

    if (button) {
      button.disabled = true;
      button.textContent = "Signing in...";
    }

    try {
      requireDatabase();

      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;
      if (!data.session) throw new Error("Login was not completed.");

      showDashboard();
      showMessage("loginError", "");

      await loadDashboard();
      await loadSettings();

    } catch (error) {
      console.error("Login failed:", error);
      showLogin();
      showMessage("loginError", error.message, true);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "Sign in";
      }
    }
  }

  async function handleLogout() {
    try {
      requireDatabase();

      const { error } = await db.auth.signOut();
      if (error) throw error;

      showLogin();
      $("loginForm")?.reset();

    } catch (error) {
      alert("Could not log out: " + error.message);
    }
  }

  // ------------------------------
  // DASHBOARD OVERVIEW
  // ------------------------------

  async function loadDashboard() {
    requireDatabase();

    const results = await Promise.allSettled([
      loadProducts(),
      loadOrders(),
      loadConversations()
    ]);

    results.forEach((result, index) => {
      if (result.status === "rejected") {
        console.error("Dashboard section failed:", index, result.reason);
      }
    });

    updateDashboardStats();
    renderSalesChart();
  }

  function updateDashboardStats() {
    const totalSales = currentOrders.reduce(
      (sum, order) => sum + Number(order.total || 0),
      0
    );

    const customers = new Set(
      currentOrders
        .map(order => order.phone || order.customer_name)
        .filter(Boolean)
    );

    if ($("orderCount")) {
      $("orderCount").textContent = currentOrders.length;
    }

    if ($("revenueCount")) {
      $("revenueCount").textContent = money(totalSales) + " د.ل";
    }

    if ($("customerCount")) {
      $("customerCount").textContent = customers.size;
    }

    if ($("commissionCount")) {
      $("commissionCount").textContent =
        money(totalSales * COMMISSION_RATE) + " د.ل";
    }

    if ($("productCount")) {
      $("productCount").textContent = currentProducts.length;
    }

    if ($("messageCount")) {
      $("messageCount").textContent = currentConversations.length;
    }

    if ($("messageShortcutCount")) {
      $("messageShortcutCount").textContent =
        currentConversations.length + " conversations";
    }
  }

  function renderSalesChart() {
    const container = $("salesChart");
    if (!container) return;

    const days = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);

      days.push({
        key: date.toDateString(),
        label: date.toLocaleDateString(undefined, {
          weekday: "short"
        }),
        total: 0
      });
    }

    currentOrders.forEach(order => {
      const date = new Date(order.created_at);
      const day = days.find(item => item.key === date.toDateString());

      if (day) day.total += Number(order.total || 0);
    });

    const highest = Math.max(...days.map(day => day.total), 1);

    container.innerHTML = `
      <div style="display:flex;align-items:end;gap:9px;height:145px">
        ${days.map(day => {
          const height = Math.max(5, day.total / highest * 105);

          return `
            <div style="flex:1;min-width:0;text-align:center">
              <div style="font-size:10px;color:#fff;margin-bottom:5px">
                ${money(day.total)}
              </div>
              <div style="
                height:${height}px;
                background:#fff;
                opacity:.9;
                border-radius:7px 7px 0 0;
              "></div>
              <small style="display:block;color:#fff;margin-top:7px">
                ${escapeHTML(day.label)}
              </small>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // ------------------------------
  // PRODUCTS
  // ------------------------------

  async function loadProducts() {
    requireDatabase();

    const { data, error } = await db
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    currentProducts = data || [];

    renderProducts();
    renderPendingProducts();
    updateDashboardStats();
  }

  function renderProducts() {
    const container = $("adminProducts");
    if (!container) return;

    if (!currentProducts.length) {
      container.innerHTML = "<p>No products yet.</p>";
      return;
    }

    container.innerHTML = currentProducts.map(product => `
      <article class="admin-product-card">
        <div class="admin-product-photo">
          ${
            product.image_url
              ? `<img src="${escapeHTML(product.image_url)}" alt="${escapeHTML(product.name)}">`
              : `<div class="admin-no-photo">📦</div>`
          }
        </div>

        <div class="admin-product-details">
          <h3>${escapeHTML(product.name)}</h3>
          <p class="admin-product-price">
            ${money(product.price)} د.ل
          </p>
          <p>Stock: ${Number(product.stock || 0)}</p>
          <p>Status: ${escapeHTML(product.approval_status || "approved")}</p>

          <div class="admin-product-actions">
            <button type="button" data-edit="${escapeHTML(product.id)}">
              Edit
            </button>
            <button type="button" data-delete="${escapeHTML(product.id)}">
              Delete
            </button>
          </div>
        </div>
      </article>
    `).join("");

    container.querySelectorAll("[data-edit]").forEach(button => {
      button.addEventListener("click", () => {
        editProduct(button.dataset.edit);
      });
    });

    container.querySelectorAll("[data-delete]").forEach(button => {
      button.addEventListener("click", () => {
        deleteProduct(button.dataset.delete);
      });
    });
  }

  function renderPendingProducts() {
    const container = $("pendingProducts");
    if (!container) return;

    const pending = currentProducts.filter(
      product => product.approval_status === "pending"
    );

    if ($("pendingCount")) {
      $("pendingCount").textContent = pending.length;
    }

    if (!pending.length) {
      container.innerHTML = "<p>No products waiting for approval.</p>";
      return;
    }

    container.innerHTML = pending.map(product => `
      <article class="panel">
        <strong>${escapeHTML(product.name)}</strong>
        <p>${money(product.price)} د.ل</p>
        <p>${escapeHTML(product.description || "")}</p>
        <button class="primary" type="button"
          data-approve="${escapeHTML(product.id)}">Approve</button>
        <button class="secondary" type="button"
          data-reject="${escapeHTML(product.id)}">Reject</button>
      </article>
    `).join("");

    container.querySelectorAll("[data-approve]").forEach(button => {
      button.addEventListener("click", () => {
        updateProductApproval(button.dataset.approve, "approved");
      });
    });

    container.querySelectorAll("[data-reject]").forEach(button => {
      button.addEventListener("click", () => {
        updateProductApproval(button.dataset.reject, "rejected");
      });
    });
  }

  async function updateProductApproval(id, status) {
    try {
      const { error } = await db
        .from("products")
        .update({ approval_status: status })
        .eq("id", id);

      if (error) throw error;

      await loadProducts();
      alert("Product " + status + ".");
    } catch (error) {
      alert("Could not update product: " + error.message);
    }
  }

  function editProduct(id) {
    const product = currentProducts.find(
      item => String(item.id) === String(id)
    );

    if (!product) return;

    $("productId").value = product.id;
    $("productName").value = product.name || "";
    $("productCategory").value = product.category || "Other";
    $("productPrice").value = product.price || "";
    $("productStock").value = product.stock || 0;
    $("productDescription").value = product.description || "";

    $("formTitle").textContent = "Edit Product";
    $("cancelEdit").classList.remove("hidden");
    $("productFormSection").scrollIntoView({ behavior: "smooth" });
  }

  function resetProductForm() {
    $("productForm")?.reset();

    if ($("productId")) $("productId").value = "";
    if ($("formTitle")) $("formTitle").textContent = "➕ Add a Product";

    $("cancelEdit")?.classList.add("hidden");
    showMessage("productMessage", "");
  }

  async function uploadImage(file, folder) {
    if (!file) return "";

    requireDatabase();

    const extension = file.name.split(".").pop().toLowerCase();
    const fileName = folder + "/" + Date.now() + "-" +
      Math.random().toString(36).slice(2) + "." + extension;

    const { error } = await db.storage
      .from("products")
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: true
      });

    if (error) throw error;

    const { data } = db.storage
      .from("products")
      .getPublicUrl(fileName);

    return data.publicUrl;
  }

  async function saveProduct(event) {
    event.preventDefault();

    try {
      requireDatabase();

      const id = $("productId").value;
      const name = $("productName").value.trim();
      const category = $("productCategory").value;
      const price = Number($("productPrice").value);
      const stock = Number($("productStock").value);
      const description = $("productDescription").value.trim();
      const file = $("productImage").files[0];

      if (!name || !category || !Number.isFinite(price) || price <= 0) {
        throw new Error("Enter a product name, category and valid price.");
      }

      let imageUrl = "";

      if (file) {
        imageUrl = await uploadImage(file, "products");
      }

      const productData = {
        name,
        category,
        price,
        stock: Number.isFinite(stock) ? stock : 0,
        description,
        active: true
      };

      if (imageUrl) productData.image_url = imageUrl;

      if (id) {
        const { error } = await db
          .from("products")
          .update(productData)
          .eq("id", id);

        if (error) throw error;

      } else {
        const { data: userData, error: userError } =
          await db.auth.getUser();

        if (userError) throw userError;
        if (!userData.user) throw new Error("Please sign in again.");

        productData.seller_id = userData.user.id;
        productData.approval_status = "approved";

        const { error } = await db
          .from("products")
          .insert(productData);

        if (error) throw error;
      }

      resetProductForm();
      showMessage("productMessage", "Product saved successfully.");
      await loadProducts();

    } catch (error) {
      console.error("Product save failed:", error);
      showMessage("productMessage", error.message, true);
    }
  }

  async function deleteProduct(id) {
    if (!confirm("Delete this product?")) return;

    try {
      const { error } = await db
        .from("products")
        .delete()
        .eq("id", id);

      if (error) throw error;

      await loadProducts();
      alert("Product deleted.");

    } catch (error) {
      alert("Could not delete product: " + error.message);
    }
  }

  // ------------------------------
  // ORDERS
  // ------------------------------

  async function loadOrders() {
    requireDatabase();

    const { data, error } = await db
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    currentOrders = data || [];

    renderOrders();
    updateDashboardStats();
    renderSalesChart();
  }

  function renderOrders() {
    const container = $("adminOrders");
    if (!container) return;

    if (!currentOrders.length) {
      container.innerHTML = "<p>No orders yet.</p>";
      return;
    }

    container.innerHTML = currentOrders.map(order => `
      <article class="panel">
        <strong>Order #${escapeHTML(order.id)}</strong>
        <p>Customer: ${escapeHTML(order.customer_name || "Customer")}</p>
        <p>Phone: ${escapeHTML(order.phone || "")}</p>
        <p>Address: ${escapeHTML(order.address || "")}</p>
        <p>Total: ${money(order.total)} د.ل</p>
        <p>Status: ${escapeHTML(order.status || "pending")}</p>

        <label>
          Update status
          <select data-order-status="${escapeHTML(order.id)}"
            style="width:100%;padding:11px;margin-top:7px">
            ${["pending", "processing", "shipped", "delivered", "cancelled"]
              .map(status => `
                <option value="${status}"
                  ${String(order.status || "pending").toLowerCase() === status ? "selected" : ""}>
                  ${status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              `).join("")}
          </select>
        </label>
      </article>
    `).join("");

    container.querySelectorAll("[data-order-status]").forEach(select => {
      select.addEventListener("change", () => {
        updateOrderStatus(select.dataset.orderStatus, select.value);
      });
    });
  }

  async function updateOrderStatus(id, status) {
    try {
      const { error } = await db
        .from("orders")
        .update({ status })
        .eq("id", id);

      if (error) throw error;

      await loadOrders();
      alert("Order status updated.");

    } catch (error) {
      alert("Could not update order: " + error.message);
    }
  }

  // ------------------------------
  // CUSTOMER MESSAGES
  // ------------------------------

  async function loadConversations() {
    requireDatabase();

    const { data, error } = await db
      .from("chili_conversations")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    currentConversations = data || [];

    renderConversations();
    updateDashboardStats();
  }

  function renderConversations() {
    const container = $("adminConversations");
    if (!container) return;

    if (!currentConversations.length) {
      container.innerHTML = "<p>No customer messages yet.</p>";
      return;
    }

    container.innerHTML = currentConversations.map(conversation => `
      <button type="button"
        class="panel conversation-item"
        data-conversation="${escapeHTML(conversation.id)}"
        style="display:block;width:100%;text-align:left;border:0;cursor:pointer">
        <strong>${escapeHTML(conversation.customer_name || "Customer")}</strong>
        <p>${escapeHTML(conversation.product_name || "Product enquiry")}</p>
        <small>${conversation.created_at
          ? new Date(conversation.created_at).toLocaleString()
          : ""}</small>
      </button>
    `).join("");

    container.querySelectorAll("[data-conversation]").forEach(button => {
      button.addEventListener("click", () => {
        openConversation(button.dataset.conversation);
      });
    });
  }

  async function openConversation(id) {
    selectedConversationId = id;

    const conversation = currentConversations.find(
      item => String(item.id) === String(id)
    );

    if ($("conversationTitle")) {
      $("conversationTitle").textContent =
        conversation?.customer_name || "Customer conversation";
    }

    if ($("conversationChat")) {
      $("conversationChat").style.display = "block";
    }

    try {
      await loadConversationMessages();
    } catch (error) {
      showMessage("replyMessage", error.message, true);
    }
  }

  async function loadConversationMessages() {
    if (!selectedConversationId) return;

    const { data, error } = await db
      .from("chili_messages")
      .select("*")
      .eq("conversation_id", selectedConversationId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const container = $("conversationMessages");
    if (!container) return;

    container.innerHTML = (data || []).map(message => `
      <div class="message ${escapeHTML(message.sender || "")}"
        style="background:#fff;padding:10px;margin-bottom:9px;border-radius:10px">
        <strong>${escapeHTML(message.sender || "Message")}</strong>
        <p>${escapeHTML(message.message || "")}</p>
        <small>${message.created_at
          ? new Date(message.created_at).toLocaleString()
          : ""}</small>
      </div>
    `).join("");

    container.scrollTop = container.scrollHeight;
  }

  async function sendAdminReply(event) {
    event.preventDefault();

    const message = $("adminReplyText").value.trim();

    if (!message || !selectedConversationId) return;

    try {
      const { error } = await db
        .from("chili_messages")
        .insert({
          conversation_id: selectedConversationId,
          sender: "admin",
          message
        });

      if (error) throw error;

      $("adminReplyText").value = "";
      showMessage("replyMessage", "Reply sent.");

      await loadConversationMessages();

    } catch (error) {
      showMessage("replyMessage", error.message, true);
    }
  }

  // ------------------------------
  // STORE SETTINGS
  // ------------------------------

  async function loadSettings() {
    requireDatabase();

    const { data: userData, error: userError } =
      await db.auth.getUser();

    if (userError) throw userError;
    if (!userData.user) return;

    const { data, error } = await db
      .from("store_settings")
      .select("*")
      .eq("owner_id", userData.user.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return;

    $("storeName").value = data.store_name || "";
    $("storePhone").value = data.phone || "";
    $("storeWhatsapp").value = data.whatsapp || "";
    $("storeAddress").value = data.address || "";
    $("storeLogoUrl").value = data.logo_url || "";

    if (data.logo_url) {
      $("storeLogoPreview").src = data.logo_url;
      $("storeLogoPreview").style.display = "block";
    }
  }

  async function saveSettings(event) {
    event.preventDefault();

    try {
      requireDatabase();

      const { data: userData, error: userError } =
        await db.auth.getUser();

      if (userError) throw userError;
      if (!userData.user) throw new Error("Please sign in again.");

      let logoUrl = $("storeLogoUrl").value;
      const logoFile = $("storeLogoFile").files[0];

      if (logoFile) {
        logoUrl = await uploadImage(logoFile, "store-logos");
      }

      const settings = {
        owner_id: userData.user.id,
        store_name: $("storeName").value.trim(),
        phone: $("storePhone").value.trim(),
        whatsapp: $("storeWhatsapp").value.trim(),
        address: $("storeAddress").value.trim(),
        logo_url: logoUrl,
        updated_at: new Date().toISOString()
      };

      const { error } = await db
        .from("store_settings")
        .upsert(settings, { onConflict: "owner_id" });

      if (error) throw error;

      $("storeLogoUrl").value = logoUrl;

      if (logoUrl) {
        $("storeLogoPreview").src = logoUrl;
        $("storeLogoPreview").style.display = "block";
      }

      showMessage("settingsMessage", "Store settings saved.");

    } catch (error) {
      console.error("Settings save failed:", error);
      showMessage("settingsMessage", error.message, true);
    }
  }

  // ------------------------------
  // BUTTON EVENTS
  // ------------------------------

  function bindEvents() {
    $("loginForm")?.addEventListener("submit", handleLogin);
    $("logoutBtn")?.addEventListener("click", handleLogout);

    $("productForm")?.addEventListener("submit", saveProduct);
    $("cancelEdit")?.addEventListener("click", resetProductForm);

    $("refreshBtn")?.addEventListener("click", () => {
      loadProducts().catch(error => alert(error.message));
    });

    $("refreshPending")?.addEventListener("click", () => {
      loadProducts().catch(error => alert(error.message));
    });

    $("refreshOrders")?.addEventListener("click", () => {
      loadOrders().catch(error => alert(error.message));
    });

    $("refreshMessages")?.addEventListener("click", () => {
      loadConversations().catch(error => alert(error.message));
    });

    $("adminReplyForm")?.addEventListener("submit", sendAdminReply);
    $("settingsForm")?.addEventListener("submit", saveSettings);

    $("storeLogoFile")?.addEventListener("change", event => {
      const file = event.target.files[0];
      if (!file) return;

      $("storeLogoPreview").src = URL.createObjectURL(file);
      $("storeLogoPreview").style.display = "block";
    });
  }

  // ------------------------------
  // START
  // ------------------------------

  async function start() {
    bindEvents();
    await checkSession();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

})();

