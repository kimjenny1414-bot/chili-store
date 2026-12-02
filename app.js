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
let products=seedProducts, cart=JSON.parse(localStorage.getItem("chili-cart")||"{}"), activeCategory="All";
const categories=[["All","✨"],["Fashion","👕"],["Electronics","📱"],["Beauty","🧴"],["Accessories","🎒"]];
function saveCart(){localStorage.setItem("chili-cart",JSON.stringify(cart))}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function renderCategories(){$("categories").innerHTML=categories.map(([name,icon])=>`<button class="category ${activeCategory===name?"selected":""}" data-category="${name}"><span>${icon}</span>${name}</button>`).join("");document.querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>{activeCategory=b.dataset.category;renderCategories();renderProducts()})}
function renderProducts(){const q=$("searchInput").value.trim().toLowerCase();const list=products.filter(p=>(activeCategory==="All"||p.category===activeCategory)&&(`${p.name} ${p.category}`.toLowerCase().includes(q)));$("productTotal").textContent=`${list.length} items`;$("emptyState").classList.toggle("hidden",list.length>0);$("products").innerHTML=list.map(p=>`<article class="product"><div class="product-art">${p.image_url?`<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" style="width:100%;height:100%;object-fit:cover">`:escapeHtml(p.emoji||"🛍️")}</div><div class="product-info"><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description||p.category)}</p><div class="product-bottom"><span class="price">${money(p.price)}</span><button class="add" data-add="${escapeHtml(p.id)}">Add +</button></div></div></article>`).join("");document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{const id=b.dataset.add;cart[id]=(cart[id]||0)+1;saveCart();renderCartCount();b.textContent="Added ✓";setTimeout(()=>b.textContent="Add +",900)})}
function renderCartCount(){$("cartCount").textContent=Object.values(cart).reduce((a,b)=>a+b,0)}
function cartEntries(){return Object.entries(cart).filter(([,qty])=>qty>0).map(([id,qty])=>({product:products.find(p=>p.id==id),qty})).filter(x=>x.product)}
function renderCart(){const entries=cartEntries();$("cartItems").innerHTML=entries.length?entries.map(({product:p,qty})=>`<div class="cart-row"><div><strong>${escapeHtml(p.name)}</strong><small>${money(p.price)} each</small></div><div class="qty"><button data-minus="${p.id}">−</button>${qty}<button data-plus="${p.id}">+</button></div></div>`).join(""):"<p class='muted'>Your cart is empty.</p>";$("cartTotal").textContent=money(entries.reduce((s,x)=>s+x.product.price*x.qty,0));document.querySelectorAll("[data-minus]").forEach(b=>b.onclick=()=>changeQty(b.dataset.minus,-1));document.querySelectorAll("[data-plus]").forEach(b=>b.onclick=()=>changeQty(b.dataset.plus,1));renderCartCount()}
function changeQty(id,delta){cart[id]=(cart[id]||0)+delta;if(cart[id]<=0)delete cart[id];saveCart();renderCart()}
function openCart(){$("cartDialog").showModal();renderCart()}
async function loadProducts(){if(!db){renderProducts();return}const {data,error}=await db.from("products").select("id,name,description,category,price,image_url,emoji,stock,active").eq("active",true).order("created_at",{ascending:false});if(error){console.error(error);return}products=data||[];renderProducts()}
$("searchInput").addEventListener("input",renderProducts);$("cartBtn").onclick=openCart;$("navCart").onclick=openCart;document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());

$("checkoutForm").onsubmit = async (e) => {
  e.preventDefault();

  const entries = cartEntries();

  if (!entries.length) {
    alert("Your cart is empty.");
    return;
  }

  if (!db) {
    alert("Connection problem. Please try again later.");
    return;
  }

  const button = e.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Sending order...";

  try {
    const fd = new FormData(e.currentTarget);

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
    e.currentTarget.reset();
    $("cartDialog").close();
    renderCart();
    $("successDialog").showModal();

  } catch (error) {
    alert("Order error: " + (error.message || "Please try again."));
  } finally {
    button.disabled = false;
    button.textContent = "Place order";
    renderCartCount();
  }
};

$("year").textContent=new Date().getFullYear();renderCategories();renderProducts();renderCartCount();loadProducts();
let installPrompt;window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("installBtn").classList.remove("hidden")});$("installBtn").onclick=async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("installBtn").classList.add("hidden")};
if("serviceWorker" in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.error));
