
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
 
