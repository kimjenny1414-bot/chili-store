yes
const cfg = window.CHILI_CONFIG || {};
const configured = cfg.supabaseUrl?.startsWith("https://") &&
  cfg.supabaseAnonKey &&
  !cfg.supabaseAnonKey.includes("YOUR_");

const db = configured && window.supabase
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
  : null;

const $ = id => document.getElementById(id);

let currentProducts = [];

function message(text, error = false) {
  $("productMessage").textContent = text;
  $("productMessage").style.color = error ? "red" : "green";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  }[c]));
}

function requireDb() {
  if (!db) throw new Error("Supabase is not configured. Check config.js.");
}

function showDashboard() {
  $("loginPanel").classList.add("hidden");
  $("dashboard").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
  loadDashboard();
}

async function checkSession() {
  if (!db) return;

  const { data, error } = await db.auth.getSession();

  if (error) {
    $("loginError").textContent = error.message;
    return;
  }

  if (data.session) showDashboard();
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("loginError").textContent = "";

  try {
    requireDb();

    const { data, error } = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) throw error;
    if (!data.session) throw new Error("Sign in was not completed.");

    showDashboard();
  } catch (error) {
    $("loginError").textContent = error.message;
  }
});

$("logoutBtn").onclick = async () => {
  if (!db) return;

  const { error } = await db.auth.signOut();
  if (error) {
    alert(error.message);
    return;
  }

  $("dashboard").classList.add("hidden");
  $("loginPanel").classList.remove("hidden");
  $("logoutBtn").classList.add("hidden");
};

async function loadDashboard() {
  try {
    requireDb();
    await Promise.all([
  loadProducts(),
  loadOrders(),
  loadPendingProducts()
]);
  } catch (error) {
    message(error.message, true);
  }
}

async function loadProducts() {
  const { data, error } = await db
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  currentProducts = data || [];
  $("productCount").textContent = currentProducts.length;

    $("adminProducts").innerHTML = currentProducts.length
    ? currentProducts.map(p => `
      <div class="admin-product" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        ${p.image_url
          ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" style="width:75px;height:75px;object-fit:cover;border-radius:10px;">`
          : `<div style="width:75px;height:75px;background:#eee;border-radius:10px;display:grid;place-items:center;">🛍️</div>`}
        <strong>${escapeHtml(p.name)}</strong>
        <span>${Number(p.price).toLocaleString("en-US")} د.ل</span>
        <span>Stock: ${Number(p.stock || 0)}</span>
        <button type="button" data-edit="${escapeHtml(p.id)}">Edit</button>
        <button type="button" data-delete="${escapeHtml(p.id)}">Delete</button>
      </div>
    `).join("")
    : "<p>No products yet.</p>";

  document.querySelectorAll("[data-edit]").forEach(button => {
    button.onclick = () => editProduct(button.dataset.edit);
  });

  document.querySelectorAll("[data-delete]").forEach(button => {
    button.onclick = () => deleteProduct(button.dataset.delete);
  });
}

function editProduct(id) {
  const p = currentProducts.find(item => String(item.id) === String(id));
  if (!p) return;

  $("productId").value = p.id;
  $("productName").value = p.name || "";
  $("productCategory").value = p.category || "Other";
  $("productPrice").value = p.price || "";
  $("productStock").value = p.stock || 0;
  $("productDescription").value = p.description || "";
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

$("cancelEdit").onclick = resetProductForm;

$("productForm").addEventListener("submit", async event => {
  event.preventDefault();
  message("Saving product...");

  try {
    requireDb();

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
      throw new Error("Please enter a valid name, price and stock quantity.");
    }

    if (file) {
      if (!file.type.startsWith("image/")) {
        throw new Error("Please select an image file.");
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image must be smaller than 5 MB.");
      }

      const extension = file.name.split(".").pop().toLowerCase();
      const path = `${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await db.storage
        .from("products")
        .upload(path, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: imageData } = db.storage
        .from("products")
        .getPublicUrl(path);

      product.image_url = imageData.publicUrl;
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
    message("Product saved successfully!");
    await loadProducts();
  } catch (error) {
    message(error.message, true);
  }
});

