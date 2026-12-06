
"use strict";

const cfg = window.CHILI_CONFIG || {};

const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
  : null;

const $ = id => document.getElementById(id);

let currentProducts = [];
let currentOrders = [];
let selectedConversationId = null;

const COMMISSION_RATE = 0.10;

function on(id, event, callback) {
  const element = $(id);
  if (element) element.addEventListener(event, callback);
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function money(value) {
  return `${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  })} د.ل`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function requireDatabase() {
  if (!db) {
    throw new Error("Supabase configuration is missing. Check config.js.");
  }
}

function showMessage(message, error = false) {
  const element = $("productMessage");
  if (!element) return;

  element.textContent = message;
  element.style.color = error ? "#dc2626" : "#15803d";
}

// LOGIN AND DASHBOARD

function showLogin() {
  $("dashboard")?.classList.add("hidden");
  $("loginPanel")?.classList.remove("hidden");
  $("logoutBtn")?.classList.add("hidden");
}

function showDashboard() {
  $("loginPanel")?.classList.add("hidden");
  $("dashboard")?.classList.remove("hidden");
  $("logoutBtn")?.classList.remove("hidden");
  loadDashboard();
}

on("loginForm", "submit", async event => {
  event.preventDefault();
  setText("loginError", "Signing in...");

  try {
    requireDatabase();

    const { data, error } = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) throw error;
    if (!data.session) throw new Error("Login was not completed.");

    $("password").value = "";
    setText("loginError", "");
    showDashboard();
  } catch (error) {
    setText("loginError", error.message);
  }
});

async function checkSession() {
  try {
    requireDatabase();

    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      showDashboard();
    } else {
      showLogin();
    }
  } catch (error) {
    showLogin();
    setText("loginError", error.message);
  }
}

on("logoutBtn", "click", async () => {
  try {
    requireDatabase();

    const { error } = await db.auth.signOut();
    if (error) throw error;

    showLogin();
    setText("loginError", "You have signed out.");
  } catch (error) {
    alert(error.message);
  }
});

// LOAD DASHBOARD

async function loadDashboard() {
  await Promise.allSettled([
    loadProducts(),
    loadOrders(),
    loadPendingProducts(),
    loadConversations()
  ]);

  updateDashboardStats();
}

// DASHBOARD STATISTICS

function updateDashboardStats() {
  const orders = currentOrders;

  const totalRevenue = orders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  );

  const commission = totalRevenue * COMMISSION_RATE;

  const customers = new Set(
    orders.map(order =>
      String(
        order.phone ||
        order.customer_phone ||
        order.customer_name ||
        ""
      ).trim().toLowerCase()
    ).filter(Boolean)
  );

  setText("orderCount", orders.length);
  setText("customerCount", customers.size);
  setText("revenueCount", money(totalRevenue));
  setText("commissionCount", money(commission));

  setText(
    "messageShortcutCount",
    $("messageCount")?.textContent || "0"
  );

  renderSalesOverview();
}

// SEVEN-DAY SALES CHART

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

    const orderDate = new Date(order.created_at);
    if (Number.isNaN(orderDate.getTime())) return;

    orderDate.setHours(0, 0, 0, 0);

    const day = days.find(item =>
      item.date.getTime() === orderDate.getTime()
    );

    if (day) {
      day.total += Number(order.total || 0);
    }
  });

  const highest = Math.max(...days.map(day => day.total), 1);

  container.innerHTML = `
    <div style="
      display:flex;
      align-items:flex-end;
      justify-content:space-around;
      gap:10px;
      min-height:170px;
      padding:15px 5px;
    ">
      ${days.map(day => {
        const height = Math.max((day.total / highest) * 115, 5);

        return `
          <div style="flex:1;min-width:0;text-align:center;">
            <div style="
              font-size:11px;
              margin-bottom:6px;
              overflow-wrap:anywhere;
            ">${escapeHtml(money(day.total))}</div>

            <div style="
              height:${height}px;
              max-width:38px;
              margin:0 auto;
              background:#126fe5;
              border-radius:7px 7px 2px 2px;
            "></div>

            <div style="
              font-size:12px;
              margin-top:8px;
              color:#64748b;
            ">${escapeHtml(day.label)}</div>
          </div>
        `;
      }).join("")}
    </div>

    <p style="text-align:center;color:#64748b;font-size:12px;">
      Sales from the last seven days
    </p>
  `;
}

// PRODUCTS: INDIVIDUAL PRODUCT CARDS

