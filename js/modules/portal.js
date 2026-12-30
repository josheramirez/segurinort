/* Módulo 8 — Portal del cliente e informe mensual */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  /* Datos de un cliente para un mes (YYYY-MM) */
  SG.datosCliente = (cliId, ym) => {
    const insts = db.where('instalaciones', i => i.clienteId === cliId);
    const ids = new Set(insts.map(i => i.id));
    const turnos = db.where('turnos', t => ids.has(t.instalacionId) && d.ym(t.fecha) === ym);
    const cum = SG.cumplimiento(turnos);
    const novs = db.where('novedades', n => ids.has(n.instalacionId) && n.visibleCliente && d.ym(d.ymd(new Date(n.fechaHora))) === ym).sort((a, b) => b.fechaHora.localeCompare(a.fechaHora));
    const vuelos = db.where('vuelos', v => ids.has(v.instalacionId) && d.ym(v.fecha) === ym && v.estado === 'Realizado');
    const visitas = db.where('visitas', v => ids.has(v.instalacionId) && d.ym(v.fecha) === ym);
    const horas = turnos.reduce((s, t) => s + d.hours(t.inicio, t.fin), 0);
    const porInst = insts.map(i => ({ i, c: SG.cumplimiento(turnos.filter(t => t.instalacionId === i.id)) }));
    return { insts, turnos, cum, novs, vuelos, visitas, horas, porInst };
  };

  const mesesOpts = (sel) => {
    let out = '', x = d.parse(d.today().slice(0, 8) + '01');
    for (let k = 0; k < 12; k++) { const ym = d.ymd(x).slice(0, 7); out += `<option value="${ym}" ${ym === sel ? 'selected' : ''}>${d.monthName(x.getMonth())} ${x.getFullYear()}</option>`; x.setMonth(x.getMonth() - 1); }
    return out;
  };

  SG.route({
    path: 'portal', title: 'Portal del cliente', icon: 'building', group: 'Clientes', roles: ['admin', 'supervisor', 'cliente'],
    render(el, args, u) {
      const st = SG.keep('portal', { cli: db.all('clientes')[0] && db.all('clientes')[0].id, ym: d.today().slice(0, 7) });
      const cliId = u.rol === 'cliente' ? u.clienteId : st.cli;
      const cli = db.get('clientes', cliId);
      if (!cli) { el.innerHTML = '<div class="empty">Cliente no encontrado.</div>'; return; }
      const D = SG.datosCliente(cli.id, st.ym);
      el.innerHTML = SG.head(u.rol === 'cliente' ? 'Bienvenido, ' + u.nombre.split(' ')[0] : 'Portal del cliente', u.rol === 'cliente' ? esc(cli.razonSocial) + ' · servicio de seguridad de ' + esc(db.config().empresa) : 'Así ve el cliente su servicio. Crea un usuario con rol "Cliente" para darle acceso.',
        `<a class="btn primary" href="#/informe/${cli.id}/${st.ym}">${SG.icon('print')}Informe mensual PDF</a>`) + `
        <div class="toolbar">
          ${u.rol !== 'cliente' ? `<select data-cli>${db.all('clientes').map(c => `<option value="${c.id}" ${c.id === cli.id ? 'selected' : ''}>${esc(c.razonSocial)}</option>`).join('')}</select>` : ''}
          <select data-ym>${mesesOpts(st.ym)}</select>
        </div>
        <div class="grid g4">
          <div class="card kpi"><div class="lbl">${SG.icon('clock')}Horas de servicio</div><div class="val">${SG.num(D.horas)}</div><div class="sub">${D.turnos.length} turnos programados</div></div>
          <div class="card kpi ${D.cum.pct !== null && D.cum.pct >= 90 ? 'ok' : ''}"><div class="lbl">${SG.icon('qr')}Cumplimiento de rondas</div><div class="val">${D.cum.pct === null ? '—' : D.cum.pct + '%'}</div><div class="sub">${D.cum.hechas} marcaciones QR</div></div>
          <div class="card kpi"><div class="lbl">${SG.icon('alert')}Novedades</div><div class="val">${D.novs.length}</div><div class="sub">${D.novs.filter(n => n.estado === 'Abierta').length} abiertas</div></div>
          <div class="card kpi"><div class="lbl">${SG.icon('drone')}Vuelos de dron</div><div class="val">${D.vuelos.length}</div><div class="sub">${D.visitas.length} visitas de supervisión</div></div>
        </div>
        <div class="grid g2 mt">
          <div class="card"><div class="card-head"><h2>Rondas por instalación</h2></div><div class="card-pad">${SG.hbars(D.porInst.map(x => ({ label: x.i.nombre, value: x.c.pct || 0 })), { suffix: '%', max: 100, cls: i => SG.pctCls(i.value) })}</div></div>
          <div class="card"><div class="card-head"><h2>Vigilancia aérea</h2></div><div class="list">${D.vuelos.slice(0, 6).map(v => `<div class="li"><div class="avatar">${SG.icon('drone')}</div><div class="grow"><div class="t">${esc(v.objetivo)}</div><div class="s">${d.fmt(v.fecha)} · ${esc(SG.nombre('instalaciones', v.instalacionId))} · ${v.duracionMin} min</div><div class="s">${esc(v.hallazgos)}</div></div></div>`).join('') || '<div class="empty">Sin vuelos este mes.</div>'}</div></div>
        </div>
        <div class="card mt"><div class="card-head"><h2>Novedades del mes</h2></div><div class="list">${D.novs.map(n => `<div class="li click" data-n="${n.id}" style="cursor:pointer"><span class="dot ${n.gravedad === 'Alta' ? 'bad' : n.gravedad === 'Media' ? 'warn' : ''}"></span><div class="grow"><div class="t">${esc(n.tipo)}</div><div class="s">${d.fmtDT(n.fechaHora)} · ${esc(SG.nombre('instalaciones', n.instalacionId))}</div></div>${SG.estadoChip(n.estado)}</div>`).join('') || '<div class="empty">Sin novedades este mes ✔</div>'}</div></div>`;
      if (SG.$('[data-cli]', el)) SG.$('[data-cli]', el).onchange = e => { st.cli = e.target.value; SG.render(); };
      SG.$('[data-ym]', el).onchange = e => { st.ym = e.target.value; SG.render(); };
      SG.$$('[data-n]', el).forEach(x => x.onclick = () => SG.verNovedad(db.get('novedades', x.dataset.n)));
    }
  });

  /* Informe imprimible (Guardar como PDF desde el diálogo de impresión) */
  SG.route({
    path: 'informe', title: 'Informe mensual', bare: true, roles: ['admin', 'supervisor', 'cliente'],
    render(el, [cliId, ym], u) {
      if (u.rol === 'cliente') cliId = u.clienteId;
      const cli = db.get('clientes', cliId); if (!cli || !/^\d{4}-\d{2}$/.test(ym || '')) return SG.go('portal');
      const D = SG.datosCliente(cli.id, ym), cfg = db.config();
      const [y, m] = ym.split('-').map(Number);
      const porTipo = {}; D.novs.forEach(n => porTipo[n.tipo] = (porTipo[n.tipo] || 0) + 1);
      el.innerHTML = `<div class="no-print" style="max-width:860px;margin:20px auto 0;display:flex;gap:8px;padding:0 20px"><a class="btn" href="#/portal">← Volver</a><span style="flex:1"></span><button class="btn primary" onclick="print()">${SG.icon('print')}Imprimir / Guardar PDF</button></div>
      <div class="report card" style="margin-top:14px">
        <div class="rh"><div><div class="row"><img src="assets/logo-segurinort-sm.webp" alt="Logo Segurinort" width="40" height="47"><b style="font-size:16px">${esc(cfg.empresa)}</b></div><h1 style="margin-top:14px">Informe mensual de servicio</h1><p class="muted" style="margin:4px 0 0">${d.monthName(m - 1)} ${y}</p></div>
          <div class="right small"><b>${esc(cli.razonSocial)}</b><br>RUT ${esc(cli.rut)}<br>${esc(cli.contacto || '')}<br><span class="muted">Emitido ${d.fmt(d.today())}</span></div></div>
        <div class="grid g4">
          <div class="card kpi"><div class="lbl">Horas de servicio</div><div class="val">${SG.num(D.horas)}</div></div>
          <div class="card kpi"><div class="lbl">Cumplimiento rondas</div><div class="val">${D.cum.pct === null ? '—' : D.cum.pct + '%'}</div></div>
          <div class="card kpi"><div class="lbl">Novedades</div><div class="val">${D.novs.length}</div></div>
          <div class="card kpi"><div class="lbl">Vuelos de dron</div><div class="val">${D.vuelos.length}</div></div>
        </div>
        <section><h2>Rondas por instalación</h2><table><thead><tr><th>Instalación</th><th>Turnos</th><th>Marcaciones</th><th>Cumplimiento</th></tr></thead><tbody>
          ${D.porInst.map(x => `<tr><td>${esc(x.i.nombre)}</td><td>${D.turnos.filter(t => t.instalacionId === x.i.id).length}</td><td>${x.c.hechas} / ${x.c.esperadas}</td><td>${x.c.pct === null ? '—' : x.c.pct + '%'}</td></tr>`).join('')}</tbody></table></section>
        <section><h2>Novedades por tipo</h2>${Object.keys(porTipo).length ? `<table><tbody>${Object.entries(porTipo).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="right"><b>${v}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Sin novedades en el período.</p>'}</section>
        <section><h2>Detalle de novedades</h2>${D.novs.length ? `<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Instalación</th><th>Descripción</th><th>Estado</th></tr></thead><tbody>${D.novs.map(n => `<tr><td class="nowrap">${d.fmtDT(n.fechaHora)}</td><td>${esc(n.tipo)}</td><td>${esc(SG.nombre('instalaciones', n.instalacionId))}</td><td>${esc(n.descripcion)}${n.resolucion ? `<div class="muted small">Resolución: ${esc(n.resolucion)}</div>` : ''}</td><td>${esc(n.estado)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">—</p>'}</section>
        ${D.vuelos.length ? `<section><h2>Vigilancia aérea con drones</h2><table><thead><tr><th>Fecha</th><th>Instalación</th><th>Objetivo</th><th>Duración</th><th>Hallazgos</th></tr></thead><tbody>${D.vuelos.map(v => `<tr><td>${d.fmt(v.fecha)}</td><td>${esc(SG.nombre('instalaciones', v.instalacionId))}</td><td>${esc(v.objetivo)}</td><td>${v.duracionMin} min</td><td>${esc(v.hallazgos)}</td></tr>`).join('')}</tbody></table></section>` : ''}
        <section><h2>Supervisión</h2><p>${D.visitas.length} visitas de supervisión realizadas en el período${D.visitas.length ? ': ' + D.visitas.map(v => d.fmt(v.fecha)).join(', ') : ''}.</p></section>
        <p class="muted small" style="margin-top:30px;border-top:1px solid var(--line);padding-top:12px">${esc(cfg.empresa)} · ${esc(cfg.ciudad)} · Informe generado automáticamente por el sistema de gestión.</p>
      </div>`;
    }
  });
})(window.SG);
