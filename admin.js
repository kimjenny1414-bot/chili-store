
const cfg = window.CHILI_CONFIG || {};

const db = window.supabase && cfg.supabaseUrl && cfg.supabaseAnonKey
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
  : null;

const $ = id => document.getElementById(id);

let currentProducts = [];
let selectedConversationId = null;

function showMessage(text, error = false) {
  const el = $("productMessage");
  if (!el) return;
  el.textContent = text;
  el.style.color = error ? "red" : "green";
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

function showLogin() {
  $("dashboard").classList.add("hidden");
  $("loginPanel").classList.remove("hidden");
  $("logoutBtn").classList.add("hidden");
}

function showDashboard() {
  $("loginPanel").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
  loadDashboard();
}

// OWNER LOGIN
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("loginError").textContent = "Signing in...";

  try {
    requireDatabase();

    const { data, error } = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) throw error;
    if (!data.session) throw new Error("Login was not completed.");

    $("password").value = "";
    $("loginError").textContent = "";
    showDashboard();
  } catch (error) {
    $("loginError").textContent = error.message;
  }
});

// CHECK EXISTING LOGIN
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
    $("loginError").textContent = error.message;
  }
}

// LOGOUT
$("logoutBtn").addEventListener("click", async () => {
  try {
    const { error } = await db.auth.signOut();
    if (error) throw error;

    showLogin();
    $("loginError").textContent = "You have signed out.";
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
}

// PRODUCTS
async function loadProducts() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    currentProducts = data || [];
    $("productCount").textContent = currentProducts.length;

    $("adminProducts").innerHTML = currentProducts.length
      ? currentProducts.map(product => `
        <div class="admin-product" style="padding:12px;border-bottom:1px solid #ddd;">
          ${product.image_url
            ? `<img src="${escapeHtml(product.image_url)}" style="width:75px;height:75px;object-fit:cover;border-radius:10px;">`
            : ""}
          <strong>${escapeHtml(product.name)}</strong>
          <p>${Number(product.price).toLocaleString("en-US")} د.ل</p>
          <p>Stock: ${Number(product.stock || 0)}</p>
          <button type="button" data-edit="${escapeHtml(product.id)}">Edit</button>
          <button type="button" data-delete="${escapeHtml(product.id)}">Delete</button>
        </div>
      `).join("")
      : "<p>No products yet.</p>";

    document.querySelectorAll("[data-edit]").forEach(button => {
      button.onclick = () => editProduct(button.dataset.edit);
    });

    document.querySelectorAll("[data-delete]").forEach(button => {
      button.onclick = () => deleteProduct(button.dataset.delete);
    });
  } catch (error) {
    $("adminProducts").textContent = error.message;
  }
}