async function deleteProduct(id) {
  if (!confirm("Are you sure you want to delete this product?")) return;

  try {
    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) throw error;

    message("Product deleted.");
    await loadProducts();
  } catch (error) {
    message(error.message, true);
  }
}


async function loadOrders() {
  const { data, error } = await db
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  $("orderCount").textContent = (data || []).length;

  $("adminOrders").innerHTML = data?.length
    ? data.map(order => {
        const items = Array.isArray(order.items)
          ? order.items
          : JSON.parse(order.items || "[]");

        let phone = String(order.phone || "").replace(/\D/g, "");
        if (phone.startsWith("0")) phone = "218" + phone.slice(1);

        const messageText = encodeURIComponent(
          `Hello ${order.customer_name || "Customer"}, regarding your CHILI order.`
        );

        return `
          <div class="order-item" style="padding:15px;margin-bottom:15px;border:1px solid #ddd;border-radius:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <div>
                <strong>${escapeHtml(order.customer_name || "Customer")}</strong>
                <p>${escapeHtml(order.phone || "")}</p>
                <p>${escapeHtml(order.address || "")}</p>
              </div>
              ${phone ? `<a href="https://wa.me/${phone}?text=${messageText}" target="_blank" rel="noopener" style="background:#168b50;color:white;padding:11px 16px;border-radius:8px;text-decoration:none;">WhatsApp Message</a>` : ""}
            </div>

            <div style="display:flex;gap:10px;overflow-x:auto;padding:12px 0;">
              ${items.map(item => {
                const product = currentProducts.find(p =>
                  String(p.id) === String(item.product_id || item.id) ||
                  p.name === item.name
                );
                const picture = item.image_url || product?.image_url || "";

                return `
                  <div style="display:flex;align-items:center;gap:10px;min-width:190px;padding:10px;border:1px solid #ddd;border-radius:10px;">
                    ${picture
                      ? `<img src="${escapeHtml(picture)}" style="width:65px;height:65px;object-fit:cover;border-radius:8px;">`
                      : `<div style="width:65px;height:65px;background:#eee;display:grid;place-items:center;">🛍️</div>`}
                    <div>
                      <strong>${escapeHtml(item.name || product?.name || "Product")}</strong>
                      <p>Qty: ${escapeHtml(item.quantity ?? item.qty ?? 1)}</p>
                      <small>${Number(item.price || 0).toLocaleString("en-US")} د.ل</small>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>

            <strong>Total: ${Number(order.total || 0).toLocaleString("en-US")} د.ل</strong>
            <p>${escapeHtml(order.status || "New order")}</p>
          </div>
        `;
      }).join("")
    : "<p>No customer orders yet.</p>";
}async function loadPendingProducts() {
  const { data, error } = await db
    .from("products")
    .select("*")
    .eq("approval_status", "pending")
    .order("created_at", { ascending: false });

  if (error) throw error;

  const products = data || [];
  $("pendingCount").textContent = products.length;

  $("pendingProducts").innerHTML = products.length
    ? products.map(p => `
      <div style="padding:12px;border-bottom:1px solid #ddd;">
        <strong>${escapeHtml(p.name)}</strong>
        <p>${Number(p.price).toLocaleString("en-US")} د.ل</p>
        ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" width="90">` : ""}
        <p>Seller: ${escapeHtml(p.seller_id)}</p>
        <button data-approve="${escapeHtml(p.id)}">Approve</button>
        <button data-reject="${escapeHtml(p.id)}">Reject</button>
      </div>
    `).join("")
    : "<p>No pending products.</p>";

  document.querySelectorAll("[data-approve]").forEach(button => {
    button.onclick = () => reviewSellerProduct(button.dataset.approve, "approved");
  });

  document.querySelectorAll("[data-reject]").forEach(button => {
    button.onclick = () => reviewSellerProduct(button.dataset.reject, "rejected");
  });
}

async function reviewSellerProduct(id, status) {
  if (!confirm("Are you sure?")) return;

  const { error } = await db
    .from("products")
    .update({
      approval_status: status,
      active: status === "approved"
    })
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  alert("Product " + status + " successfully!");
  await loadDashboard();
}checkSession();
