/* Segurinort — enrutador, sesión, permisos y estructura general */
(function (SG) {
  const routes = [];
  SG.route = def => routes.push(def);

  /* Estado de interfaz que sobrevive a los redibujos (pestaña activa, filtros…) */
  const mem = {};
  SG.keep = (key, defaults) => (mem[key] = mem[key] || Object.assign({}, defaults));

  /* ---------- Sesión y permisos ---------- */
  const SKEY = 'segurinort.session';
  SG.user = () => { const id = localStorage.getItem(SKEY); return id ? SG.db.get('usuarios', id) : null; };
  SG.login = id => { localStorage.setItem(SKEY, id); location.hash = '#/'; SG.render(); };
  SG.logout = () => { localStorage.removeItem(SKEY); location.hash = ''; SG.render(); };
  SG.ROLES = { admin: 'Administrador', supervisor: 'Supervisor', guardia: 'Guardia', cliente: 'Cliente' };
  SG.can = (what) => {
    const u = SG.user(); if (!u) return false;
    if (what === 'edit') return u.rol === 'admin' || u.rol === 'supervisor';
    if (what === 'admin') return u.rol === 'admin';
    return false;
  };
  const allowed = (r, u) => !r.roles || r.roles.includes(u.rol);
  const home = u => u.rol === 'guardia' ? 'guardia' : u.rol === 'cliente' ? 'portal' : 'inicio';

  /* ---------- Render ---------- */
  const app = () => document.getElementById('app');
  SG.go = path => { location.hash = '#/' + path; };

  SG.render = () => {
    const u = SG.user();
    if (!u || !u.activo) return renderLogin();
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    let r = routes.find(x => x.path === (parts[0] || home(u)));
    if (!r || !allowed(r, u)) { r = routes.find(x => x.path === home(u)); parts.length = 0; }
    const args = parts.slice(1);

    if (r.bare || u.rol === 'guardia') {           // pantallas sin menú lateral
      app().innerHTML = '<div data-page></div>';
      r.render(SG.$('[data-page]'), args, u);
      document.title = r.title + ' · Segurinort';
      return;
    }
    const alertas = SG.db.where('alertas', a => a.estado === 'Activa');
    const abiertas = SG.db.where('novedades', n => n.estado === 'Abierta').length;
    const nav = routes.filter(x => x.group && allowed(x, u));
    const groups = [...new Set(nav.map(x => x.group))];
    app().innerHTML = `<div class="shell">
      <aside class="side" data-side>
        <div class="brand"><img class="logo-img" src="assets/logo-segurinort-sm.webp" alt="Logo Segurinort" width="36" height="43"><div><b>${SG.esc(SG.db.config().empresa)}</b><span>Gestión de seguridad</span></div></div>
        ${groups.map(g => `<div class="nav-group">${g}</div><nav class="nav">${nav.filter(x => x.group === g).map(x => `<a href="#/${x.path}" class="${x === r ? 'active' : ''}">${SG.icon(x.icon)}${SG.esc(x.title)}${x.path === 'novedades' && abiertas ? `<span class="badge">${abiertas}</span>` : ''}${x.path === 'supervision' && alertas.length ? `<span class="badge">${alertas.length}</span>` : ''}</a>`).join('')}</nav>`).join('')}
        <div class="side-foot"><div class="avatar">${SG.initials(u.nombre)}</div><div class="who"><b>${SG.esc(u.nombre)}</b><span>${SG.ROLES[u.rol]}</span></div><button class="btn icon" data-logout title="Cerrar sesión">${SG.icon('logout')}</button></div>
      </aside>
      <div class="main">
        <div class="topbar"><button class="btn icon" data-menu aria-label="Menú">${SG.icon('menu')}</button><b>${SG.esc(r.title)}</b><button class="btn sm top-out" data-logout title="Cerrar sesión" aria-label="Cerrar sesión">${SG.icon('logout')}<span>Salir</span></button></div>
        ${alertas.length && u.rol !== 'cliente' ? `<div class="panic-banner">${SG.icon('siren')} ${alertas.map(a => (a.tipo === 'Pánico' ? 'ALERTA DE PÁNICO' : a.tipo.toUpperCase()) + ': ' + SG.esc(SG.nombre('empleados', a.empleadoId)) + ' en ' + SG.esc(SG.nombre('instalaciones', a.instalacionId))).join(' · ')}<a class="btn sm" href="#/mapa">Ver en mapa</a><a class="btn sm" href="#/supervision">Atender</a></div>` : ''}
        <div class="page" data-page></div>
      </div></div>`;
    SG.$$('[data-logout]').forEach(b => b.onclick = SG.logout);
    SG.$('[data-menu]').onclick = () => SG.$('[data-side]').classList.toggle('open');
    SG.$$('.nav a').forEach(a => a.addEventListener('click', () => SG.$('[data-side]').classList.remove('open')));
    r.render(SG.$('[data-page]'), args, u);
    document.title = r.title + ' · Segurinort';
  };

  /* Cabecera de página estándar */
  SG.head = (title, sub, actions = '') => `<div class="page-head"><div><h1>${SG.esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="actions">${actions}</div></div>`;

  function renderLogin() {
    const us = SG.db.where('usuarios', u => u.activo);
    const ic = { admin: 'settings', supervisor: 'eye', guardia: 'phone', cliente: 'building' };
    app().innerHTML = `<div class="login"><div class="login-box">
      <div class="brand"><img class="logo-img" src="assets/logo-segurinort.webp" alt="Logo Segurinort" width="110" height="130"></div>
      <h1 style="text-align:center;font-size:26px">${SG.esc(SG.db.config().empresa)}</h1>
      <p class="muted" style="text-align:center;margin:6px 0 26px">Sistema de gestión de seguridad · ${SG.esc(SG.db.config().ciudad)}</p>
      <div class="grid g2">${us.map(u => `<div class="card role-card" data-u="${u.id}"><div class="ic">${SG.icon(ic[u.rol])}</div><div><b>${SG.esc(u.nombre)}</b><div class="muted small">${SG.ROLES[u.rol]} · ${SG.esc(u.email)}</div></div></div>`).join('')}</div>
      <p class="muted small" style="text-align:center;margin-top:22px">Modo demostración: elige un perfil para entrar. En producción cada usuario ingresa con su correo y contraseña.</p>
    </div></div>`;
    SG.$$('[data-u]').forEach(c => c.onclick = () => SG.login(c.dataset.u));
  }

  /* ---------- Arranque ---------- */
  let queued = false;
  const rerender = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; if (SG.modalOpen()) SG._dirty = true; else SG.render(); }); };
  SG.rerender = rerender;

  window.addEventListener('DOMContentLoaded', () => {
    SG.db.load();
    SG.db.onChange(rerender);
    window.addEventListener('hashchange', () => { window.scrollTo(0, 0); SG.render(); });
    // Cambios hechos en otra pestaña (por ejemplo, la app del guardia abierta al lado)
    window.addEventListener('storage', e => { if (e.key && e.key.startsWith('segurinort')) { SG.db.load(); rerender(); } });
    // Refresco periódico de vistas en vivo
    setInterval(() => { const p = location.hash; if ((p.includes('supervision') || p === '' || p === '#/' || p.includes('inicio')) && !SG.modalOpen()) SG.render(); }, 30000);
    SG.render();
  });
})(window.SG);
