/* Inicio — resumen del día */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  SG.route({
    path: 'inicio', title: 'Inicio', icon: 'home', group: 'General', roles: ['admin', 'supervisor'],
    render(el, args, u) {
      const hoy = d.today();
      const activos = db.where('empleados', e => e.estado === 'Activo');
      const ahora = SG.turnosAhora();
      const puestosAhora = db.where('instalaciones', i => i.activa !== false).filter(i => {
        const now = new Date();
        return SG.plantillas(i).some(p => { const t = { fecha: hoy, inicio: p.inicio, fin: p.fin }; const [s, e] = d.span(t); const t2 = { fecha: d.addDays(hoy, -1), inicio: p.inicio, fin: p.fin }; const [s2, e2] = d.span(t2); return (s <= now && now < e) || (s2 <= now && now < e2); });
      });
      const turnosHoy = db.where('turnos', t => t.fecha === hoy || (t.fecha === d.addDays(hoy, -1) && d.span(t)[1] > d.parse(hoy)));
      const cum = SG.cumplimiento(turnosHoy);
      const abiertas = db.where('novedades', n => n.estado === 'Abierta');
      const venc = SG.vencimientos(30);
      const sinCubrir = SG.sinCubrir(7);
      const ultimas = db.all('novedades').filter(n => n.tipo !== 'Entrega de turno').slice(0, 6);
      const lastScan = instId => { const r = db.all('rondas').filter(x => x.instalacionId === instId).reduce((a, b) => !a || b.t > a.t ? b : a, null); return r ? d.fmtDT(r.t) : '—'; };

      el.innerHTML = SG.head('Hola, ' + u.nombre.split(' ')[0], `${d.dayName(hoy)} ${d.fmt(hoy)} · Resumen de la operación`,
        `<a class="btn" href="#/turnos">${SG.icon('calendar')}Turnos</a><a class="btn primary" href="#/novedades">${SG.icon('plus')}Registrar novedad</a>`) + `
        <div class="grid g5">
          <div class="card kpi"><div class="lbl">${SG.icon('users')}Personal activo</div><div class="val">${activos.length}</div><div class="sub">${activos.filter(e => e.cargo === 'Guardia').length} guardias</div></div>
          <div class="card kpi ${ahora.length < puestosAhora.length ? 'bad' : ''}"><div class="lbl">${SG.icon('shield')}En turno ahora</div><div class="val">${ahora.length}<span class="muted" style="font-size:15px"> / ${puestosAhora.length}</span></div><div class="sub">puestos cubiertos</div></div>
          <div class="card kpi ${cum.pct !== null && cum.pct < 80 ? 'bad' : 'ok'}"><div class="lbl">${SG.icon('qr')}Rondas hoy</div><div class="val">${cum.pct === null ? '—' : cum.pct + '%'}</div><div class="sub">${cum.hechas} de ${cum.esperadas} marcaciones</div></div>
          <div class="card kpi ${abiertas.length ? 'bad' : ''}"><div class="lbl">${SG.icon('alert')}Novedades abiertas</div><div class="val">${abiertas.length}</div><div class="sub">por resolver</div></div>
          <div class="card kpi"><div class="lbl">${SG.icon('clock')}Vencimientos</div><div class="val">${venc.length}</div><div class="sub">en 30 días o vencidos</div></div>
        </div>
        <div class="grid g2 mt">
          <div class="card"><div class="card-head"><h2>En turno ahora</h2><a href="#/supervision" class="small">Panel en vivo →</a></div>
            <div class="list">${ahora.length ? ahora.map(t => `<div class="li"><div class="avatar">${SG.initials(SG.nombre('empleados', t.empleadoId))}</div><div class="grow"><div class="t">${esc(SG.nombre('empleados', t.empleadoId))}</div><div class="s">${esc(SG.nombre('instalaciones', t.instalacionId))} · ${t.inicio}–${t.fin}</div></div><div class="s right">Última ronda<br>${lastScan(t.instalacionId)}</div></div>`).join('') : '<div class="empty">Nadie en turno en este momento.</div>'}</div></div>
          <div class="card"><div class="card-head"><h2>Vencimientos próximos</h2><span class="muted small">OS-10, cursos, DGAC, mantenciones</span></div>
            <div class="list">${venc.slice(0, 8).map(v => `<a class="li" href="${v.link}" style="color:inherit"><span class="dot ${v.dias < 0 ? 'bad' : v.dias <= 15 ? 'warn' : 'ok'}"></span><div class="grow"><div class="t">${esc(v.que)}</div><div class="s">${esc(v.quien)}</div></div>${SG.venceChip(v.fecha)}</a>`).join('') || '<div class="empty">Sin vencimientos cercanos 🎉</div>'}
            ${venc.length > 8 ? `<div class="li muted small">… y ${venc.length - 8} más</div>` : ''}</div></div>
          <div class="card"><div class="card-head"><h2>Turnos sin cubrir · próximos 7 días</h2><a href="#/turnos" class="small">Planificar →</a></div>
            <div class="list">${sinCubrir.slice(0, 8).map(x => `<div class="li"><span class="dot bad"></span><div class="grow"><div class="t">${esc(x.inst.nombre)}</div><div class="s">${d.dayName(x.fecha)} ${d.fmt(x.fecha)} · ${x.plantilla.label}</div></div>${SG.chip('Sin guardia', 'bad')}</div>`).join('') || '<div class="empty">Todos los turnos están cubiertos ✔</div>'}
            ${sinCubrir.length > 8 ? `<div class="li muted small">… y ${sinCubrir.length - 8} más</div>` : ''}</div></div>
          <div class="card"><div class="card-head"><h2>Últimas novedades</h2><a href="#/novedades" class="small">Ver todas →</a></div>
            <div class="list">${ultimas.map(n => `<div class="li"><span class="dot ${n.gravedad === 'Alta' ? 'bad' : n.gravedad === 'Media' ? 'warn' : ''}"></span><div class="grow"><div class="t">${esc(n.tipo)}</div><div class="s">${esc(SG.nombre('instalaciones', n.instalacionId))} · ${d.fmtDT(n.fechaHora)}</div></div>${SG.estadoChip(n.estado)}</div>`).join('') || '<div class="empty">Sin novedades.</div>'}</div></div>
        </div>`;
    }
  });
})(window.SG);
