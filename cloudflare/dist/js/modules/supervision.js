/* Módulo 7 — Supervisión: panel en vivo, alertas de pánico y visitas a puestos */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;
  const CHECK = [['presentacion', 'Presentación personal'], ['uniforme', 'Uniforme y credencial visibles'], ['libro', 'Libro de novedades al día'], ['consignas', 'Conoce las consignas'], ['equipos', 'Radio y equipos operativos']];

  const visitaFields = [
    { name: 'fecha', label: 'Fecha', type: 'date', required: true, list: true },
    { name: 'hora', label: 'Hora', type: 'time', list: true },
    { name: 'instalacionId', label: 'Instalación', type: 'ref', col: 'instalaciones', required: true, list: true },
    { name: 'supervisorId', label: 'Supervisor', type: 'ref', col: 'empleados', required: true, list: true, filter: e => e.cargo === 'Supervisor' && e.estado === 'Activo' },
    ...CHECK.map(([name, label]) => ({ name, label, type: 'checkbox' })),
    { name: 'nota', label: 'Resultado', hideForm: true, list: true, show: r => { const ok = CHECK.filter(([k]) => r[k]).length; return SG.chip(ok + '/' + CHECK.length, ok === CHECK.length ? 'ok' : ok >= 3 ? 'warn' : 'bad'); } },
    { name: 'observaciones', label: 'Observaciones', type: 'textarea', list: true },
    { name: 'fotos', label: 'Fotos', type: 'images' }
  ];

  SG.route({
    path: 'supervision', title: 'Supervisión', icon: 'eye', group: 'Operación', roles: ['admin', 'supervisor'],
    render(el, args, u) {
      const st = SG.keep('supervision', { tab: 'vivo' });
      const alertas = db.where('alertas', a => a.estado === 'Activa');
      el.innerHTML = SG.head('Supervisión', 'Panel en vivo (se actualiza solo cada 30 s), alertas de pánico y visitas a los puestos.') + '<div class="tabs" data-tabs></div><div data-body></div>';
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'vivo', label: 'Panel en vivo' }, { id: 'alertas', label: `Alertas${alertas.length ? ' (' + alertas.length + ')' : ''}` }, { id: 'visitas', label: 'Visitas a puestos' }], t, show);
        if (t === 'vivo') vivo(body);
        else if (t === 'alertas') listaAlertas(body, u);
        else SG.crud(body, {
          col: 'visitas', fields: visitaFields, newLabel: 'Registrar visita', wide: true, sort: (a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora),
          defaults: () => { const now = new Date(); const sup = db.get('empleados', u.empleadoId); return Object.assign({ fecha: d.today(), hora: d.hm(now.toISOString()), supervisorId: sup && sup.cargo === 'Supervisor' ? sup.id : '' }, Object.fromEntries(CHECK.map(([k]) => [k, true]))); },
          filters: [{ name: 'instalacionId', label: 'Instalación', options: () => db.all('instalaciones').map(i => ({ value: i.id, label: i.nombre })) }]
        });
      };
      show(alertas.length ? 'alertas' : st.tab);
    }
  });

  function vivo(el) {
    const now = new Date(), hoy = d.today();
    const insts = db.where('instalaciones', i => i.activa !== false);
    const ahora = SG.turnosAhora();
    el.innerHTML = `<div class="grid g3">${insts.map(i => {
      const ts = ahora.filter(t => t.instalacionId === i.id);
      const deberia = SG.plantillas(i).some(p => [hoy, d.addDays(hoy, -1)].some(f => { const [s, e] = d.span({ fecha: f, inicio: p.inicio, fin: p.fin }); return s <= now && now < e; }));
      const c = SG.cumplimiento(ts);
      const last = db.all('rondas').filter(r => r.instalacionId === i.id).reduce((a, b) => !a || b.t > a.t ? b : a, null);
      const minSin = last ? Math.round((now - new Date(last.t)) / 6e4) : null;
      const intervalo = Math.max(60, Math.round(12 * 60 / Math.max(1, i.rondasPorTurno || 1)));
      const atrasada = ts.length && minSin !== null && minSin > intervalo + 30;
      const abiertas = db.where('novedades', n => n.instalacionId === i.id && n.estado === 'Abierta').length;
      const estado = !deberia ? ['Fuera de horario', ''] : !ts.length ? ['SIN GUARDIA', 'bad'] : atrasada ? ['Ronda atrasada', 'warn'] : ['Operando normal', 'ok'];
      return `<div class="card"><div class="card-head"><div><h3>${esc(i.nombre)}</h3><div class="muted small">${esc(SG.nombre('clientes', i.clienteId))}</div></div>${SG.chip(estado[0], estado[1])}</div>
        <div class="card-pad">
          ${ts.map(t => `<div class="row" style="margin-bottom:8px"><div class="avatar">${SG.initials(SG.nombre('empleados', t.empleadoId))}</div><div><b>${esc(SG.nombre('empleados', t.empleadoId))}</b><div class="muted small">${t.inicio}–${t.fin}</div></div></div>`).join('') || `<p class="muted" style="margin-top:0">${deberia ? 'No hay guardia asignado en este horario.' : 'Sin turno en este horario.'}</p>`}
          <div class="row small" style="justify-content:space-between"><span class="muted">Rondas del turno</span><b>${c.pct === null ? '—' : c.hechas + '/' + c.esperadas}</b></div>
          <div class="progress ${SG.pctCls(c.pct)}" style="margin:6px 0 10px"><i style="width:${c.pct || 0}%"></i></div>
          <div class="row small" style="justify-content:space-between"><span class="muted">Última ronda</span><span>${last ? (minSin < 60 ? 'hace ' + minSin + ' min' : d.fmtDT(last.t)) : '—'}</span></div>
          <div class="row small" style="justify-content:space-between;margin-top:4px"><span class="muted">Novedades abiertas</span>${abiertas ? SG.chip(abiertas, 'bad') : '<span>0</span>'}</div>
        </div></div>`;
    }).join('')}</div><p class="muted small mt">Actualizado ${d.hm(now.toISOString())}. "Ronda atrasada" = pasó más tiempo que el intervalo esperado entre rondas + 30 min.</p>`;
  }

  function listaAlertas(el, u) {
    const rows = db.all('alertas').slice().sort((a, b) => b.fechaHora.localeCompare(a.fechaHora));
    el.innerHTML = `<div class="card"><div class="list">${rows.map(a => `<div class="li" style="${a.estado === 'Activa' ? 'background:var(--bad-soft)' : ''}">
      <div class="avatar" style="background:${a.estado === 'Activa' ? 'var(--bad)' : 'var(--line-2)'};color:${a.estado === 'Activa' ? '#fff' : 'var(--muted)'}">${SG.icon('siren')}</div>
      <div class="grow"><div class="t">${esc(a.tipo)} · ${esc(SG.nombre('empleados', a.empleadoId))}</div><div class="s">${esc(SG.nombre('instalaciones', a.instalacionId))} · ${d.fmtDT(a.fechaHora)} · ${SG.mapLink(a.lat, a.lng)}${a.atendidaPor ? ' · atendida por ' + esc(a.atendidaPor) : ''}${a.obs ? ' · ' + esc(a.obs) : ''}</div></div>
      ${SG.estadoChip(a.estado)}${a.estado === 'Activa' ? `<button class="btn primary sm" data-at="${a.id}">Marcar atendida</button>` : ''}</div>`).join('') || '<div class="empty">Sin alertas registradas.</div>'}</div></div>
      <p class="muted small mt">Las alertas llegan desde el botón de pánico de la App del guardia. En esta versión aparecen en los navegadores del mismo equipo; con un servidor en línea llegarían a cualquier celular o computador (y podrían enviar SMS o WhatsApp).</p>`;
    SG.$$('[data-at]', el).forEach(b => b.onclick = () => {
      const obs = prompt('¿Qué ocurrió? (observación)', ''); if (obs === null) return;
      db.update('alertas', b.dataset.at, { estado: 'Atendida', atendidaPor: u.nombre, obs });
      SG.toast('Alerta cerrada');
    });
  }
})(window.SG);
