const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const helmet = require("helmet");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const morgan = require("morgan");
const crypto = require("crypto");
const cookieSession = require("cookie-session");
const multer = require("multer");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA = path.join(ROOT, "data");
const UPLOADS = path.join(ROOT, "uploads");
fs.mkdirSync(DATA,{recursive:true}); fs.mkdirSync(UPLOADS,{recursive:true});

// util
const file = n => path.join(DATA,n);
const read = (p,fb=[])=>{ try{return JSON.parse(fs.readFileSync(p,"utf8"));}catch{return fb;} };
const write= (p,d)=> fs.writeFileSync(p, JSON.stringify(d,null,2));
const uuid = () => crypto.randomUUID().slice(0,8);
const hash = (pwd)=> crypto.scryptSync(pwd, "rb_salt", 64).toString("hex");
const emailNorm = (s)=> String(s||"").trim().toLowerCase();

// seeds base
["events.json","listings.json","users.json","orders.json","help.json","contacts.json","feedback.json"].forEach(f=>{ if(!fs.existsSync(file(f))) fs.writeFileSync(file(f),"[]"); });
if(!read(file("events.json")).length){
  write(file("events.json"), [
    { id:"ev_1", title:"The Weeknd", type:"music", city:"CDMX", venue:"Foro Sol", date:"2025-10-10" },
    { id:"ev_2", title:"Rauw Alejandro", type:"music", city:"Monterrey", venue:"Arena MTY", date:"2025-11-02" },
    { id:"ev_3", title:"Feria del Arte", type:"arts", city:"CDMX", venue:"Citibanamex", date:"2025-09-12" },
    { id:"ev_4", title:"Tigres vs Rayados", type:"sports", city:"Monterrey", venue:"El Volcán", date:"2025-08-28" },
    { id:"ev_5", title:"Harlem Globetrotters", type:"sports", city:"Guadalajara", venue:"Arena GDL", date:"2025-12-01" },
    { id:"ev_6", title:"Festival Reboot", type:"music", city:"CDMX", venue:"Parque Bicentenario", date:"2025-09-21" }
  ]);
}
// usuario demo
(function seedDemo(){
  const users = read(file("users.json"));
  const e = "demo@reboot.local";
  if(!users.find(u=>u.email===e)){
    const u = {
      id:"u_demo", name:"Jordan Macias", email:e,
      passwordHash: hash("Demo123!"),
      emailVerified:true, phone:"+52 3349876543", phoneVerified:true,
      identity:{ name:"Jordan Macias", street:"Acceso 97", city:"Cuernavaca", state:"Morelos", zip:"62130", curp:"MACJ890123HDFRNN01", verified:true },
      bank:{ accountMasked:"•••• 4869", bankName:"Banco Nacional de México, S.A. (MX)", preview:"Banco Nacional de México, S.A. (MX) •••• 4869" },
      photoUrl:null, createdAt:Date.now()
    };
    users.push(u); write(file("users.json"), users);
    const listings = read(file("listings.json"));
    if(!listings.find(l=>l.sellerId==="u_demo")){
      const li = { id:"li_demo", eventId:"ev_6", price:1500, quantity:2, transferType:"digital", status:"active", sellerId:"u_demo" };
      listings.push(li); write(file("listings.json"), listings);
      const orders = read(file("orders.json"));
      orders.push({ id:"ord_demo", listingId:"li_demo", amount:1500, status:"approved", createdAt:Date.now() });
      write(file("orders.json"), orders);
    }
  }
})();

// middlewares
app.set("trust proxy", 1);
app.use(helmet({contentSecurityPolicy:false}));
app.use(compression());
app.use(morgan("dev"));
app.use(rateLimit({windowMs: 15*60*1000, limit: 1200}));
app.use(cors({origin:true}));
app.use(express.json({limit:"5mb"}));
app.use(cookieSession({ name:"sess", secret:process.env.SESSION_SECRET||"dev", httpOnly:true, sameSite:"lax", secure:false }));

// auth helpers
const me = (req)=> read(file("users.json")).find(u=>u.id===req.session?.userId);

// uploads
const storage = multer.diskStorage({
  destination: (_,__,cb)=> cb(null, UPLOADS),
  filename: (_,file,cb)=> cb(null, Date.now()+"-"+(file.originalname||"file").replace(/\s+/g,"_"))
});
const upload = multer({ storage });

