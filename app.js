
const seedProducts=[
 {id:"demo-1",name:"Wireless headphones",category:"Electronics",price:85,emoji:"🎧",description:"Everyday wireless sound"},
 {id:"demo-2",name:"Classic wristwatch",category:"Fashion",price:120,emoji:"⌚",description:"A clean, timeless style"},
 {id:"demo-3",name:"Skincare set",category:"Beauty",price:65,emoji:"🧴",description:"A simple daily care set"},
 {id:"demo-4",name:"Smartphone",category:"Electronics",price:950,emoji:"📱",description:"A sample product listing"},
 {id:"demo-5",name:"Everyday sneakers",category:"Fashion",price:180,emoji:"👟",description:"Comfort for every day"},
 {id:"demo-6",name:"Travel backpack",category:"Accessories",price:110,emoji:"🎒",description:"Room for your essentials"}
];

const money=n=>`${Number(n).toLocaleString("en-US")} د.ل`;
const $=id=>document.getElementById(id);
const cfg=window.CHILI_CONFIG||{};
const configured=cfg.supabaseUrl?.startsWith("https://")&&cfg.supabaseAnonKey&&!cfg.supabaseAnonKey.includes("YOUR_");
const db=configured&&window.supabase?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
window.db = db;

let products=seedProducts, cart=JSON.parse(localStorage.getItem("chili-cart")||"{}"), activeCategory="All";
const categories=[
 ["All","✨"],
 ["Fashion","👕"],
 ["Electronics","📱"],
 ["Beauty","🧴"],
 ["Accessories","🎒"]
];

function saveCart(){localStorage.setItem("chili-cart",JSON.stringify(cart))}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}

function renderCategories(){
 $("categories").innerHTML=categories.map(([name,icon])=>`<button class="category ${activeCategory===name?"selected":""}" data-category="${name}"><span>${icon}</span>${name}</button>`).join("");
 document.querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>{
  activeCategory=b.dataset.category;
  renderCategories();
  renderProducts();
 });
}

