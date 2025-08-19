(async function(){
  const $ = (s,c=document)=>c.querySelector(s);
  const $$= (s,c=document)=>Array.from(c.querySelectorAll(s));
  const jget = async u => { const r=await fetch(u); if(!r.ok) throw 0; return r.json(); }
  const jpost= async (u,d)=>{ const r=await fetch(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}); if(!r.ok) throw 0; return r.json(); }

  const start=$("#startScreen"), wizard=$("#wizard"), go=$("#goWizard");
  let startChoice=null;
  $$(".w-start .option").forEach(o=>o.addEventListener("click",()=>{ $$(".w-start .option").forEach(x=>x.classList.remove("active")); o.classList.add("active"); startChoice=o.dataset.val; }));
  go.addEventListener("click",()=>{ start.style.display="none"; wizard.style.display="grid"; });

  const S={ event:{title:"",city:"",venue:"",date:""}, ticketType:"", qty:1, files:[], notes:"", priceOriginal:null, feeOriginal:0, priceSale:null, transferType:"digital" };
  const steps=["event","type","files","info","origprice","saleprice","phone","identity","bank"];
  function progress(){ const done=[!!S.event.title&&!!S.event.date, !!S.ticketType&&S.qty>0, S.files.length>0, true, S.priceOriginal>0, S.priceSale>0, true,true,true]; $("#progress").style.width=(Math.round(done.filter(Boolean).length/steps.length*100))+"%"; }

  const evQ=$("#evQuery"), evCity=$("#evCity"), evVenue=$("#evVenue"), evDate=$("#evDate");
  [evQ,evCity,evVenue,evDate].forEach(el=>el.addEventListener("input",()=>{ S.event={title:evQ.value.trim(),city:evCity.value.trim(),venue:evVenue.value.trim(),date:evDate.value}; $("#s_event_sub").textContent=S.event.title?`${S.event.title} · ${S.event.city||"—"} · ${S.event.venue||"—"} · ${S.event.date||"—"}`:"Selecciona el evento"; $("#s_event_badge").textContent=S.event.title&&S.event.date?"Completado":"Completa este paso"; progress(); }));

  const type=$("#ticketType"), qty=$("#qty"); type.addEventListener("change",()=>{ S.ticketType=type.value; $("#s_type_sub").textContent=S.ticketType||"Elige el tipo"; $("#s_type_badge").textContent=S.ticketType?"Completado":"Completa este paso"; progress(); }); qty.addEventListener("input",()=>{ S.qty=parseInt(qty.value||"1",10); });

  const pick=$("#pick"), files=$("#files"), list=$("#fileList"); pick.addEventListener("click",()=>files.click());
  files.addEventListener("change", async ()=>{ if(!files.files?.length) return; for(const f of Array.from(files.files)){ const fd=new FormData(); fd.append("file",f); try{ const r=await fetch("/api/upload",{method:"POST",body:fd}); if(r.ok){ const j=await r.json(); S.files.push(j.path); } }catch{} } list.innerHTML=S.files.map(p=>`<span class="file">${p.split("/").pop()}</span>`).join(""); $("#s_files_sub").textContent=`${S.files.length} ${S.files.length===1?"entrada":"entradas"} a la venta`; $("#s_files_badge").textContent=S.files.length>0?"Completado":"Completa este paso"; progress(); });

  $("#notes").addEventListener("input", e=>{ S.notes=e.target.value; });

  const pO=$("#priceOriginal"), fO=$("#feeOriginal"), pS=$("#priceSale"), tT=$("#transferType");
  pO.addEventListener("input",()=>{ S.priceOriginal=parseFloat(pO.value||"0"); $("#s_orig_badge").textContent=S.priceOriginal>0?"Completado":"Completa este paso"; progress(); });
  fO.addEventListener("input",()=>{ S.feeOriginal=parseFloat(fO.value||"0"); });
  pS.addEventListener("input",()=>{ S.priceSale=parseFloat(pS.value||"0"); $("#s_sale_badge").textContent=S.priceSale>0?"Completado":"Completa este paso"; progress(); });
  tT.addEventListener("change",()=>{ S.transferType=tT.value; });

  let acc=null; try{ acc=await jget("/api/account"); }catch{}
  if(acc){ if(acc.phone){ $("#phone").value=acc.phone; $("#s_phone_badge").textContent="Completado"; $("#s_phone_sub").textContent=acc.phone; } if(acc.identity?.name){ $("#idName").value=acc.identity.name; $("#idStreet").value=acc.identity.street; $("#idCity").value=acc.identity.city; $("#idState").value=acc.identity.state; $("#idZip").value=acc.identity.zip; $("#idCurp").value=acc.identity.curp; $("#s_id_badge").textContent="Completado"; $("#s_id_sub").textContent=`${acc.identity.name} · ${acc.identity.city}`; } if(acc.bank?.preview){ $("#s_bank_badge").textContent="Completado"; $("#s_bank_sub").textContent=acc.bank.preview; } }

  $("#savePhone").addEventListener("click", async ()=>{ try{ await jpost("/api/account/phone",{phone:$("#phone").value}); $("#s_phone_badge").textContent="Completado"; $("#s_phone_sub").textContent=$("#phone").value; }catch{ alert("Inicia sesión para guardar tu teléfono."); location.href="/login"; } });
  $("#saveId").addEventListener("click", async ()=>{ const data={name:$("#idName").value,street:$("#idStreet").value,city:$("#idCity").value,state:$("#idState").value,zip:$("#idZip").value,curp:$("#idCurp").value}; if(Object.values(data).some(v=>!v)){ alert("Completa todos los campos."); return; } try{ await jpost("/api/account/identity",data); $("#s_id_badge").textContent="Completado"; $("#s_id_sub").textContent=`${data.name} · ${data.city}`; }catch{ alert("Inicia sesión para guardar tu identidad."); location.href="/login"; } });
  $("#saveBank").addEventListener("click", async ()=>{ try{ const accNo=$("#bankAcc").value.replace(/\s+/g,""); if(!/^\d{16}$/.test(accNo)){ alert("La cuenta debe tener 16 dígitos."); return; } await jpost("/api/account/bank",{account:accNo}); $("#s_bank_badge").textContent="Completado"; $("#s_bank_sub").textContent="Cuenta guardada."; }catch{ alert("Inicia sesión para guardar tu cuenta."); location.href="/login"; } });

  $$(".w-steps .step").forEach(s=>$(".step__head",s).addEventListener("click",()=>s.classList.toggle("open")));

  $("#resetAll").addEventListener("click",()=>{ localStorage.removeItem("sell_state"); location.reload(); });

  window.addEventListener("beforeunload",()=>{ try{ localStorage.setItem("sell_state", JSON.stringify(S)); }catch{} });
  try{ const prev=JSON.parse(localStorage.getItem("sell_state")||"null"); if(prev){ Object.assign(S,prev); } }catch{}

  $("#createListing").addEventListener("click", async ()=>{
    if(!S.event.title||!S.event.date){ alert("Completa el paso de Evento."); return; }
    if(!S.ticketType||S.qty<1){ alert("Completa el Tipo de entrada."); return; }
    if(S.files.length===0){ alert("Sube al menos 1 archivo de entrada."); return; }
    if(!(S.priceOriginal>0)||!(S.priceSale>0)){ alert("Completa los precios."); return; }
    const payload={ title:S.event.title, city:S.event.city||"CDMX", venue:S.event.venue||"Por definir", date:S.event.date, price:S.priceSale, quantity:S.qty, transferType:S.transferType, type:"music" };
    try{ const {event}=await jpost("/api/listings",payload); localStorage.removeItem("sell_state"); location.href=`/evento.html?id=${event.id}`; }
    catch{ alert("Debes iniciar sesión para crear el anuncio."); location.href="/login"; }
  });

  progress();
})();