// AUTH
app.post("/auth/signup",(req,res)=>{
  const {name,email,password} = req.body||{};
  const e = emailNorm(email);
  if(!name || !e || !password || password.length<6) return res.sendStatus(400);
  const users = read(file("users.json"));
  if (users.find(u=>u.email===e)) return res.status(409).json({error:"exists"});
  const u = { id:"u_"+uuid(), name, email:e, passwordHash:hash(password), emailVerified:false, phone:null, phoneVerified:false, identity:null, bank:null, photoUrl:null, createdAt:Date.now() };
  users.push(u); write(file("users.json"), users);
  req.session.userId = u.id; res.json({ok:true});
});
app.post("/auth/login",(req,res)=>{
  const {email,password} = req.body||{};
  const e = emailNorm(email);
  const u = read(file("users.json")).find(x=>x.email===e);
  if(!u || u.passwordHash!==hash(password)) return res.sendStatus(401);
  req.session.userId = u.id; res.json({ok:true});
});
app.post("/auth/logout",(req,res)=>{ req.session=null; res.json({ok:true}); });
app.get("/api/me",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401); res.json({id:u.id,name:u.name,email:u.email,photoUrl:u.photoUrl}); });

// ACCOUNT
app.get("/api/account",(req,res)=>{
  const u=me(req); if(!u) return res.sendStatus(401);
  const orders = read(file("orders.json"));
  const listings = read(file("listings.json")).filter(l=>l.sellerId===u.id);
  const sold = orders.filter(o=>o.listingId && listings.find(l=>l.id===o.listingId) && o.status==="approved").length;
  res.json({ email:u.email, emailVerified:!!u.emailVerified, phone:u.phone, phoneVerified:!!u.phoneVerified, identity:u.identity, bank:u.bank, payouts: orders.filter(o=>o.listingId && listings.find(l=>l.id===o.listingId)), soldCount: sold });
});
app.post("/api/account/profile",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401);
  const users=read(file("users.json")); const i=users.findIndex(x=>x.id===u.id);
  users[i].name = req.body?.name ?? users[i].name;
  users[i].photoUrl = req.body?.photoUrl ?? users[i].photoUrl;
  write(file("users.json"), users); res.json({ok:true});
});
app.post("/api/account/email",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401);
  const e=emailNorm(req.body?.email); if(!e) return res.sendStatus(400);
  const users=read(file("users.json")); const i=users.findIndex(x=>x.id===u.id);
  users[i].email=e; users[i].emailVerified=false; write(file("users.json"), users); res.json({ok:true});
});
app.post("/api/account/phone",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401);
  const p=String(req.body?.phone||"").trim(); if(!p) return res.sendStatus(400);
  const users=read(file("users.json")); const i=users.findIndex(x=>x.id===u.id);
  users[i].phone=p; users[i].phoneVerified=false; write(file("users.json"), users); res.json({ok:true});
});
app.post("/api/account/identity",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401);
  const {name,street,city,state,zip,curp}=req.body||{};
  if(!name||!street||!city||!state||!zip||!curp) return res.sendStatus(400);
  const users=read(file("users.json")); const i=users.findIndex(x=>x.id===u.id);
  users[i].identity={name,street,city,state,zip,curp,verified:true}; write(file("users.json"), users); res.json({ok:true});
});
function detectBank(acc){ if(/^002/.test(acc)) return "Banco Nacional de México, S.A. (MX)"; if(/^012/.test(acc)) return "BBVA México (MX)"; if(/^014/.test(acc)) return "Santander (MX)"; return "Banco (MX)"; }
app.post("/api/account/bank",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401);
  const acc=String(req.body?.account||"").replace(/\s+/g,""); if(!/^\d{16}$/.test(acc)) return res.status(400).json({error:"Formato inválido (16 dígitos)"});
  const users=read(file("users.json")); const i=users.findIndex(x=>x.id===u.id);
  const bankName = detectBank(acc);
  users[i].bank={ accountMasked:"•••• "+acc.slice(-4), bankName, preview:`${bankName} •••• ${acc.slice(-4)}` };
  write(file("users.json"), users); res.json({ok:true});
});

// UPLOADS
app.post("/api/upload", upload.single("file"), (req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401); res.json({ ok:true, path: "/uploads/"+path.basename(req.file.path) }); });

