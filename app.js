/* app.js (nav única + sin "Vender" duplicado) */
(async function(){
  const html = String.raw;

  // Inserta topbar + nav
  const wrapper = document.createElement("div");
  wrapper.innerHTML = html`
  <div class="topbar"><div class="container topbar__inner">
    <span class="badge-icon" aria-hidden="true"></span>
    <span class="topbar__text">Reventa fan-to-fan · Precios a valor nominal (+fees) · Protección al comprador</span>
  </div></div>
  <header class="nav"><div class="container nav__row">
    <a class="logo" href="/">Reboot</a>
    <nav class="nav__links" aria-label="principal">
      <a href="/conciertos">Conciertos</a>
      <a href="/deportes">Deportes</a>
      <a href="/help">Ayuda</a>
    </nav>
    <div class="nav__right" id="navRight">
      <a class="btn btn--primary" href="/vender">Vende tus entradas</a>
      <a class="btn btn--outline" href="/login">Iniciar sesión</a>
      <button class="nav__toggle" aria-label="Abrir menú"><span></span><span></span><span></span></button>
    </div>
  </div></header>`;
  const topbarNode = wrapper.firstChild;
  const navNode = wrapper.lastChild;
  document.body.prepend(topbarNode, navNode);

  // Elimina duplicados (topbar/nav que traían las páginas)
  const tops = Array.from(document.querySelectorAll(".topbar"));
  tops.forEach((el,i)=>{ if(i>0) el.remove(); });
  const navs = Array.from(document.querySelectorAll("header.nav"));
  navs.forEach((el,i)=>{ if(i>0) el.remove(); });

  // Estado de sesión
  async function me(){ try{ const r=await fetch("/api/me"); if(!r.ok) return null; return await r.json(); }catch{return null;} }
  const user = await me();
  const $right = document.getElementById("navRight");
  const buttonSell = '<a class="btn btn--primary" href="/vender">Vende tus entradas</a>';

  if(user){
    const initials = (user.name||user.email||"U").trim().charAt(0).toUpperCase();
    $right.innerHTML = `
      ${buttonSell}
      <div class="dropdown" id="dd">
        <div class="avatar" id="av">${initials}</div>
        <div class="dropdown__menu" id="menu">
          <a class="menu-item" href="/perfil">Configuración de tu cuenta</a>
          <a class="menu-item" href="/calendario">Tu calendario</a>
          <a class="menu-item" href="/alertas">Alertas de entradas</a>
          <a class="menu-item" href="/pagos">Pagos</a>
          <a class="menu-item" href="/notificaciones">Nutificaciones</a>
          <a class="menu-item" href="/conversaciones">Conversaciones</a>
          <div class="menu-sep"></div>
          <button class="menu-item" id="logoutBtn" style="width:100%;text-align:left;background:none;border:0">Cerrar sesión</button>
        </div>
      </div>
      <button class="nav__toggle" aria-label="Abrir menú"><span></span><span></span><span></span></button>`;
  } else {
    $right.innerHTML = `
      ${buttonSell}
      <a class="btn btn--outline" href="/login">Iniciar sesión</a>
      <button class="nav__toggle" aria-label="Abrir menú"><span></span><span></span><span></span></button>`;
  }

  // Dropdown / logout / menú móvil
  document.addEventListener("click",(e)=>{
    const dd = document.getElementById("dd");
    if(e.target && e.target.id==="av"){ dd?.classList.toggle("open"); }
    else if(!e.target.closest?.("#dd")){ dd?.classList.remove("open"); }
    const toggle=e.target.closest?.(".nav__toggle"); if(toggle){ document.body.classList.toggle("menu-open"); }
  });
  document.getElementById("logoutBtn")?.addEventListener("click", async ()=>{
    await fetch("/auth/logout",{method:"POST"});
    location.href="/";
  });
})();
