"use strict";

const cfg = window.CHILI_CONFIG || {};

const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
  : null;

const $ = id => document.getElementById(id);

let currentProducts = [];
let currentOrders = [];
let selectedConversationId = null;
let currentUser = null;

const COMMISSION_RATE = 0.10;

function on(id, event, callback) {
  const el = $(id);
  if (el) el.addEventListener(event, callback);
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function money(value) {
  return Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  }) + " د.ل";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function requireDatabase() {
  if (!db) {
    throw new Error("Database not connected. Check config.js.");
  }
}

function showLogin(message = "") {
  $("dashboard")?.classList.add("hidden");
  $("loginPanel")?.classList.remove("hidden");
  $("logoutBtn")?.classList.add("hidden");
  setText("loginError", message);
}

function showDashboard() {
  $("loginPanel")?.classList.add("hidden");
  $("dashboard")?.classList.remove("hidden");
  $("logoutBtn")?.classList.remove("hidden");
  showAdminPage("home");
  loadDashboard();
}

/* PAGE NAVIGATION */

function showAdminPage(page) {
  const allowed = [
    "home",
    "products",
    "orders",
    "messages",
    "settings"
  ];

  if (!allowed.includes(page)) page = "home";

  document.querySelectorAll(".admin-page").forEach(section => {
    const active = section.id === page + "Page";

    section.classList.toggle("active", active);
    section.classList.toggle("hidden", !active);
  });

  document.querySelectorAll("[data-go]").forEach(button => {
    const active = button.dataset.go === page;

    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });

  if (page === "products") {
    loadProducts();
    loadPendingProducts();
  }

  if (page === "orders") {
    loadOrders();
  }

  if (page === "messages") {
    loadConversations();
  }

  if (page === "settings") {
    loadStoreSettings();
  }
}

window.CHILIShowAdminPage = showAdminPage;

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showAdminPage(button.dataset.go);
  });
});

/* LOGIN */

on("loginForm", "submit", async event => {
  event.preventDefault();

  setText("loginError", "Signing in...");

  try {
    requireDatabase();

    const email = $("email")?.value.trim();
    const password = $("password")?.value;

    if (!email || !password) {
      throw new Error("Enter your email and password.");
    }

    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    if (!data.session) {
      throw new Error("Login was not completed.");
    }

    currentUser = data.user || data.session.user;

    if ($("password")) {
      $("password").value = "";
    }

    showDashboard();

  } catch (error) {
    showLogin(error.message);
  }
});

/* CHECK LOGIN SESSION */

async function checkSession() {
  try {
    requireDatabase();

    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session) {
      currentUser = data.session.user;
      showDashboard();
    } else {
      showLogin();
    }

  } catch (error) {
    showLogin(error.message);
  }
}

/* LOGOUT */

on("logoutBtn", "click", async () => {
  try {
    requireDatabase();

    const { error } = await db.auth.signOut();

    if (error) throw error;

    currentUser = null;
    selectedConversationId = null;

    showLogin("You have signed out.");

  } catch (error) {
    alert(error.message);
  }
});

/* HOME DASHBOARD */

async function loadDashboard() {
  await Promise.allSettled([
    loadProducts(),
    loadOrders(),
    loadPendingProducts(),
    loadConversations()
  ]);

  updateDashboardStats();
}

function updateDashboardStats() {
  const revenue = currentOrders.reduce((sum, order) => {
    const status = String(order.status || "").toLowerCase();

    if (["cancelled", "canceled", "rejected"].includes(status)) {
      return sum;
    }

    return sum + Number(order.total || 0);
  }, 0);

  const customers = new Set(
    currentOrders.map(order =>
      String(
        order.phone ||
        order.customer_phone ||
        order.customer_name ||
        ""
      ).trim().toLowerCase()
    ).filter(Boolean)
  );

  setText("orderCount", currentOrders.length);
  setText("customerCount", customers.size);
  setText("revenueCount", money(revenue));
  setText("commissionCount", money(revenue * COMMISSION_RATE));

  setText(
    "messageShortcutCount",
    $("messageCount")?.textContent || "0"
  );

  renderSalesOverview();
}

/* SALES CHART */

