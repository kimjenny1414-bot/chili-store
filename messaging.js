
(function () {
  "use strict";

  const STORAGE_KEY = "chili_customer_threads";
  let activeToken = null;
  let pollTimer = null;

  const $ = id => document.getElementById(id);

  const translations = {
    en: {
      myMessages:"My Messages", close:"Close", title:"CHILI Messages",
      newTitle:"Message about this product", name:"Your name",
      phone:"Your phone number", write:"Write your message",
      send:"Send message", conversations:"My conversations",
      noConversations:"You have no conversations yet.",
      open:"Open conversation", back:"Back", reply:"Send reply",
      sending:"Sending...", sent:"Message sent successfully.",
      replySent:"Reply sent.", enterDetails:"Please enter your name, phone number and message.",
      writeFirst:"Write a message first.", unavailable:"Conversation not available.",
      noMessages:"No messages yet.", product:"Product",
      connection:"Store connection is not ready.",
      loadError:"Could not load messages.", sendError:"Could not send message."
    },
    ar: {
      myMessages:"رسائلي", close:"إغلاق", title:"رسائل CHILI",
      newTitle:"رسالة حول هذا المنتج", name:"اسمك",
      phone:"رقم هاتفك", write:"اكتب رسالتك",
      send:"إرسال الرسالة", conversations:"محادثاتي",
      noConversations:"ليس لديك محادثات بعد.",
      open:"فتح المحادثة", back:"رجوع", reply:"إرسال الرد",
      sending:"جارٍ الإرسال...", sent:"تم إرسال الرسالة بنجاح.",
      replySent:"تم إرسال الرد.", enterDetails:"يرجى إدخال الاسم ورقم الهاتف والرسالة.",
      writeFirst:"اكتب رسالة أولاً.", unavailable:"المحادثة غير متاحة.",
      noMessages:"لا توجد رسائل بعد.", product:"المنتج",
      connection:"اتصال المتجر غير جاهز.",
      loadError:"تعذر تحميل الرسائل.", sendError:"تعذر إرسال الرسالة."
    },
    fr: {
      myMessages:"Mes messages", close:"Fermer", title:"Messages CHILI",
      newTitle:"Message concernant ce produit", name:"Votre nom",
      phone:"Votre numéro de téléphone", write:"Écrivez votre message",
      send:"Envoyer le message", conversations:"Mes conversations",
      noConversations:"Vous n'avez pas encore de conversations.",
      open:"Ouvrir la conversation", back:"Retour", reply:"Envoyer la réponse",
      sending:"Envoi...", sent:"Message envoyé avec succès.",
      replySent:"Réponse envoyée.", enterDetails:"Veuillez saisir votre nom, téléphone et message.",
      writeFirst:"Écrivez d'abord un message.", unavailable:"Conversation indisponible.",
      noMessages:"Aucun message pour le moment.", product:"Produit",
      connection:"Connexion à la boutique indisponible.",
      loadError:"Impossible de charger les messages.", sendError:"Impossible d'envoyer le message."
    },
    tr: {
      myMessages:"Mesajlarım", close:"Kapat", title:"CHILI Mesajları",
      newTitle:"Bu ürün hakkında mesaj", name:"Adınız",
      phone:"Telefon numaranız", write:"Mesajınızı yazın",
      send:"Mesaj gönder", conversations:"Konuşmalarım",
      noConversations:"Henüz konuşmanız yok.",
      open:"Konuşmayı aç", back:"Geri", reply:"Yanıt gönder",
      sending:"Gönderiliyor...", sent:"Mesaj başarıyla gönderildi.",
      replySent:"Yanıt gönderildi.", enterDetails:"Lütfen adınızı, telefonunuzu ve mesajınızı girin.",
      writeFirst:"Önce bir mesaj yazın.", unavailable:"Konuşma mevcut değil.",
      noMessages:"Henüz mesaj yok.", product:"Ürün",
      connection:"Mağaza bağlantısı hazır değil.",
      loadError:"Mesajlar yüklenemedi.", sendError:"Mesaj gönderilemedi."
    },
    zh: {
      myMessages:"我的消息", close:"关闭", title:"CHILI 消息",
      newTitle:"咨询此商品", name:"您的姓名",
      phone:"您的电话号码", write:"请输入您的消息",
      send:"发送消息", conversations:"我的对话",
      noConversations:"您还没有对话。",
      open:"打开对话", back:"返回", reply:"发送回复",
      sending:"正在发送...", sent:"消息发送成功。",
      replySent:"回复已发送。", enterDetails:"请输入姓名、电话号码和消息。",
      writeFirst:"请先输入消息。", unavailable:"对话不可用。",
      noMessages:"暂无消息。", product:"商品",
      connection:"商店连接尚未准备好。",
      loadError:"无法加载消息。", sendError:"无法发送消息。"
    }
  };

  function getLanguage() {
    const selected = localStorage.getItem("chili-language") ||
      localStorage.getItem("language") ||
      document.documentElement.lang ||
      "en";
    return String(selected).toLowerCase().split("-")[0];
  }

  function t(key) {
    const lang = getLanguage();
    return (translations[lang] || translations.en)[key] || translations.en[key] || key;
  }

  function getDB() {
    try {
      return window.db || (typeof db !== "undefined" ? db : null);
    } catch {
      return null;
    }
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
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
        <button class="cm-close" id="chiliClose"></button>
        <h2 id="chiliMessageTitle"></h2>
        <div id="chiliNewMessage">
          <p id="chiliNewProductName"></p>
          <input id="chiliCustomerName">
          <input id="chiliCustomerPhone">
          <textarea id="chiliFirstMessage"></textarea>
          <button id="chiliSendFirst"></button>
        </div>
        <div id="chiliThreadList" style="display:none">
          <h3 id="chiliConversationHeading"></h3>
          <div id="chiliThreadListItems"></div>
        </div>
        <div id="chiliThreadView" style="display:none">
          <button id="chiliBack"></button>
          <p id="chiliThreadProductName"></p>
          <div id="chiliMessages"></div>
          <textarea id="chiliReplyText"></textarea>
          <button id="chiliSendReply"></button>
        </div>
        <p id="chiliMessageStatus" class="cm-muted"></p>
      </div>
    `;
    document.body.appendChild(overlay);

    const myMessages = document.createElement("button");
    myMessages.id = "chiliMyMessages";
    document.body.appendChild(myMessages);

    $("chiliClose").onclick = closeMessaging;
    myMessages.onclick = openMyMessages;
    $("chiliBack").onclick = openMyMessages;
    $("chiliSendFirst").onclick = sendFirstMessage;
    $("chiliSendReply").onclick = sendReply;

    applyTranslations();
  }

  function applyTranslations() {
    if (!$("chiliMessaging")) return;
    $("chiliMyMessages").textContent = t("myMessages");
    $("chiliClose").textContent = t("close");
    $("chiliMessageTitle").textContent = t("title");
    $("chiliCustomerName").placeholder = t("name");
    $("chiliCustomerPhone").placeholder = t("phone");
    $("chiliFirstMessage").placeholder = t("write");
    $("chiliSendFirst").textContent = t("send");
    $("chiliConversationHeading").textContent = t("conversations");
    $("chiliBack").textContent = t("back");
    $("chiliReplyText").placeholder = t("write");
    $("chiliSendReply").textContent = t("reply");
    document.querySelectorAll(".chili-message-product").forEach(button => {
      button.textContent = t("newTitle");
    });
  }

  function showMessaging() {
    createMessagingUI();
    applyTranslations();
    $("chiliMessaging").style.display = "flex";
    $("chiliMessaging").dir = getLanguage() === "ar" ? "rtl" : "ltr";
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
    $("chiliMessageTitle").textContent = t("newTitle");
    $("chiliNewProductName").textContent = t("product") + ": " + productName;
    $("chiliFirstMessage").value = "";
    status("");
  }

  async function sendFirstMessage() {
    const client = getDB();
    if (!client) return status(t("connection"));

    const name = $("chiliCustomerName").value.trim();
    const phone = $("chiliCustomerPhone").value.trim();
    const message = $("chiliFirstMessage").value.trim();
    const product = $("chiliNewProductName").textContent.replace(/^.*?:\s*/, "");

    if (!name || !phone || !message) return status(t("enterDetails"));

    $("chiliSendFirst").disabled = true;
    status(t("sending"));

    try {
      const { data, error } = await client.rpc("chili_send_message", {
        p_name:name, p_phone:phone, p_product:product, p_message:message
      });
      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.access_token || !result?.conversation_id) {
        throw new Error(t("sendError"));
      }

      addThread({
        token:result.access_token,
        id:result.conversation_id,
        product:product,
        name:name
      });

      $("chiliNewMessage").style.display = "none";
      status(t("sent"));
      await openThread(result.access_token);
    } catch (error) {
      status(error.message || t("sendError"));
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
    $("chiliMessageTitle").textContent = t("myMessages");
    $("chiliConversationHeading").textContent = t("conversations");
    status("");

    const threads = getThreads();
    const list = $("chiliThreadListItems");

    if (!threads.length) {
      list.innerHTML = '<p class="cm-muted">' + escapeHTML(t("noConversations")) + '</p>';
      return;
    }

    list.innerHTML = threads.map((thread, index) => `
      <div class="cm-thread">
        <strong>${escapeHTML(thread.product || t("product"))}</strong>
        <br><span class="cm-muted">${escapeHTML(thread.name || "Customer")}</span>
        <br><button data-thread-index="${index}">${escapeHTML(t("open"))}</button>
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
    $("chiliMessageTitle").textContent = t("title");
    $("chiliThreadProductName").textContent = t("product") + ": " + (thread?.product || "");
    $("chiliSendReply").textContent = t("reply");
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
        "chili_get_customer_messages", { p_token:token }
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
      `).join("") || '<p class="cm-muted">' + escapeHTML(t("noMessages")) + '</p>';
    } catch (error) {
      status(error.message || t("loadError"));
    }
  }

  async function sendReply() {
    const client = getDB();
    const message = $("chiliReplyText").value.trim();
    if (!client || !activeToken) return status(t("unavailable"));
    if (!message) return status(t("writeFirst"));

    $("chiliSendReply").disabled = true;
    status(t("sending"));

    try {
      const { error } = await client.rpc("chili_customer_reply", {
        p_token:activeToken, p_message:message
      });
      if (error) throw error;
      $("chiliReplyText").value = "";
      status(t("replySent"));
      await loadMessages();
    } catch (error) {
      status(error.message || t("sendError"));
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
      button.textContent = t("newTitle");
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
        childList:true, subtree:true
      });
    }

    window.addEventListener("storage", applyTranslations);
    window.addEventListener("languagechange", applyTranslations);

    setInterval(() => {
      applyTranslations();
      addProductMessageButtons();
    }, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
      