async function loadProducts() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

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
              ? `<img
                  src="${escapeHtml(product.image_url)}"
                  alt="${escapeHtml(product.name)}"
                  loading="lazy"
                >`
              : `<div class="admin-no-photo">📦</div>`}
          </div>

          <div class="admin-product-details">
            <h3>${escapeHtml(product.name)}</h3>

            <p class="admin-product-category">
              ${escapeHtml(product.category || "Other")}
            </p>

            <p class="admin-product-price">
              ${money(product.price)}
            </p>

            <p class="admin-product-stock">
              Stock: ${Number(product.stock || 0)}
            </p>

            <div class="admin-product-actions">
              <button
                type="button"
                data-edit="${escapeHtml(product.id)}"
              >Edit</button>

              <button
                type="button"
                data-delete="${escapeHtml(product.id)}"
              >Delete</button>
            </div>
          </div>
        </article>
      `).join("")
      : "<p>No products yet. Add your first product above.</p>";

    container.querySelectorAll("[data-edit]").forEach(button => {
      button.onclick = () => editProduct(button.dataset.edit);
    });

    container.querySelectorAll("[data-delete]").forEach(button => {
      button.onclick = () => deleteProduct(button.dataset.delete);
    });

  } catch (error) {
    if ($("adminProducts")) {
      $("adminProducts").textContent = error.message;
    }
  }
}

// ADD OR EDIT PRODUCT

on("productForm", "submit", async event => {
  event.preventDefault();
  showMessage("Saving product...");

  try {
    requireDatabase();

    const id = $("productId").value;
    const file = $("productImage")?.files?.[0];

    const product = {
      name: $("productName").value.trim(),
      category: $("productCategory").value,
      price: Number($("productPrice").value),
      stock: Number($("productStock").value),
      description: $("productDescription").value.trim(),
      active: true
    };

    if (
      !product.name ||
      !Number.isFinite(product.price) ||
      product.price <= 0 ||
      !Number.isInteger(product.stock) ||
      product.stock < 0
    ) {
      throw new Error("Enter a valid product name, price and stock.");
    }

    if (file) {
      if (!file.type.startsWith("image/")) {
        throw new Error("Please select a valid image.");
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image must be smaller than 5 MB.");
      }

      const extension = file.name.split(".").pop().toLowerCase();
      const path = `owner-${Date.now()}.${extension}`;

      const { error: uploadError } = await db.storage
        .from("products")
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data } = db.storage
        .from("products")
        .getPublicUrl(path);

      product.image_url = data.publicUrl;
    }

    if (id) {
      const { error } = await db
        .from("products")
        .update(product)
        .eq("id", id);

      if (error) throw error;
    } else {
      const { error } = await db
        .from("products")
        .insert(product);

      if (error) throw error;
    }

    resetProductForm();
    showMessage("Product saved successfully!");

    await loadProducts();

  } catch (error) {
    showMessage(error.message, true);
  }
});

// EDIT PRODUCT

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

  setText("formTitle", "Edit product");
  $("cancelEdit")?.classList.remove("hidden");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function resetProductForm() {
  $("productForm")?.reset();

  if ($("productId")) $("productId").value = "";
  if ($("productStock")) $("productStock").value = 0;

  setText("formTitle", "Add a product");
  $("cancelEdit")?.classList.add("hidden");
}

on("cancelEdit", "click", resetProductForm);

// DELETE PRODUCT

async function deleteProduct(id) {
  if (!confirm("Delete this product?")) return;

  try {
    requireDatabase();

    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    showMessage("Product deleted successfully.");
    await loadProducts();

  } catch (error) {
    showMessage(error.message, true);
  }
}

// CUSTOMER ORDERS

async function loadOrders() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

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
            } catch {
              items = [];
            }

            let phone = String(order.phone || "")
              .replace(/\D/g, "");

            if (phone.startsWith("0")) {
              phone = "218" + phone.slice(1);
            }

            const message = encodeURIComponent(
              `Hello ${order.customer_name || "Customer"}, regarding your CHILI order.`
            );

            return `
              <div class="order-item" style="
                padding:15px;
                margin-bottom:15px;
                border:1px solid #ddd;
                border-radius:12px;
              ">
                <strong>
                  ${escapeHtml(order.customer_name || "Customer")}
                </strong>

                <p>${escapeHtml(order.phone || order.customer_phone || "")}</p>
                <p>${escapeHtml(order.address || "")}</p>

                <div>
                  ${items.map(item => `
                    <p>
                      ${escapeHtml(item.name || "Product")}
                      — Qty:
                      ${escapeHtml(item.quantity ?? item.qty ?? 1)}
                    </p>
                  `).join("")}
                </div>

                <strong>Total: ${money(order.total)}</strong>

                <p>Status: ${escapeHtml(order.status || "New order")}</p>

                ${phone ? `
                  <a
                    href="https://wa.me/${phone}?text=${message}"
                    target="_blank"
                    rel="noopener"
                  >WhatsApp Message</a>
                ` : ""}
              </div>
            `;
          }).join("")
        : "<p>No customer orders yet.</p>";
    }

    updateDashboardStats();

  } catch (error) {
    if ($("adminOrders")) {
      $("adminOrders").textContent = error.message;
    }
  }
}

// SELLER PRODUCT APPROVALS

async function loadPendingProducts() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("products")
      .select("*")
      .eq("approval_status", "pending")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const products = data || [];
    setText("pendingCount", products.length);

    const container = $("pendingProducts");
    if (!container) return;

    container.innerHTML = products.length
      ? products.map(product => `
        <div style="
          padding:12px;
          margin-bottom:10px;
          border:1px solid #ddd;
          border-radius:12px;
        ">
          <strong>${escapeHtml(product.name)}</strong>

          <p>${money(product.price)}</p>

          ${product.image_url ? `
            <img
              src="${escapeHtml(product.image_url)}"
              alt="${escapeHtml(product.name)}"
              style="width:100%;max-width:180px;border-radius:10px;"
            >
          ` : ""}

          <p>Seller: ${escapeHtml(product.seller_id || "Unknown")}</p>

          <button
            type="button"
            data-approve="${escapeHtml(product.id)}"
          >Approve</button>

          <button
            type="button"
            data-reject="${escapeHtml(product.id)}"
          >Reject</button>
        </div>
      `).join("")
      : "<p>No pending products.</p>";

    container.querySelectorAll("[data-approve]").forEach(button => {
      button.onclick = () =>
        reviewSellerProduct(button.dataset.approve, "approved");
    });

    container.querySelectorAll("[data-reject]").forEach(button => {
      button.onclick = () =>
        reviewSellerProduct(button.dataset.reject, "rejected");
    });

  } catch (error) {
    if ($("pendingProducts")) {
      $("pendingProducts").textContent = error.message;
    }
  }
}

async function reviewSellerProduct(id, status) {
  if (!confirm(`Are you sure you want to ${status} this product?`)) {
    return;
  }

  try {
    requireDatabase();

    const { error } = await db
      .from("products")
      .update({
        approval_status: status,
        active: status === "approved"
      })
      .eq("id", id);

    if (error) throw error;

    alert(`Product ${status} successfully!`);
    await loadDashboard();

  } catch (error) {
    alert(error.message);
  }
}

// CUSTOMER MESSAGES

async function loadConversations() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("chili_conversations")
      .select("id, customer_name, customer_phone, product_name, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const conversations = data || [];

    setText("messageCount", conversations.length);
    setText("messageShortcutCount", conversations.length);

    const container = $("adminConversations");
    if (!container) return;

    container.innerHTML = conversations.length
      ? conversations.map(conversation => `
        <div style="
          padding:12px;
          margin-bottom:10px;
          border:1px solid #ddd;
          border-radius:12px;
        ">
          <strong>${escapeHtml(conversation.customer_name)}</strong>

          <p>Phone: ${escapeHtml(conversation.customer_phone)}</p>

          <p>Product: ${escapeHtml(conversation.product_name)}</p>

          <button
            type="button"
            data-open-conversation="${escapeHtml(conversation.id)}"
          >Open Conversation</button>
        </div>
      `).join("")
      : "<p>No customer messages yet.</p>";

    container.querySelectorAll("[data-open-conversation]").forEach(button => {
      button.onclick = () =>
        openConversation(button.dataset.openConversation);
    });

  } catch (error) {
    if ($("adminConversations")) {
      $("adminConversations").textContent = error.message;
    }
  }
}

// OPEN CUSTOMER CONVERSATION

async function openConversation(id) {
  try {
    requireDatabase();

    selectedConversationId = id;

    const { data: conversation, error } = await db
      .from("chili_conversations")
      .select("customer_name, customer_phone, product_name")
      .eq("id", id)
      .single();

    if (error) throw error;

    if ($("conversationChat")) {
      $("conversationChat").style.display = "block";
    }

    setText(
      "conversationTitle",
      `${conversation.customer_name} — ${conversation.product_name}`
    );

    setText("replyMessage", "Loading messages...");

    await loadConversationMessages();

    $("conversationChat")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    setText("replyMessage", error.message);
  }
}

// LOAD CONVERSATION MESSAGES

async function loadConversationMessages() {
  if (!selectedConversationId) return;

  requireDatabase();

  const { data, error } = await db
    .from("chili_messages")
    .select("sender, message, created_at")
    .eq("conversation_id", selectedConversationId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  const container = $("conversationMessages");
  if (!container) return;

  container.innerHTML = data?.length
    ? data.map(item => `
      <div style="
        max-width:85%;
        margin:10px ${item.sender === "owner"
          ? "0 0 10px auto"
          : "0 auto 10px 0"};
        padding:10px;
        border-radius:10px;
        background:${item.sender === "owner" ? "#dcecff" : "#ffffff"};
        border:1px solid #ddd;
      ">
        <strong>
          ${item.sender === "owner" ? "CHILI Owner" : "Customer"}
        </strong>

        <p style="margin:6px 0;">
          ${escapeHtml(item.message)}
        </p>

        <small>
          ${escapeHtml(new Date(item.created_at).toLocaleString())}
        </small>
      </div>
    `).join("")
    : "<p>No messages in this conversation.</p>";

  setText("replyMessage", "");
}

// OWNER REPLIES TO CUSTOMER

on("adminReplyForm", "submit", async event => {
  event.preventDefault();

  const message = $("adminReplyText").value.trim();

  if (!selectedConversationId) {
    setText("replyMessage", "Open a conversation first.");
    return;
  }

  if (!message) return;

  setText("replyMessage", "Sending reply...");

  try {
    requireDatabase();

    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      
