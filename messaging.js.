
(function () {
  "use strict";

  const STORAGE_KEY = "chili_customer_threads";
  let activeToken = null;
  let pollTimer = null;

  const $ = id => document.getElementById(id);

  function getDB() {
    try {
      return typeof db !== "undefined" ? db : null;
    } catch {
      return null;
    }
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function getThreads() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveThreads(threads) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(threads));
  }

  function addThread(thread) {
    const threads = getThreads();
    threads.unshift(thread);
    saveThreads(threads);
  }

  function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  function createMessagingUI() {
    if ($("chiliMessaging")) return;

    const style = document.createElement("style");
    style.textContent = `
      #chiliMessaging{position:fixed;inset:0;z-index:99999;background:#0008;display:none;align-items:center;justify-content:center;padding:12px;font-family:Arial,sans-serif}
      #chiliMessaging .cm-box{background:white;width:100%;max-width:430px;max-height:90vh;overflow:auto;border-radius:15px;padding:18px;color:#14243a}
      #chiliMessaging input,#chiliMessaging textarea{width:100%;box-sizing:border-box;padding:12px;margin:7px 0;border:1px solid #ccd5e2;border-radius:8px;font-size:15px}
      #chiliMessaging button{cursor:pointer;border:0;border-radius:8px;padding:11px 14px;background:#126fe5;color:white;font-weight:bold}
      #chiliMessaging .cm-close{float:right;background:#eee;color:#222}
      #chiliMessaging .cm-thread{padding:10px;margin:8px 0;border:1px solid #ddd;border-radius:8px}
      #chiliMessaging .cm-message{padding:10px;margin:8px 0;border-radius:10px;background:#f0f3f8;overflow-wrap:anywhere}
      #chiliMessaging .cm-owner{background:#e2efff}
      #chiliMessaging .cm-muted{color:#667085;font-size:13px}
      #chiliMyMessages{position:fixed;right:14px;bottom:85px;z-index:9998;background:#126fe5;color:white;border:0;border-radius:25px;padding:13px 17px;font-weight:bold;box-shadow:0 3px 12px #0003}
    `;
    document.head.appendChild(style);

    const overlay = document.createElement("div");
    overlay.id = "chiliMessaging";
    overlay.innerHTML = `
      <div class="cm-box">
        <button class="cm-close" id="chiliClose">Close</button>
        <h2 id="chiliMessageTitle">CHILI Messages</h2>

        <div id="chiliNewMessage">
          <p id="chiliNewProductName"></p>
          <input id="chiliCustomerName" placeholder="Your name">
          <input id="chiliCustomerPhone" placeholder="Your phone number">
          <textarea id="chiliFirstMessage" placeholder="Write your message"></textarea>
          <button id="chiliSendFirst">Send message</button>
        </div>

        <div id="chiliThreadList" style="display:none">
          <h3>My conversations</h3>
          <div id="chiliThreadListItems"></div>
        </div>

        <div id="chiliThreadView" style="display:none">
          <button id="chiliBack">Back</button>
          <p id="chiliThreadProductName"></p>
          <div id="chiliMessages"></div>
          <textarea id="chiliReplyText" placeholder="Write a reply"></textarea>
          <button id="chiliSendReply">Send reply</button>
        </div>

        <p id="chiliMessageStatus" class="cm-muted"></p>
      </div>
    `;

    document.body.appendChild(overlay);

    const myMessages = document.createElement("button");
    myMessages.id = "chiliMyMessages";
    myMessages.textContent = "My Messages";
    document.body.appendChild(myMessages);

    $("chiliClose").onclick = closeMessaging;
    myMessages.onclick = openMyMessages;
    $("chiliBack").onclick = openMyMessages;
    $("chiliSendFirst").onclick = sendFirstMessage;
    $("chiliSendReply").onclick = sendReply;
  }

  function showMessaging() {
    createMessagingUI();
    $("chiliMessaging").style.display = "flex";
  }

  function closeMessaging() {
    stopPolling();
    if ($("chiliMessaging")) $("chiliMessaging").style.display = "none";
  }

  function status(message) {
    $("chiliMessageStatus").textContent = message || "";
  }

  function showNewMessage(productName) {
    showMessaging();
    stopPolling();
    activeToken = null;

    $("chiliNewMessage").style.display = "block";
    $("chiliThreadList").style.display = "none";
    $("chiliThreadView").style.display = "none";
    $("chiliMessageTitle").textContent = "Message about this product";
    $("chiliNewProductName").textContent = "Product: " + productName;
    $("chiliFirstMessage").value = "";
    status("");
  }

  async function sendFirstMessage() {
    const client = getDB();
    if (!client) return status("Store connection is not ready.");

    const name = $("chiliCustomerName").value.trim();
    const phone = $("chiliCustomerPhone").value.trim();
    const message = $("chiliFirstMessage").value.trim();
    const product = $("chiliNewProductName").textContent.replace("Product: ", "");

    if (!name || !phone || !message) {
      return status("Please enter your name, phone number and message.");
    }

    $("chiliSendFirst").disabled = true;
    status("Sending...");

    try {
      const { data, error } = await client.rpc("chili_send_message", {
        p_name: name,
        p_phone: phone,
        p_product: product,
        p_message: message
      });

      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.access_token || !result?.conversation_id) {
        throw new Error("The conversation could not be created.");
      }

      addThread({
        token: result.access_token,
        id: result.conversation_id,
        product: product,
        name: name
      });

      $("chiliNewMessage").style.display = "none";
      status("Message sent successfully.");
      await openThread(result.access_token);
    } catch (error) {
      status(error.message || "Could not send message.");
    } finally {
      $("chiliSendFirst").disabled = false;
    }
  }

  function openMyMessages() {
    showMessaging();
    stopPolling();
    activeToken = null;

    $("chiliNewMessage").style.display = "none";
    $("chiliThreadView").style.display = "none";
    $("chiliThreadList").style.display = "block";
    $("chiliMessageTitle").textContent = "My Messages";
    status("");

    const threads = getThreads();
    const list = $("chiliThreadListItems");

    if (!threads.length) {
      list.innerHTML = '<p class="cm-muted">You have no conversations yet.</p>';
      return;
    }

    list.innerHTML = threads.map((thread, index) => `
      <div class="cm-thread">
        <strong>${escapeHTML(thread.product || "Product")}</strong>
        <br><span class="cm-muted">${escapeHTML(thread.name || "Customer")}</span>
        <br><button data-thread-index="${index}">Open conversation</button>
      </div>
    `).join("");

    list.querySelectorAll("[data-thread-index]").forEach(button => {
      button.onclick = () => {
        const thread = getThreads()[Number(button.dataset.threadIndex)];
        if (thread) openThread(thread.token);
      };
    });
  }

  async function openThread(token) {
    stopPolling();
    activeToken = token;

    const thread = getThreads().find(item => item.token === token);

    $("chiliNewMessage").style.display = "none";
    $("chiliThreadList").style.display = "none";
    $("chiliThreadView").style.display = "block";
    $("chiliMessageTitle").textContent = "Conversation";
    $("chiliThreadProductName").textContent =
      "Product: " + (thread?.product || "");
    status("");

    await loadMessages();

    pollTimer = setInterval(() => {
      if (activeToken === token) loadMessages();
    }, 10000);
  }

  async function loadMessages() {
    const client = getDB();
    const token = activeToken;
    if (!client || !token) return;

    try {
      const { data, error } = await client.rpc(
        "chili_get_customer_messages",
        { p_token: token }
      );

      if (error) throw error;
      if (activeToken !== token) return;

      $("chiliMessages").innerHTML = (data || []).map(message => `
        <div class="cm-message ${message.sender === "owner" ? "cm-owner" : ""}">
          <strong>${message.sender === "owner" ? "CHILI" : "You"}</strong>
          <p>${escapeHTML(message.message)}</p>
          <span class="cm-muted">${escapeHTML(
            message.created_at ? new Date(message.created_at).toLocaleString() : ""
          )}</span>
        </div>
      `).join("") || '<p class="cm-muted">No messages yet.</p>';
    } catch (error) {
      status(error.message || "Could not load messages.");
    }
  }

  async function sendReply() {
    const client = getDB();
    const message = $("chiliReplyText").value.trim();

    if (!client || !activeToken) return status("Conversation not available.");
    if (!message) return status("Write a message first.");

    $("chiliSendReply").disabled = true;
    status("Sending...");

    try {
      const { error } = await client.rpc("chili_customer_reply", {
        p_token: activeToken,
        p_message: message
      });

      if (error) throw error;

      $("chiliReplyText").value = "";
      status("Reply sent.");
      await loadMessages();
    } catch (error) {
      status(error.message || "Could not send reply.");
    } finally {
      $("chiliSendReply").disabled = false;
    }
  }

  function addProductMessageButtons() {
    const products = $("products");
    if (!products) return;

    products.querySelectorAll(".product").forEach(card => {
      if (card.querySelector(".chili-message-product")) return;

      const info = card.querySelector(".product-info");
      const name = card.querySelector("h3")?.textContent?.trim() || "Product";
      if (!info) return;

      const button = document.createElement("button");
      button.className = "chili-message-product";
      button.textContent = "Message about this product";
      button.style.cssText =
        "margin-top:9px;width:100%;padding:10px;border:0;border-radius:8px;background:#14243a;color:white;cursor:pointer";

      button.onclick = () => showNewMessage(name);
      info.appendChild(button);
    });
  }

  function start() {
    createMessagingUI();
    addProductMessageButtons();

    const products = $("products");
    if (products) {
      new MutationObserver(addProductMessageButtons).observe(products, {
        childList: true,
        subtree: true
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();

