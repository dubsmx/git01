"use strict";
const express = require("express");
const cors    = require("cors");
const fs      = require("fs");
const path    = require("path");
require("dotenv").config();

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const DATA_DIR      = path.join(__dirname,"data");
const EVENTS_PATH   = path.join(DATA_DIR,"events.json");
const LISTINGS_PATH = path.join(DATA_DIR,"listings.json");
if(!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR,{recursive:true});

function readJson(p, fb){ try{ if(fs.existsSync(p)) return JSON.parse(fs.readFileSync(p,"utf8")||"[]"); }catch(e){} return fb; }
function writeJson(p, obj){ try{ fs.writeFileSync(p, JSON.stringify(obj,null,2),"utf8"); }catch(e){ console.error("writeJson", e); } }

app.get("/api/health",(req,res)=>res.json({ok:true}));

app.get("/api/events",(req,res)=>{ res.json(readJson(EVENTS_PATH,[])); });

app.get("/api/events/:id",(req,res)=>{
  const ev = readJson(EVENTS_PATH,[]).find(e=>String(e.id)===String(req.params.id));
  if(!ev) return res.status(404).json({error:"not_found"});
  res.json(ev);
});

app.get("/api/listings",(req,res)=>{
  const all = readJson(LISTINGS_PATH,[]);
  const eventId = req.query.eventId;
  const out = eventId ? all.filter(l=>String(l.eventId)===String(eventId) && (l.status||"active")==="active") : all;
  res.json(out);
});

app.post("/api/listings",(req,res)=>{
  // sin auth en dev; en prod puedes exigir header x-admin
  if(process.env.NODE_ENV==="production"){
    const k=req.get("x-admin"); if(!k || k!==(process.env.ADMIN_KEY||"dev")) return res.status(401).json({error:"unauthorized"});
  }
  const body=req.body||{};
  if(!body.eventId && !(body.title && body.date && body.venue)) return res.status(400).json({error:"bad_request"});
  const events=readJson(EVENTS_PATH,[]), listings=readJson(LISTINGS_PATH,[]);
  let eventId=body.eventId;
  if(!eventId){
    eventId="ev_"+Date.now();
    events.push({id:eventId,title:body.title||"Evento",city:body.city||"CDMX",venue:body.venue||"",date:body.date||"2025-12-31",image:body.image||""});
    writeJson(EVENTS_PATH,events);
  }
  const listing={id:"li_"+Date.now(),eventId,price:Number(body.price||1500),quantity:Number(body.quantity||1),transferType:body.transferType||"digital",status:"active"};
  listings.push(listing); writeJson(LISTINGS_PATH,listings);
  const ev = events.find(e=>String(e.id)===String(eventId))||{};
  res.json({ok:true,event:ev,listing});
});

app.post("/api/create_preference", async (req,res)=>{
  try{
    const token=process.env.MP_ACCESS_TOKEN;
    if(!token) return res.status(500).json({error:"missing_token",message:"MP_ACCESS_TOKEN faltante"});

    let items=(req.body && Array.isArray(req.body.items))?req.body.items:null;
    if(!items && req.body && req.body.listingId){
      const listings=readJson(LISTINGS_PATH,[]), events=readJson(EVENTS_PATH,[]);
      const li=listings.find(l=>String(l.id)===String(req.body.listingId));
      if(!li) return res.status(404).json({error:"listing_not_found"});
      const ev=events.find(e=>String(e.id)===String(li.eventId))||{};
      const title=(ev.title||"Evento")+" · "+(ev.venue||"")+" · "+(ev.city||"");
      items=[{title,quantity:1,unit_price:Number(li.price)||1500,currency_id:"MXN"}];
    }
    if(!items || !items.length) return res.status(400).json({error:"bad_request",message:"items requeridos"});

    const base=process.env.BACKEND_URL || (req.protocol + "://" + req.get("host"));
    const payload={items:items,back_urls:{success:base+"/success.html",failure:base+"/failure.html",pending:base+"/pending.html"},auto_return:"approved",statement_descriptor:"REBOOT",external_reference:"order-"+Date.now()};
    const resp=await fetch("https://api.mercadopago.com/checkout/preferences",{method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await resp.json().catch(()=>({}));
    if(!resp.ok){ console.error("MP PREF ERROR",{status:resp.status,data}); return res.status(502).json({error:"mp_error",status:resp.status,message:(data&&(data.message||data.error))||"error MP",raw:data}); }
    res.json({id:data.id,init_point:data.init_point,sandbox_init_point:data.sandbox_init_point});
  }catch(e){ console.error("create_preference catch",e); res.status(500).json({error:"internal",message:(e&&e.message)||String(e)}); }
});

app.use((err,req,res,next)=>{ console.error("Unhandled",err); res.status(500).json({error:"internal"}); });

app.listen(PORT, ()=>{ console.log("Reboot listo en http://localhost:"+PORT); });