// EVENTS & LISTINGS
app.get("/api/events",(req,res)=> res.json(read(file("events.json"))));
app.get("/api/events/:id",(req,res)=>{ const e=read(file("events.json")).find(x=>x.id===req.params.id); if(!e) return res.sendStatus(404); res.json(e); });
app.get("/api/events/:id/listings",(req,res)=>{ const ls=read(file("listings.json")).filter(l=>l.eventId===req.params.id && l.status!=="deleted"); res.json(ls); });
app.post("/api/listings",(req,res)=>{ const u=me(req); if(!u) return res.sendStatus(401);
  const { eventId, title, city, venue, date, price, quantity, transferType } = req.body||{};
  if (!title || !city || !venue || !date || !price || !quantity) return res.status(400).json({error:"Campos requeridos"});
  const events = read(file("events.json"));
  let ev = events.find(e => e.id === eventId);
  if (!ev) { ev = { id:"ev_"+uuid(), title, city, venue, date, type:"music" }; events.push(ev); write(file("events.json"), events); }
  const listings = read(file("listings.json"));
  const listing = { id:"li_"+uuid(), eventId:ev.id, price:Number(price), quantity:parseInt(quantity||1,10), transferType:transferType||"digital", status:"active", sellerId:u.id };
  listings.push(listing); write(file("listings.json"), listings);
  res.json({ ok:true, event: ev, listing });
});

// ============== HELP CENTER APIs ==============
function loadHelp(){
  const h = read(file("help.json"), {});
  const categories = (h.categories||[]).map(cat=>({ id:cat.id, title:cat.title, articles:cat.articles||[] }));
  const extra = h.extra||[];
  const all = categories.flatMap(c=>c.articles).concat(extra);
  const featured = (h.featured||[]).filter(slug=>all.find(a=>a.slug===slug));
  return { categories, featured, all };
}
app.get("/api/help",(req,res)=> res.json(loadHelp()));
app.get("/api/help/article/:slug",(req,res)=>{
  const {all} = loadHelp();
  const a = all.find(x=>x.slug===req.params.slug);
  if(!a) return res.status(404).json({error:"not_found"});
  res.json(a);
});
app.get("/api/help/search",(req,res)=>{
  const q = String(req.query.q||"").toLowerCase().trim();
  const {all} = loadHelp();
  if(!q) return res.json([]);
  const r = all.filter(a => a.title.toLowerCase().includes(q) || (a.body||"").toLowerCase().includes(q));
  res.json(r.slice(0,40));
});
app.post("/api/help/feedback",(req,res)=>{
  const fb = read(file("feedback.json"));
  fb.push({ slug: req.body?.slug, value: req.body?.value?1:0, at: Date.now() });
  write(file("feedback.json"), fb);
  res.json({ok:true});
});
app.post("/api/contact",(req,res)=>{
  const cs = read(file("contacts.json"));
  cs.push({ name:req.body?.name, email:req.body?.email, msg:req.body?.msg, at:Date.now() });
  write(file("contacts.json"), cs);
  res.json({ok:true});
});