function renderSalesOverview() {
  const container = $("salesChart");

  if (!container) return;

  const days = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date();

    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - i);

    days.push({
      date,
      label: date.toLocaleDateString("en", {
        weekday: "short"
      }),
      total: 0
    });
  }

  currentOrders.forEach(order => {
    if (!order.created_at) return;

    const status = String(order.status || "").toLowerCase();

    if (["cancelled", "canceled", "rejected"].includes(status)) {
      return;
    }

    const date = new Date(order.created_at);

    if (Number.isNaN(date.getTime())) return;

    date.setHours(0, 0, 0, 0);

    const day = days.find(item =>
      item.date.getTime() === date.getTime()
    );

    if (day) {
      day.total += Number(order.total || 0);
    }
  });

  const highest = Math.max(
    ...days.map(day => day.total),
    1
  );

  container.innerHTML = `
    <div style="
      display:flex;
      align-items:flex-end;
      justify-content:space-around;
      gap:10px;
      min-height:170px;
      padding:15px 5px
    ">
      ${days.map(day => `
        <div style="flex:1;min-width:0;text-align:center">
          <div style="font-size:11px;margin-bottom:6px">
            ${escapeHtml(money(day.total))}
          </div>

          <div style="
            height:${Math.max(day.total / highest * 115, 5)}px;
            max-width:38px;
            margin:auto;
            background:#126fe5;
            border-radius:7px 7px 2px 2px
          "></div>

          <div style="
            font-size:12px;
            margin-top:8px;
            color:#64748b
          ">
            ${escapeHtml(day.label)}
          </div>
        </div>
      `).join("")}
    </div>

    <p style="
      text-align:center;
      color:#64748b;
      font-size:12px
    ">
      Sales from the last seven days
    </p>
  `;
}

/* PRODUCTS */

async function loadProducts() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("products")
      .select("*")
      .order("created_at", {
        ascending: false
      });

    if (error) throw error;

    currentProducts = data || [];

    setText("productCount", currentProducts.length);

    const container = $("adminProducts");

    if (!container) return;

    container.innerHTML = currentProducts.length
      ? currentProducts.map(product => `
        <article class="admin-product-card">

          <div class="admin-product-photo">
            ${product.image_url
              ? `
                <img
                  src="${escapeHtml(product.image_url)}"
                  alt="${escapeHtml(product.name)}"
                  loading="lazy"
                >
              `
              : `
                <div class="admin-no-photo">
                  ${escapeHtml(product.emoji || "📦")}
                </div>
              `
            }
          </div>

          <div class="admin-product-details">

            <h3>${escapeHtml(product.name)}</h3>

            <p>${escapeHtml(product.category || "Other")}</p>

            <p class="admin-product-price">
              ${money(product.price)}
            </p>

            <p>Stock: ${Number(product.stock || 0)}</p>

            <p>
              Status:
              ${product.active === false ? "Inactive" : "Active"}
            </p>

            <div class="admin-product-actions">

              <button
                type="button"
                data-edit="${escapeHtml(product.id)}"
              >
                Edit
              </button>

              <button
                type="button"
                data-toggle-product="${escapeHtml(product.id)}"
              >
                ${product.active === false ? "Activate" : "Deactivate"}
              </button>

              <button
                type="button"
                data-delete="${escapeHtml(product.id)}"
              >
                Delete
              </button>

            </div>
          </div>
        </article>
      `).join("")
      : "<p>No products yet.</p>";

    container.querySelectorAll("[data-edit]").forEach(button => {
      button.onclick = () => editProduct(button.dataset.edit);
    });

    container.querySelectorAll("[data-delete]").forEach(button => {
      button.onclick = () => deleteProduct(button.dataset.delete);
    });

    container.querySelectorAll("[data-toggle-product]").forEach(button => {
      button.onclick = () => toggleProduct(button.dataset.toggleProduct);
    });

  } catch (error) {
    if ($("adminProducts")) {
      $("adminProducts").textContent = error.message;
    }
  }
}

/* PRODUCT MESSAGES */

function showProductMessage(message, error = false) {
  const element = $("productMessage");

  if (!element) return;

  element.textContent = message;

  element.style.color = error
    ? "#dc2626"
    : "#15803d";
}