function renderProducts(){
 const q=$("searchInput").value.trim().toLowerCase();
 const list=products.filter(p=>(activeCategory==="All"||p.category===activeCategory)&&(`${p.name} ${p.category}`.toLowerCase().includes(q)));
 $("productTotal").textContent=`${list.length} items`;
 $("emptyState").classList.toggle("hidden",list.length>0);
 $("products").innerHTML=list.map(p=>`<article class="product"><div class="product-art">${p.image_url?`<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" style="width:100%;height:100%;object-fit:cover">`:escapeHtml(p.emoji||"🛍️")}</div><div class="product-info"><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description||p.category)}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add" data-add="${escapeHtml(p.id)}">Add +</button></div></div></article>`).join("");
 document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{
  const id=b.dataset.add;
  cart[id]=(cart[id]||0)+1;
  saveCart();
  renderCartCount();
  b.textContent="Added ✓";
  setTimeout(()=>b.textContent="Add +",900);
 });
}

function renderCartCount(){
 $("cartCount").textContent=Object.values(cart).reduce((a,b)=>a+b,0);
}

function cartEntries(){
 return Object.entries(cart).filter(([,qty])=>qty>0).map(([id,qty])=>({product:products.find(p=>p.id==id),qty})).filter(x=>x.product);
}

function renderCart(){
 const entries=cartEntries();
 $("cartItems").innerHTML=entries.length?entries.map(({product:p,qty})=>`<div class="cart-row"><div><strong>${escapeHtml(p.name)}</strong><small>${money(p.price)} each</small></div><div class="qty"><button data-minus="${p.id}">−</button>${qty}<button data-plus="${p.id}">+</button></div></div>`).join(""):"<p class='muted'>Your cart is empty.</p>";
 $("cartTotal").textContent=money(entries.reduce((s,x)=>s+x.product.price*x.qty,0));
 document.querySelectorAll("[data-minus]").forEach(b=>b.onclick=()=>changeQty(b.dataset.minus,-1));
 document.querySelectorAll("[data-plus]").forEach(b=>b.onclick=()=>changeQty(b.dataset.plus,1));
 renderCartCount();
}

function changeQty(id,delta){
 cart[id]=(cart[id]||0)+delta;
 if(cart[id]<=0)delete cart[id];
 saveCart();
 renderCart();
}

function openCart(){
 $("cartDialog").showModal();
 renderCart();
}

async function loadProducts(){
 if(!db){renderProducts();return}
 const {data,error}=await db.from("products").select("id,name,description,category,price,image_url,emoji,stock,active").eq("active",true).order("created_at",{ascending:false});
 if(error){console.error(error);return}
 products=data||[];
 renderProducts();
}

$("searchInput").addEventListener("input",renderProducts);
$("cartBtn").onclick=openCart;
$("navCart").onclick=openCart;
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());


$("checkoutForm").onsubmit = async (e) => {
 e.preventDefault();
 const form = e.currentTarget;
 const entries = cartEntries();

 if (!entries.length) {
  alert("Your cart is empty.");
  return;
 }

 if (!db) {
  alert("Connection problem. Please try again later.");
  return;
 }

 try {
  const fd = new FormData(form);
  const payload = entries.map(x => ({
   product_id: x.product.id,
   quantity: x.qty
  }));

  const { error } = await db.rpc("create_chili_order", {
   p_customer_name: fd.get("customer"),
   p_phone: fd.get("phone"),
   p_address: fd.get("address"),
   p_items: payload
  });

  if (error) throw error;

  cart = {};
  saveCart();
  form.reset();
  $("cartDialog").close();
  renderCart();
  $("successDialog").showModal();
  renderCartCount();

 } catch (error) {
  console.error(error);
  alert("Order error: " + (error.message || "Please try again."));
 }
};

$("year").textContent=new Date().getFullYear();
renderCategories();
renderProducts();
renderCartCount();
loadProducts();

let installPrompt;
window.addEventListener("beforeinstallprompt",e=>{
 e.preventDefault();
 installPrompt=e;
 $("installBtn").classList.remove("hidden");
});
$("installBtn").onclick=async()=>{
 if(!installPrompt)return;
 installPrompt.prompt();
 await installPrompt.userChoice;
 installPrompt=null;
 $("installBtn").classList.add("hidden");
};

if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
 window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.error));
}const chiliTranslations = {
 en: {
  welcome:"WELCOME TO CHILI", title:"Shop what you love.",
  subtitle:"Discover great finds at great prices.",
  search:"Search products...", categories:"Categories",
  featured:"Featured products", items:"items",
  empty:"No products found. Try another search.",
  about:"Shopping made simple.",
  aboutText:"Browse products, add your favourites to the cart, and send your order to the store.",
  home:"Home", shop:"Shop", cart:"Cart",
  aboutNav:"About", yourCart:"Your cart", total:"Total",
  delivery:"Delivery details", name:"Your name",
  phone:"Phone number", address:"Delivery address",
  placeOrder:"Place order", secure:"Your order will be sent securely to CHILI.",
  emptyCart:"Your cart is empty.", add:"Add +", added:"Added ✓",
  thank:"Thank you!", received:"Your order has been received. Thank you for shopping with CHILI!",
  continue:"Continue shopping", install:"Install app",
  emptyAlert:"Your cart is empty.",
  connection:"Connection problem. Please try again later."
 },
 ar: {
  welcome:"مرحباً بكم في CHILI", title:"تسوّق ما تحب.",
  subtitle:"اكتشف منتجات رائعة بأسعار رائعة.",
  search:"ابحث عن المنتجات...", categories:"الفئات",
  featured:"المنتجات المميزة", items:"منتجات",
  empty:"لم يتم العثور على منتجات.",
  about:"التسوق أصبح سهلاً.",
  aboutText:"تصفح المنتجات وأضف مفضلاتك إلى السلة وأرسل طلبك إلى المتجر.",
  home:"الرئيسية", shop:"تسوق", cart:"السلة",
  aboutNav:"حول", yourCart:"سلة التسوق", total:"الإجمالي",
  delivery:"بيانات التوصيل", name:"اسمك",
  phone:"رقم الهاتف", address:"عنوان التوصيل",
  placeOrder:"تأكيد الطلب", secure:"سيتم إرسال طلبك بأمان إلى CHILI.",
  emptyCart:"سلة التسوق فارغة.", add:"أضف +", added:"تمت الإضافة ✓",
  thank:"شكراً لك!", received:"تم استلام طلبك. شكراً لتسوقك مع CHILI!",
  continue:"متابعة التسوق", install:"تثبيت التطبيق",
  emptyAlert:"سلة التسوق فارغة.",
  connection:"مشكلة في الاتصال. حاول مرة أخرى."
 },
 fr: {
  welcome:"BIENVENUE CHEZ CHILI", title:"Achetez ce que vous aimez.",
  subtitle:"Découvrez de belles trouvailles à petits prix.",
  search:"Rechercher des produits...", categories:"Catégories",
  featured:"Produits vedettes", items:"articles",
  empty:"Aucun produit trouvé.",
  about:"Le shopping en toute simplicité.",
  aboutText:"Parcourez les produits, ajoutez vos favoris au panier et envoyez votre commande.",
  home:"Accueil", shop:"Boutique", cart:"Panier",
  aboutNav:"À propos", yourCart:"Votre panier", total:"Total",
  delivery:"Informations de livraison", name:"Votre nom",
  phone:"Numéro de téléphone", address:"Adresse de livraison",
  placeOrder:"Commander", secure:"Votre commande sera envoyée en toute sécurité à CHILI.",
  emptyCart:"Votre panier est vide.", add:"Ajouter +", added:"Ajouté ✓",
  thank:"Merci !", received:"Votre commande a été reçue. Merci de votre visite !",
  continue:"Continuer vos achats", install:"Installer l'application",
  emptyAlert:"Votre panier est vide.",
  connection:"Problème de connexion. Veuillez réessayer."
 },
 tr: {
  welcome:"CHILI'YE HOŞ GELDİNİZ", title:"Sevdiğiniz şeyleri satın alın.",
  subtitle:"Harika ürünleri harika fiyatlarla keşfedin.",
  search:"Ürün ara...", categories:"Kategoriler",
  featured:"Öne çıkan ürünler", items:"ürün",
  empty:"Ürün bulunamadı.",
  about:"Alışveriş artık çok kolay.",
  aboutText:"Ürünlere göz atın, favorilerinizi sepete ekleyin ve siparişinizi gönderin.",
  home:"Ana sayfa", shop:"Mağaza", cart:"Sepet",
  aboutNav:"Hakkında", yourCart:"Sepetiniz", total:"Toplam",
  delivery:"Teslimat bilgileri", name:"Adınız",
  phone:"Telefon numarası", address:"Teslimat adresi",
  placeOrder:"Sipariş ver", secure:"Siparişiniz CHILI'ye güvenli şekilde gönderilecek.",
  emptyCart:"Sepetiniz boş.", add:"Ekle +", added:"Eklendi ✓",
  thank:"Teşekkürler!", received:"Siparişiniz alındı. CHILI'yi tercih ettiğiniz için teşekkürler!",
  continue:"Alışverişe devam et", install:"Uygulamayı yükle",
  emptyAlert:"Sepetiniz boş.",
  connection:"Bağlantı sorunu. Lütfen tekrar deneyin."
 },
 zh: {
  welcome:"欢迎来到 CHILI", title:"购买您喜欢的商品。",
  subtitle:"发现优质商品和优惠价格。",
  search:"搜索商品...", categories:"商品分类",
  featured:"精选商品", items:"件商品",
  empty:"没有找到商品。",
  about:"让购物更简单。",
  aboutText:"浏览商品，将喜欢的商品加入购物车并发送订单。",
  home:"首页", shop:"商店", cart:"购物车",
  aboutNav:"关于", yourCart:"您的购物车", total:"总计",
  delivery:"配送信息", name:"您的姓名",
  phone:"电话号码", address:"配送地址",
  placeOrder:"提交订单", secure:"您的订单将安全发送至 CHILI。",
  emptyCart:"购物车为空。", add:"添加 +", added:"已添加 ✓",
  thank:"谢谢！", received:"您的订单已收到。感谢您选择 CHILI！",
  continue:"继续购物", install:"安装应用",
  emptyAlert:"购物车为空。",
  connection:"连接问题，请稍后重试。"
 }
};

let chiliLanguage = localStorage.getItem("chili-language") || "en";

function chiliApplyLanguage() {
 const t = chiliTranslations[chiliLanguage] || chiliTranslations.en;
 const ids = {
  "WELCOME TO CHILI":"welcome"
 };
 document.documentElement.lang = chiliLanguage;
 document.documentElement.dir = chiliLanguage === "ar" ? "rtl" : "ltr";
 $("languageSelect").value = chiliLanguage;

 document.querySelector(".eyebrow").textContent=t.welcome;
 document.querySelector(".hero h1").textContent=t.title;
 document.querySelector(".hero > p:not(.eyebrow)").textContent=t.subtitle;
 $("searchInput").placeholder=t.search;
 document.querySelectorAll(".section-heading h2")[0].textContent=t.categories;
 document.querySelectorAll(".section-heading h2")[1].textContent=t.featured;
 document.querySelector(".about h2").textContent=t.about;
 document.querySelector(".about p").textContent=t.aboutText;
 document.querySelector(".bottom-nav a:nth-child(1)").innerHTML="⌂<small>"+t.home+"</small>";
 document.querySelector(".bottom-nav a:nth-child(2)").innerHTML="▦<small>"+t.shop+"</small>";
 $("navCart").innerHTML="🛒<small>"+t.cart+"</small>";
 document.querySelector(".bottom-nav a:nth-child(4)").innerHTML="♡<small>"+t.aboutNav+"</small>";
 document.querySelector("#cartDialog .dialog-head h2").textContent=t.yourCart;
 document.querySelector(".cart-total span").textContent=t.total;
 document.querySelector(".checkout h3").textContent=t.delivery;
 document.querySelector('[name="customer"]').placeholder=t.name;
 document.querySelector('[name="phone"]').placeholder=t.phone;
 document.querySelector('[name="address"]').placeholder=t.address;
 document.querySelector(".checkout button[type='submit']").textContent=t.placeOrder;
 document.querySelector(".fine-print").textContent=t.secure;
 document.querySelector("#successDialog h2").textContent=t.thank;
 document.querySelector("#successDialog p").textContent=t.received;
 document.querySelector('#successDialog button').textContent=t.continue;
 $("installBtn").textContent=t.install;
 $("emptyState").textContent=t.empty;
renderCategories();

const categoryNames = {
 en:["All","Fashion","Electronics","Beauty","Accessories"],
 ar:["الكل","الأزياء","الإلكترونيات","الجمال","الإكسسوارات"],
 fr:["Tout","Mode","Électronique","Beauté","Accessoires"],
 tr:["Tümü","Moda","Elektronik","Güzellik","Aksesuarlar"],
 zh:["全部","时尚","电子产品","美容","配饰"]
};

document.querySelectorAll("[data-category]").forEach((button,index)=>{
 button.lastChild.textContent=categoryNames[chiliLanguage][index];
});

renderProducts();
renderCart();
}

$("languageSelect").addEventListener("change",e=>{
 chiliLanguage=e.target.value;
 localStorage.setItem("chili-language",chiliLanguage);
 chiliApplyLanguage();
});

chiliApplyLanguage();