// Static & routes
app.use("/assets", express.static(path.join(ROOT,"assets")));
app.use("/uploads", express.static(UPLOADS));
/* REBOOT: debug seed start */
app.get("/api/debug/paths",(req,res)=>{
  res.json({ ROOT, DATA_DIR, EVENTS_PATH, LISTINGS_PATH });
});
app.get("/api/debug/seed-demo",(req,res)=>{
  try{
    const events   = readJson(EVENTS_PATH, []);
    const listings = readJson(LISTINGS_PATH, []);
    let ev = events.find(e=>e.id==="ev_oasis_demo");
    if(!ev){
      ev = { id:"ev_oasis_demo", title:"Oasis", type:"music", city:"CDMX", venue:"Foro Sol", date:"2025-09-13" };
      events.push(ev); writeJson(EVENTS_PATH, events);
    }
    let li = listings.find(l=>l.id==="li_oasis_demo");
    if(!li){
      li = { id:"li_oasis_demo", eventId:ev.id, price:1500, quantity:1, transferType:"digital", status:"active" };
      listings.push(li); writeJson(LISTINGS_PATH, listings);
    }
    res.json({ ok:true, event:ev, listing:li });
  }catch(e){ console.error(e); res.status(500).json({ ok:false, error:"seed_failed" }); }
});
/* REBOOT: debug seed end */
app.post("/api/create_preference", async (req,res)=>{
  try{
    const token = process.env.MP_ACCESS_TOKEN;
    if(!token){ return res.status(500).json({ error:"missing_token", message:"MP_ACCESS_TOKEN faltante en .env" }); }

    let items = (req.body && Array.isArray(req.body.items)) ? req.body.items : null;

    if(!items && req.body && req.body.listingId){
      const listings = readJson(LISTINGS_PATH, []); 
      const events   = readJson(EVENTS_PATH, []);
      const li = listings.find(l => l.id === req.body.listingId);
      if(!li){ return res.status(404).json({ error:"listing_not_found", message:"Listing no encontrado" }); }
      const ev = events.find(e => e.id === li.eventId) || {};
      const title = (ev.title || "Evento") + " · " + (ev.venue || "") + " · " + (ev.date || "");
      items = [{
        title: title,
        quantity: 1,
        unit_price: Number(li.price),
        currency_id: "MXN"
      }];
    }

    if(!items || !items.length){
      return res.status(400).json({ error:"bad_request", message:"items requeridos" });
    }

    const base = process.env.BACKEND_URL || (req.protocol + "://" + req.get("host"));
    const payload = {
      items: items,
      back_urls: {
        success: base + "/success.html",
        failure: base + "/failure.html",
        pending: base + "/pending.html"
      },
      auto_return: "approved",
      statement_descriptor: "REBOOT",
      external_reference: "order-" + Date.now()
    };

    const mpResp = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await mpResp.json().catch(()=> ({}));
    if(!mpResp.ok){
      console.error("MP PREF ERROR", { status: mpResp.status, data });
      return res.status(502).json({
        error: "mp_error",
        status: mpResp.status,
        message: (data && (data.message || data.error)) || "Mercado Pago rechazó la preferencia",
        cause: data && data.cause,
        raw: data
      });
    }

    return res.json({ id: data.id, init_point: data.init_point, sandbox_init_point: data.sandbox_init_point });
  }catch(e){
    console.error("create_preference catch", e);
    return res.status(500).json({ error:"internal", message:String(e && e.message || e) });
  }
});}
    let items = req.body?.items;

    // Construir items a partir de listingId si no vienen items completos
    if (!items && req.body?.listingId){
      const listings = readJson(LISTINGS_PATH, []); 
      const events   = readJson(EVENTS_PATH, []);
      const li = listings.find(l => l.id === req.body.listingId);
      if (!li) return res.status(404).json({ error:"listing_not_found", message:"Listing no encontrado" });
      const ev = events.find(e => e.id === li.eventId);
      items = [{ title: ((ev && ev.title) ? ev.title : "Evento") + " · " + ((ev && ev.venue) ? ev.venue : "") + " · " + ((ev && ev.date) ? ev.date : ""), quantity: 1, unit_price: Number(li.price),
        currency_id: "MXN"
      }];
    }

    if (!items || !Array.isArray(items) || !items.length){
      return res.status(400).json({ error:"bad_request", message:"items requeridos" });
    }

    const base = process.env.BACKEND_URL || req.protocol + "://" + req.get("host");
    const body = {
      items,
      back_urls: {
        success: ${base}/success.html,
        failure: ${base}/failure.html,
        pending: ${base}/pending.html
      },
      auto_return: "approved",
      statement_descriptor: "REBOOT",
      external_reference: order-\
    };

    const mpResp = await fetch("https://api.mercadopago.com/checkout/preferences",{
      method:"POST",
      headers:{ "Authorization": \Bearer \\, "Content-Type":"application/json" },
      body: JSON.stringify(body)
    });

    const data = await mpResp.json().catch(()=> ({}));
    if (!mpResp.ok){
      console.error("MP PREF ERROR", { status: mpResp.status, data });
      return res.status(502).json({
        error: "mp_error",
        status: mpResp.status,
        message: data?.message || data?.error || "Mercado Pago rechazó la preferencia",
        cause: data?.cause,
        raw: data
      });
    }

    // Devolver init_point también para fallback de redirección
    return res.json({ id: data.id, init_point: data.init_point, sandbox_init_point: data.sandbox_init_point });
  }catch(e){
    console.error("create_preference catch", e);
    return res.status(500).json({ error:"internal", message:String(e?.message||e) });
  }
});
app.use(express.static(ROOT, { extensions:["html"] }));

// páginas con routing
app.get("/", (req,res)=> res.sendFile(path.join(ROOT, "index.html")));
app.get("/login", (req,res)=> res.sendFile(path.join(ROOT, "login.html")));
app.get("/signup", (req,res)=> res.sendFile(path.join(ROOT, "signup.html")));
app.get("/perfil", (req,res)=> res.sendFile(path.join(ROOT, "perfil.html")));
app.get("/vender", (req,res)=> res.sendFile(path.join(ROOT, "vender.html")));
app.get("/sell", (req,res)=> res.sendFile(path.join(ROOT, "vender.html")));
app.get("/help", (req,res)=> res.sendFile(path.join(ROOT, "help.html")));
app.get("/help/:slug", (req,res)=> res.sendFile(path.join(ROOT, "help-article.html")));
app.get("/contacto", (req,res)=> res.sendFile(path.join(ROOT, "contacto.html")));
app.use((req,res)=> res.status(404).sendFile(path.join(ROOT,"404.html")));

app.listen(PORT, ()=> console.log(`Reboot listo en http://localhost:${PORT}`));




