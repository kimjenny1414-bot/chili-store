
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

    if (login) login.style.display = "block";
    if (dashboard) dashboard.style.display = "none";
  }

  function showDashboard() {
    const login = $("loginPanel");
    const dashboard = $("dashboard");

    if (login) login.style.display = "none";
    if (dashboard) dashboard.style.display = "block";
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
  
 
