
"use strict";

(function () {
  const cfg = window.CHILI_CONFIG || {};

  const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  const $ = id => document.getElementById(id);

  let currentProducts = [];
  let currentOrders = [];
  let currentConversations = [];
  let selectedConversationId = null;

  const COMMISSION_RATE = 0.10;

  function showMessage(id, message, isError = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#dc2626" : "#15803d";
  }

  function requireDatabase() {
    if (!db) {
      throw new Error(
        "Supabase is not configured. Check config.js and the Supabase script."
      );
    }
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

    if (!email || !password) {
      showMessage("loginError", "Enter your email and password.", true);
      return;
    }

    const loginButton = $("loginForm")?.querySelector(
      'button[type="submit"], button:not([type])'
    );

    if (loginButton) {
      loginButton.disabled = true;
      loginButton.textContent = "Logging in...";
    }

    try {
      requireDatabase();

      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;
      if (!data.session) {
        throw new Error("Login was not completed. Please try again.");
      }

      showDashboard();
      showMessage("loginError", "");

      await loadDashboard();
    } catch (error) {
      console.error("Login failed:", error);
      showLogin();
      showMessage("loginError", error.message, true);
    } finally {
      if (loginButton) {
        loginButton.disabled = false;
        loginButton.textContent = "Login";
      }
    }
  }

  async function handleLogout() {
    try {
      requireDatabase();

      const { error } = await db.auth.signOut();
      if (error) throw error;

      showLogin();
    } catch (error) {
      alert("Could not log out: " + error.message);
    }
  }

  function showPage(pageName) {
    const pages = [
      "homePage",
      "productsPage",
      "ordersPage",
      "messagesPage",
      "settingsPage"
    ];

    pages.forEach(id => {
      const page = $(id);
      if (page) page.style.display = "none";
    });

    const selectedPage = $(pageName + "Page");
    if (selectedPage) selectedPage.style.display = "block";

    document.querySelectorAll("[data-go]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.go === pageName
      );
    });
  }

  window.CHILIShowAdminPage = showPage;

  function bindNavigation() {
    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => {
        showPage(button.dataset.go);
      });
    });
  }

  async function loadDashboard() {
    try {
      requireDatabase();

      await Promise.all([
        loadProducts(),
        loadOrders(),
        loadConversations()
      ]);

      updateDashboardStats();
    } catch (error) {
      console.error("Dashboard loading failed:", error);
    }
  }

  function updateDashboardStats() {
    const productCount = currentProducts.length;
    const orderCount = currentOrders.length;
    const conversationCount = currentConversations.length;

    const totalSales = currentOrders.reduce((sum, order) => {
      return sum + Number(order.total || 0);
    }, 0);

    const commission = totalSales * COMMISSION_RATE;

    if ($("statProducts")) $("statProducts").textContent = productCount;
    if ($("statOrders")) $("statOrders").textContent = orderCount;
    if ($("statMessages")) $("statMessages").textContent = conversationCount;
    if ($("statSales")) $("statSales").textContent = money(totalSales);
    if ($("statCommission")) {
      $("statCommission").textContent = money(commission);
    }

    if ($("productCount")) {
      $("productCount").textContent = productCount;
    }

    if ($("messageCount")) {
      $("messageCount").textContent = conversationCount;
    }

    if ($("messageShortcutCount")) {
      $("messageShortcutCount").textContent = conversationCount;
    }
  }

  // PART 1 ENDS HERE.
  // PART 2 WILL CONTINUE BELOW THIS LINE.
  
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
      <article class="admin-product">
        <img
          src="${escapeHTML(product.image_url || "")}"
          alt="${escapeHTML(product.name)}"
          style="width:70px;height:70px;object-fit:cover;border-radius:10px"
        >

        <div>
          <strong>${escapeHTML(product.name)}</strong>
          <p>Price: ${money(product.price)}</p>
          <p>Stock: ${Number(product.stock || 0)}</p>
          <p>Status: ${escapeHTML(product.approval_status || "approved")}</p>
        </div>

        <button type="button" data-edit="${product.id}">Edit</button>
        <button type="button" data-delete="${product.id}">Delete</button>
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

    const pending = currentProducts.filter(product =>
      product.approval_status === "pending"
    );

    if ($("pendingCount")) {
      $("pendingCount").textContent = pending.length;
    }

    if (!pending.length) {
      container.innerHTML = "<p>No products waiting for approval.</p>";
      return;
    }

    container.innerHTML = pending.map(product => `
      <article class="admin-product">
        <div>
          <strong>${escapeHTML(product.name)}</strong>
          <p>Price: ${money(product.price)}</p>
          <p>${escapeHTML(product.description || "")}</p>
        </div>

        <button type="button" data-approve="${product.id}">
          Approve
        </button>

        <button type="button" data-reject="${product.id}">
          Reject
        </button>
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
      requireDatabase();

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
    const product = currentProducts.find(item =>
      String(item.id) === String(id)
    );

    if (!product) return;

    if ($("productId")) $("productId").value = product.id;
    if ($("productName")) $("productName").value = product.name || "";
    if ($("productCategory")) {
      $("productCategory").value = product.category || "";
    }
    if ($("productPrice")) $("productPrice").value = product.price || "";
    if ($("productStock")) $("productStock").value = product.stock || 0;
    if ($("productDescription")) {
      $("productDescription").value = product.description || "";
    }

    if ($("formTitle")) $("formTitle").textContent = "Edit product";

    if ($("productFormSection")) {
      $("productFormSection").style.display = "block";
      $("productFormSection").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }

    if ($("cancelEdit")) $("cancelEdit").style.display = "inline-block";
  }

  function resetProductForm() {
    if ($("productForm")) $("productForm").reset();
    if ($("productId")) $("productId").value = "";
    if ($("formTitle")) $("formTitle").textContent = "Add product";
    if ($("cancelEdit")) $("cancelEdit").style.display = "none";
    showMessage("productMessage", "");
  }

  async function uploadProductImage(file) {
    if (!file) return "";

    const extension = file.name.split(".").pop().toLowerCase();
    const fileName = Date.now() + "-" +
      Math.random().toString(36).slice(2) + "." + extension;

    const { error } = await db.storage
      .from("products")
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: false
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

      const id = $("productId")?.value;
      const name = $("productName")?.value.trim();
      const category = $("productCategory")?.value.trim();
      const price = Number($("productPrice")?.value);
      const stock = Number($("productStock")?.value);
      const description = $("productDescription")?.value.trim();
      const imageFile = $("productImage")?.files?.[0];

      if (!name || !category || !Number.isFinite(price) || price < 0) {
        throw new Error("Enter a product name, category and valid price.");
      }

      let imageUrl = "";

      if (imageFile) {
        imageUrl = await uploadProductImage(imageFile);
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
      console.error("Saving product failed:", error);
      showMessage("productMessage", error.message, true);
    }
  }

  async function deleteProduct(id) {
    if (!confirm("Are you sure you want to delete this product?")) {
      return;
    }

    try {
      requireDatabase();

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

  function bindProductEvents() {
    if ($("productForm")) {
      $("productForm").addEventListener("submit", saveProduct);
    }

    if ($("cancelEdit")) {
      $("cancelEdit").addEventListener("click", resetProductForm);
    }

    if ($("refreshBtn")) {
      $("refreshBtn").addEventListener("click", loadProducts);
    }

    if ($("refreshPending")) {
      $("refreshPending").addEventListener("click", loadProducts);
    }
  }

  // PART 2 ENDS HERE.
  // PART 3 WILL CONTINUE BELOW THIS LINE.
  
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
  }

  function renderOrders() {
    const container = $("adminOrders");
    if (!container) return;

    if (!currentOrders.length) {
      container.innerHTML = "<p>No orders yet.</p>";
      return;
    }

    container.innerHTML = currentOrders.map(order => `
      <article class="admin-order">
        <strong>Order #${escapeHTML(order.id)}</strong>
        <p>Customer: ${escapeHTML(order.customer_name || "Customer")}</p>
        <p>Phone: ${escapeHTML(order.phone || "")}</p>
        <p>Address: ${escapeHTML(order.address || "")}</p>
        <p>Total: ${money(order.total)}</p>
        <p>Status: ${escapeHTML(order.status || "Pending")}</p>

        <select data-order-status="${order.id}">
          <option value="pending" ${order.status === "pending" ? "selected" : ""}>Pending</option>
          <option value="processing" ${order.status === "processing" ? "selected" : ""}>Processing</option>
          <option value="shipped" ${order.status === "shipped" ? "selected" : ""}>Shipped</option>
          <option value="delivered" ${order.status === "delivered" ? "selected" : ""}>Delivered</option>
          <option value="cancelled" ${order.status === "cancelled" ? "selected" : ""}>Cancelled</option>
        </select>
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
        class="conversation-item"
        data-conversation="${escapeHTML(conversation.id)}">
        <strong>${escapeHTML(conversation.customer_name || "Customer")}</strong>
        <span>${escapeHTML(conversation.product_name || "Product enquiry")}</span>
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

    const conversation = currentConversations.find(item =>
      String(item.id) === String(id)
    );

    if ($("conversationTitle")) {
      $("conversationTitle").textContent =
        conversation?.customer_name || "Customer conversation";
    }

    if ($("conversationChat")) {
      $("conversationChat").style.display = "block";
    }

    await loadConversationMessages();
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
      <div class="message ${escapeHTML(message.sender || "")}">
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

    const message = $("adminReplyText")?.value.trim();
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

  function bindMessageEvents() {
    if ($("adminReplyForm")) {
      $("adminReplyForm").addEventListener("submit", sendAdminReply);
    }

    if ($("refreshMessages")) {
      $("refreshMessages").addEventListener("click", loadConversations);
    }
  }

  async function loadSettings() {
    requireDatabase();

    const { data: userData, error: userError } =
      await db.auth.getUser();

    if (userError) throw userError;

    const { data, error } = await db
      .from("store_settings")
      .select("*")
      .eq("owner_id", userData.user.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return;

    if ($("storeName")) $("storeName").value = data.store_name || "";
    if ($("storePhone")) $("storePhone").value = data.phone || "";
    if ($("storeWhatsapp")) $("storeWhatsapp").value = data.whatsapp || "";
    if ($("storeAddress")) $("storeAddress").value = data.address || "";
    if ($("storeLogoUrl")) $("storeLogoUrl").value = data.logo_url || "";

    if (data.logo_url && $("storeLogoPreview")) {
      $("storeLogoPreview").src = data.logo_url;
    }
  }

  async function saveSettings(event) {
    event.preventDefault();

    try {
      requireDatabase();

      const { data: userData, error: userError } =
        await db.auth.getUser();

      if (userError) throw userError;

      const settings = {
        owner_id: userData.user.id,
        store_name: $("storeName")?.value.trim() || "",
        phone: $("storePhone")?.value.trim() || "",
        whatsapp: $("storeWhatsapp")?.value.trim() || "",
        address: $("storeAddress")?.value.trim() || "",
        logo_url: $("storeLogoUrl")?.value.trim() || "",
        updated_at: new Date().toISOString()
      };

      const { error } = await db
        .from("store_settings")
        .upsert(settings, { onConflict: "owner_id" });

      if (error) throw error;

      showMessage("settingsMessage", "Store settings saved.");
    } catch (error) {
      showMessage("settingsMessage", error.message, true);
    }
  }

  function bindSettingsEvents() {
    if ($("settingsForm")) {
      $("settingsForm").addEventListener("submit", saveSettings);
    }

    if ($("storeLogoFile")) {
      $("storeLogoFile").addEventListener("change", async event => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
          const url = await uploadProductImage(file);

          if ($("storeLogoUrl")) $("storeLogoUrl").value = url;
          if ($("storeLogoPreview")) $("storeLogoPreview").src = url;
        } catch (error) {
          showMessage("settingsMessage", error.message, true);
        }
      });
    }
  }

  function bindEvents() {
    if ($("loginForm")) {
      $("loginForm").addEventListener("submit", handleLogin);
    }

    if ($("logoutBtn")) {
      $("logoutBtn").addEventListener("click", handleLogout);
    }

    if ($("refreshOrders")) {
      $("refreshOrders").addEventListener("click", loadOrders);
    }

    bindNavigation();
    bindProductEvents();
    bindMessageEvents();
    bindSettingsEvents();
  }

  async function start() {
    bindEvents();
    await checkSession();

    if ($("settingsForm")) {
      try {
        await loadSettings();
      } catch (error) {
        console.error("Settings loading failed:", error);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", start);

})();

  
 