// ADD OR EDIT PRODUCT
$("productForm").addEventListener("submit", async event => {
  event.preventDefault();
  showMessage("Saving product...");

  try {
    requireDatabase();

    const id = $("productId").value;
    const file = $("productImage").files[0];

    const product = {
      name: $("productName").value.trim(),
      category: $("productCategory").value,
      price: Number($("productPrice").value),
      stock: Number($("productStock").value),
      description: $("productDescription").value.trim(),
      active: true
    };

    if (!product.name || !Number.isFinite(product.price) ||
        product.price <= 0 || !Number.isInteger(product.stock) ||
        product.stock < 0) {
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

  $("formTitle").textContent = "Edit product";
  $("cancelEdit").classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetProductForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("productStock").value = 0;
  $("formTitle").textContent = "Add a product";
  $("cancelEdit").classList.add("hidden");
}

$("cancelEdit").addEventListener("click", resetProductForm);

// DELETE PRODUCT
async function deleteProduct(id) {
  if (!confirm("Delete this product?")) return;

  try {
    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    showMessage("Product deleted.");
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

    $("orderCount").textContent = (data || []).length;

    $("adminOrders").innerHTML = data?.length
      ? data.map(order => {
          let items = [];

          try {
            items = Array.isArray(order.items)
              ? order.items
              : JSON.parse(order.items || "[]");
          } catch {
            items = [];
          }

          let phone = String(order.phone || "").replace(/\D/g, "");
          if (phone.startsWith("0")) {
            phone = "218" + phone.slice(1);
          }

          const message = encodeURIComponent(
            `Hello ${order.customer_name || "Customer"}, regarding your CHILI order.`
          );

          return `
            <div class="order-item" style="padding:15px;margin-bottom:15px;border:1px solid #ddd;border-radius:12px;">
              <strong>${escapeHtml(order.customer_name || "Customer")}</strong>
              <p>${escapeHtml(order.phone || "")}</p>
              <p>${escapeHtml(order.address || "")}</p>

              ${items.map(item => `
                <p>${escapeHtml(item.name || "Product")} — Qty: ${escapeHtml(item.quantity ?? item.qty ?? 1)}</p>
              `).join("")}

              <strong>Total: ${Number(order.total || 0).toLocaleString("en-US")} د.ل</strong>
              <p>${escapeHtml(order.status || "New order")}</p>

              ${phone ? `
                <a href="https://wa.me/${phone}?text=${message}"
                   target="_blank" rel="noopener">
                   WhatsApp Message
                </a>
              ` : ""}
            </div>
          `;
        }).join("")
      : "<p>No customer orders yet.</p>";

  } catch (error) {
    $("adminOrders").textContent = error.message;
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
    $("pendingCount").textContent = products.length;

    $("pendingProducts").innerHTML = products.length
      ? products.map(product => `
        <div style="padding:12px;border-bottom:1px solid #ddd;">
          <strong>${escapeHtml(product.name)}</strong>
          <p>${Number(product.price).toLocaleString("en-US")} د.ل</p>
          ${product.image_url
            ? `<img src="${escapeHtml(product.image_url)}" width="90" alt="Product">`
            : ""}
          <p>Seller: ${escapeHtml(product.seller_id)}</p>
          <button type="button" data-approve="${escapeHtml(product.id)}">Approve</button>
          <button type="button" data-reject="${escapeHtml(product.id)}">Reject</button>
        </div>
      `).join("")
      : "<p>No pending products.</p>";

    document.querySelectorAll("[data-approve]").forEach(button => {
      button.onclick = () =>
        reviewSellerProduct(button.dataset.approve, "approved");
    });

    document.querySelectorAll("[data-reject]").forEach(button => {
      button.onclick = () =>
        reviewSellerProduct(button.dataset.reject, "rejected");
    });

  } catch (error) {
    $("pendingProducts").textContent = error.message;
  }
}

// APPROVE OR REJECT SELLER PRODUCT
async function reviewSellerProduct(id, status) {
  if (!confirm(`Are you sure you want to ${status} this product?`)) {
    return;
  }

  try {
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

// CUSTOMER MESSAGES: LOAD CONVERSATIONS
async function loadConversations() {
  try {
    requireDatabase();

    const { data, error } = await db
      .from("chili_conversations")
      .select("id, customer_name, customer_phone, product_name, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const conversations = data || [];
    $("messageCount").textContent = conversations.length;

    $("adminConversations").innerHTML = conversations.length
      ? conversations.map(conversation => `
        <div style="padding:12px;margin-bottom:10px;border:1px solid #ddd;border-radius:10px;">
          <strong>${escapeHtml(conversation.customer_name)}</strong>
          <p>Phone: ${escapeHtml(conversation.customer_phone)}</p>
          <p>Product: ${escapeHtml(conversation.product_name)}</p>
          <button type="button"
            data-open-conversation="${escapeHtml(conversation.id)}">
            Open Conversation
          </button>
        </div>
      `).join("")
      : "<p>No customer messages yet.</p>";

    document.querySelectorAll("[data-open-conversation]").forEach(button => {
      button.onclick = () =>
        openConversation(button.dataset.openConversation);
    });

  } catch (error) {
    $("adminConversations").textContent = error.message;
  }
}

// OPEN ONE CUSTOMER CONVERSATION
async function openConversation(id) {
  try {
    requireDatabase();

    selectedConversationId = id;

    const { data: conversation, error: conversationError } = await db
      .from("chili_conversations")
      .select("customer_name, customer_phone, product_name")
      .eq("id", id)
      .single();

    if (conversationError) throw conversationError;

    $("conversationChat").style.display = "block";
    $("conversationTitle").textContent =
      `${conversation.customer_name} — ${conversation.product_name}`;

    $("replyMessage").textContent = "Loading messages...";

    await loadConversationMessages();

    $("conversationChat").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    $("replyMessage").textContent = error.message;
  }
}

// LOAD MESSAGES IN THE SELECTED CONVERSATION
async function loadConversationMessages() {
  if (!selectedConversationId) return;

  const { data, error } = await db
    .from("chili_messages")
    .select("sender, message, created_at")
    .eq("conversation_id", selectedConversationId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  $("conversationMessages").innerHTML = data?.length
    ? data.map(item => `
      <div style="
        max-width:85%;
        margin:10px ${item.sender === "owner" ? "0 0 10px auto" : "0 auto 10px 0"};
        padding:10px;
        border-radius:10px;
        background:${item.sender === "owner" ? "#dcecff" : "#ffffff"};
        border:1px solid #ddd;
      ">
        <strong>${item.sender === "owner" ? "CHILI Owner" : "Customer"}</strong>
        <p style="margin:6px 0;">${escapeHtml(item.message)}</p>
        <small>${escapeHtml(new Date(item.created_at).toLocaleString())}</small>
      </div>
    `).join("")
    : "<p>No messages in this conversation.</p>";

  $("replyMessage").textContent = "";
}

// OWNER SENDS REPLY
$("adminReplyForm").addEventListener("submit", async event => {
  event.preventDefault();

  const message = $("adminReplyText").value.trim();

  if (!selectedConversationId) {
    $("replyMessage").textContent = "Open a conversation first.";
    return;
  }

  if (!message) return;

  $("replyMessage").textContent = "Sending reply...";

  try {
    requireDatabase();

    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;
    if (!sessionData.session) {
      throw new Error("Please sign in again.");
    }

    const { error } = await db
      .from("chili_messages")
      .insert({
        conversation_id: selectedConversationId,
        sender: "owner",
        message: message
      });

    if (error) throw error;

    $("adminReplyText").value = "";
    $("replyMessage").textContent = "Reply sent successfully!";

    await loadConversationMessages();
    await loadConversations();

  } catch (error) {
    $("replyMessage").textContent = error.message;
  }
});

// REFRESH BUTTONS
$("refreshBtn").addEventListener("click", loadProducts);
$("refreshOrders").addEventListener("click", loadOrders);
$("refreshPending").addEventListener("click", loadPendingProducts);
$("refreshMessages").addEventListener("click", async () => {
  await loadConversations();

  if (selectedConversationId) {
    try {
      await loadConversationMessages();
    } catch (error) {
      $("replyMessage").textContent = error.message;
    }
  }
});

// START ADMIN
checkSession();
                               