/* ADD OR EDIT PRODUCT */

on("productForm", "submit", async event => {
  event.preventDefault();

  showProductMessage("Saving product...");

  try {
    requireDatabase();

    const id = $("productId")?.value;
    const file = $("productImage")?.files?.[0];

    const product = {
      name: $("productName")?.value.trim(),
      category: $("productCategory")?.value || "Other",
      price: Number($("productPrice")?.value),
      stock: Number($("productStock")?.value),
      description: $("productDescription")?.value.trim(),
      active: true
    };

    if (
      !product.name ||
      !Number.isFinite(product.price) ||
      product.price <= 0 ||
      !Number.isInteger(product.stock) ||
      product.stock < 0
    ) {
      throw new Error(
        "Enter a valid name, price and stock."
      );
    }

    if (file) {
      if (!file.type.startsWith("image/")) {
        throw new Error("Choose a valid image.");
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image must be smaller than 5 MB.");
      }

      const extension = (
        file.name.split(".").pop() || "jpg"
      ).toLowerCase().replace(/[^a-z0-9]/g, "");

      const path = `owner-${Date.now()}.${extension}`;

      const { error: uploadError } = await db.storage
        .from("products")
        .upload(path, file, {
          upsert: true
        });

      if (uploadError) throw uploadError;

      product.image_url = db.storage
        .from("products")
        .getPublicUrl(path)
        .data.publicUrl;
    }

    let result;

    if (id) {
      result = await db
        .from("products")
        .update(product)
        .eq("id", id);

    } else {
      const { data: authData } = await db.auth.getUser();

      const user = authData?.user || currentUser;

      if (user?.id) {
        product.seller_id = user.id;
      }

      result = await db
        .from("products")
        .insert(product);
    }

    if (result.error) throw result.error;

    resetProductForm();

    showProductMessage("Product saved successfully!");

    await loadProducts();

  } catch (error) {
    showProductMessage(error.message, true);
  }
});

/* EDIT PRODUCT */

function editProduct(id) {
  const product = currentProducts.find(item =>
    String(item.id) === String(id)
  );

  if (!product) return;

  $("productId").value = product.id;
  $("productName").value = product.name || "";
  $("productCategory").value = product.category || "Other";
  $("productPrice").value = product.price ?? "";
  $("productStock").value = product.stock ?? 0;
  $("productDescription").value = product.description || "";

  setText("formTitle", "Edit product");

  $("cancelEdit")?.classList.remove("hidden");

  $("productFormSection")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

/* RESET PRODUCT FORM */

function resetProductForm() {
  $("productForm")?.reset();

  if ($("productId")) {
    $("productId").value = "";
  }

  if ($("productStock")) {
    $("productStock").value = 0;
  }

  setText("formTitle", "Add a product");

  $("cancelEdit")?.classList.add("hidden");
}

on("cancelEdit", "click", resetProductForm);

/* ACTIVATE OR DEACTIVATE PRODUCT */

async function toggleProduct(id) {
  const product = currentProducts.find(item =>
    String(item.id) === String(id)
  );

  if (!product) return;

  try {
    const { error } = await db
      .from("products")
      .update({
        active: product.active === false
      })
      .eq("id", id);

    if (error) throw error;

    await loadProducts();

  } catch (error) {
    showProductMessage(error.message, true);
  }
}

/* DELETE PRODUCT */

async function deleteProduct(id) {
  if (!confirm("Delete this product?")) return;

  try {
    requireDatabase();

    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    showProductMessage("Product deleted.");

    await loadProducts();

  } catch (error) {
    showProductMessage(error.message, true);
  }
}

/* CUSTOMER ORDERS */

async function loadOrders() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("orders")
      .select("*")
      .order("created_at", {
        ascending: false
      });

    if (error) throw error;

    currentOrders = data || [];

    const container = $("adminOrders");

    if (container) {
      container.innerHTML = currentOrders.length
        ? currentOrders.map(order => {

            let items = [];

            try {
              items = Array.isArray(order.items)
                ? order.items
                : JSON.parse(order.items || "[]");
            } catch (_) {}

            let phone = String(order.phone || "")
              .replace(/\D/g, "");

            if (phone.startsWith("0")) {
              phone = "218" + phone.slice(1);
            }

            const message = encodeURIComponent(
              `Hello ${order.customer_name || "Customer"}, regarding your CHILI order.`
            );

            const status = String(
              order.status || "New order"
            );

            return `
              <div
                class="order-item"
                style="
                  padding:15px;
                  margin-bottom:15px;
                  border:1px solid #ddd;
                  border-radius:12px
                "
              >

                <strong>
                  ${escapeHtml(order.customer_name || "Customer")}
                </strong>

                <p>${escapeHtml(order.phone || "")}</p>

                <p>${escapeHtml(order.address || "")}</p>

                ${items.map(item => `
                  <p>
                    ${escapeHtml(item.name || "Product")}
                    — Qty:
                    ${escapeHtml(item.quantity ?? item.qty ?? 1)}
                  </p>
                `).join("")}

                <strong>Total: ${money(order.total)}</strong>

                <p>
                  Status:
                  <strong>${escapeHtml(status)}</strong>
                </p>

                <label style="display:block;margin:10px 0">
                  Update status

                  <select data-order-status="${escapeHtml(order.id)}">
                    ${[
                      "New order",
                      "Processing",
                      "Shipped",
                      "Delivered",
                      "Cancelled"
                    ].map(option => `
                      <option
                        value="${option}"
                        ${status.toLowerCase() === option.toLowerCase() ? "selected" : ""}
                      >
                        ${option}
                      </option>
                    `).join("")}
                  </select>
                </label>

                ${phone ? `
                  <a
                    href="https://wa.me/${phone}?text=${message}"
                    target="_blank"
                    rel="noopener"
                  >
                    WhatsApp Message
                  </a>
                ` : ""}

              </div>
            `;
          }).join("")
        : "<p>No customer orders yet.</p>";

      container.querySelectorAll("[data-order-status]").forEach(select => {
        select.addEventListener("change", () => {
          updateOrderStatus(
            select.dataset.orderStatus,
            select.value
          );
        });
      });
    }

    updateDashboardStats();

  } catch (error) {
    if ($("adminOrders")) {
      $("adminOrders").textContent = error.message;
    }
  }
}

