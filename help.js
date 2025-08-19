window.addEventListener("DOMContentLoaded", () => {
  const $  = (s,c=document)=>c.querySelector(s);
  const $$ = (s,c=document)=>Array.from(c.querySelectorAll(s));

  const elFeatured = $("#featured");
  const elCats = $("#cats");
  const elResults = $("#kbResults");
  const elResultsWrap = $("#resultsWrap");
  const q = $("#kbQuery");
  const btn = $("#kbSearch");
  const suggest = $("#kbSuggest");
  const faqList = $("#faqList");
  const toast = $("#toast");
  const CACHE = "rb_help_cache_v3";

  const toastMsg = (m)=>{ toast.textContent=m; toast.classList.add("show"); setTimeout(()=>toast.classList.remove("show"),1800); };
  const debounce  = (fn,ms=220)=>{ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a),ms);} };

  async function loadData(){
    try{
      const cached = localStorage.getItem(CACHE);
      if(cached){ try{ return JSON.parse(cached); }catch{} }
      let data;
      try{
        const r = await fetch("/api/help",{cache:"no-store"});
        if(r.ok){ data = await r.json(); if(data?.categories?.length){ localStorage.setItem(CACHE,JSON.stringify(data)); return data; } }
      }catch{}
      const r2 = await fetch("/data/help.json",{cache:"no-store"});
      const raw = await r2.json();
      const all = (raw.categories||[]).flatMap(c=>c.articles||[]).concat(raw.extra||[]);
      const normalized = { featured: raw.featured||[], categories: raw.categories||[], all };
      localStorage.setItem(CACHE, JSON.stringify(normalized));
      return normalized;
    }catch(e){ toastMsg("No pudimos cargar la ayuda."); throw e; }
  }

  const list = (items)=>`<ul class="hc-list">`+items.map(a=>`<li><a href="/help/${a.slug}">${a.title}</a></li>`).join("")+`</ul>`;

  function drawFeatured(data){
    const map = Object.fromEntries(data.all.map(a=>[a.slug,a]));
    const items = (data.featured||[]).map(x=>map[x]).filter(Boolean).slice(0,6);
    elFeatured.innerHTML = items.length
      ? items.map(a=>`
          <article class="hc-card">
            <h3 class="hc-title"><span class="hc-icon">★</span>${a.title}</h3>
            <p class="muted">Recomendado para empezar</p>
            <div class="hc-cta"><a class="btn btn--outline" href="/help/${a.slug}">Leer</a></div>
          </article>`).join("")
      : `<p class="hc-empty">No hay destacados por ahora.</p>`;
  }
  function drawCats(data){
    if(!data.categories?.length){ elCats.innerHTML = `<p class="hc-empty">Aún no hay categorías.</p>`; return; }
    elCats.innerHTML = data.categories.map((c,i)=>`
      <section class="hc-card">
        <h3 class="hc-title"><span class="hc-icon">${i+1}</span>${c.title}</h3>
        ${list((c.articles||[]).slice(0,6))}
      </section>`).join("");
  }
  function drawFAQ(data){
    const pick=[]; for(const id of ["comprar-y-proteccion","solucion-de-problemas","sobre-reboot-y-seguridad"]){
      const c=data.categories.find(x=>x.id===id); if(c) pick.push(...(c.articles||[]));
    }
    const items = pick.slice(0,6);
    faqList.innerHTML = items.map(a=>`
      <details class="accordion">
        <summary>${a.title}</summary>
        <div class="panel">${a.body||"<p>Artículo informativo.</p>"}<p style="margin-top:10px"><a class="btn btn--outline" href="/help/${a.slug}">Leer completo</a></p></div>
      </details>`).join("");
  }

  async function search(term){
    const t = (term ?? q.value ?? "").trim();
    if(!t){ elResultsWrap.hidden=true; elResults.innerHTML=""; return; }
    btn.disabled = true;
    let results=[];
    try{
      const r=await fetch("/api/help/search?q="+encodeURIComponent(t));
      if(r.ok) results = await r.json();
    }catch{}
    if(!results.length){
      const data = await loadData();
      const tt = t.toLowerCase();
      results = data.all.filter(a=>a.title.toLowerCase().includes(tt) || String(a.body||"").toLowerCase().includes(tt));
    }
    btn.disabled = false; elResultsWrap.hidden=false;
    if(!results.length){ elResults.innerHTML = `<p class="hc-empty">No encontramos resultados para “${t}”.</p>`; return; }
    const hi = s=>s.replace(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi"), m=>`<mark>${m}</mark>`);
    elResults.innerHTML = `
      <div class="hc-card">
        <h3 class="hc-title"><span class="hc-icon">🔎</span>Resultados</h3>
        <ul class="hc-list">${results.slice(0,12).map(a=>`<li><a href="/help/${a.slug}">${hi(a.title)}</a></li>`).join("")}</ul>
        <p class="kb-meta">${results.length} resultado(s)</p>
      </div>`;
  }

  // Eventos (CLICK y ENTER)
  const debouncedSearch = debounce(()=>search(),220);
  btn.addEventListener("click", ()=>search());
  q.addEventListener("keydown", (e)=>{ if(e.key==="Enter"){ e.preventDefault(); search(); } });
  q.addEventListener("input", debouncedSearch);

  // Sugerencias
  async function liveSuggest(){
    const t=(q.value||"").trim().toLowerCase();
    suggest.innerHTML=""; suggest.hidden=true; if(t.length<2) return;
    const data = await loadData();
    const items = data.all.filter(a=>a.title.toLowerCase().includes(t)).slice(0,6);
    if(!items.length) return;
    suggest.hidden=false;
    suggest.innerHTML = items.map(a=>`<li role="option" tabindex="-1" data-slug="${a.slug}">${a.title}</li>`).join("");
  }
  q.addEventListener("input", debounce(liveSuggest,160));
  suggest.addEventListener("click", e=>{ const li=e.target.closest("li"); if(!li) return; location.href="/help/"+li.dataset.slug; });

  // Carga inicial
  (async()=>{ const data=await loadData(); drawFeatured(data); drawCats(data); drawFAQ(data); })();
});