/* UPDATE ORDER STATUS */

async function updateOrderStatus(id, status) {
  try {
    const { error } = await db
      .from("orders")
      .update({ status })
      .eq("id", id);

    if (error) throw error;

    const order = currentOrders.find(item =>
      String(item.id) === String(id)
    );

    if (order) {
      order.status = status;
    }

    updateDashboardStats();

  } catch (error) {
    alert("Could not update order: " + error.message);
    await loadOrders();
  }
}

/* SELLER PRODUCT APPROVALS */

async function loadPendingProducts() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("products")
      .select("*")
      .eq("approval_status", "pending")
      .order("created_at", {
        ascending: false
      });

    if (error) throw error;

    const products = data || [];

    setText("pendingCount", products.length);

    const container = $("pendingProducts");

    if (!container) return;

    container.innerHTML = products.length
      ? products.map(product => `
        <div
          style="
            padding:12px;
            margin-bottom:10px;
            border:1px solid #ddd;
            border-radius:12px
          "
        >

          <strong>${escapeHtml(product.name)}</strong>

          <p>${money(product.price)}</p>

          ${product.image_url ? `
            <img
              src="${escapeHtml(product.image_url)}"
              alt=""
              style="
                width:100%;
                max-width:180px;
                border-radius:10px
              "
            >
          ` : ""}

          <p>
            Seller:
            ${escapeHtml(product.seller_id || "Unknown")}
          </p>

          <button
            type="button"
            data-approve="${escapeHtml(product.id)}"
          >
            Approve
          </button>

          <button
            type="button"
            data-reject="${escapeHtml(product.id)}"
          >
            Reject
          </button>

        </div>
      `).join("")
      : "<p>No pending products.</p>";

    container.querySelectorAll("[data-approve]").forEach(button => {
      button.onclick = () => {
        reviewSellerProduct(
          button.dataset.approve,
          "approved"
        );
      };
    });

    container.querySelectorAll("[data-reject]").forEach(button => {
      button.onclick = () => {
        
