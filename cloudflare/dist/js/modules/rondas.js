/* Módulo 4 — Rondas con código QR */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  const nuevoCodigo = () => {
    let c; do { c = Math.random().toString(36).slice(2, 8).toUpperCase(); } while (db.all('puntos').some(p => p.codigo === c));
    return c;
  };
  SG.qrTexto = p => 'SEGURINORT:' + p.codigo;

  SG.route({
    path: 'rondas', title: 'Rondas QR', icon: 'qr', group: 'Operación', roles: ['admin', 'supervisor'],
    render(el) {
      const insts = db.where('instalaciones', i => i.activa !== false);
      const st = SG.keep('rondas', { inst: insts[0] && insts[0].id });
      if (!insts.find(i => i.id === st.inst)) st.inst = insts[0] && insts[0].id;
      const inst = db.get('instalaciones', st.inst);
      if (!inst) { el.innerHTML = SG.head('Rondas QR') + '<div class="card empty">Primero crea una instalación.</div>'; return; }
      const pts = db.where('puntos', p => p.instalacionId === inst.id);
      const desde = d.addDays(d.today(), -6);
      const turnos = db.where('turnos', t => t.instalacionId === inst.id && t.fecha >= desde && d.span(t)[0] <= new Date())
        .sort((a, b) => (b.fecha + b.inicio).localeCompare(a.fecha + a.inicio));
      const cum7 = SG.cumplimiento(turnos);
      const scans = db.where('rondas', r => r.instalacionId === inst.id).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 40);

      el.innerHTML = SG.head('Rondas QR', 'Cada punto de control tiene un código QR. El guardia lo escanea con su celular y queda registrada la hora, el GPS y quién la hizo.',
        `<a class="btn" href="#/qr/${inst.id}">${SG.icon('print')}Imprimir códigos QR</a><button class="btn primary" data-add>${SG.icon('plus')}Nuevo punto</button>`) + `
        <div class="toolbar"><select data-inst>${insts.map(i => `<option value="${i.id}" ${i.id === st.inst ? 'selected' : ''}>${esc(i.nombre)} — ${esc(SG.nombre('clientes', i.clienteId))}</option>`).join('')}</select>
          <span class="muted">${inst.rondasPorTurno || 0} rondas por turno · ${pts.length} puntos</span></div>
        <div class="grid g3">
          <div class="card kpi"><div class="lbl">Cumplimiento últimos 7 días</div><div class="val">${cum7.pct === null ? '—' : cum7.pct + '%'}</div><div class="progress ${SG.pctCls(cum7.pct)} mt"><i style="width:${cum7.pct || 0}%"></i></div></div>
          <div class="card kpi"><div class="lbl">Marcaciones (7 días)</div><div class="val">${cum7.hechas}</div><div class="sub">de ${cum7.esperadas} esperadas</div></div>
          <div class="card kpi"><div class="lbl">Última marcación</div><div class="val" style="font-size:18px;margin-top:10px">${scans[0] ? d.fmtDT(scans[0].t) : '—'}</div><div class="sub">${scans[0] ? esc(SG.nombre('puntos', scans[0].puntoId) + ' · ' + SG.nombre('empleados', scans[0].empleadoId)) : ''}</div></div>
        </div>
        <h2 class="mt" style="margin-bottom:10px">Puntos de control</h2>
        <div class="grid g4">${pts.map(p => `<div class="card qr-card"><div>${SG.qrSVG(SG.qrTexto(p))}</div><b>${esc(p.nombre)}</b><div class="muted small">Código ${p.codigo}</div>
          <div class="row" style="justify-content:center;margin-top:8px"><button class="btn sm" data-edit="${p.id}">${SG.icon('edit')}Editar</button></div></div>`).join('') || '<div class="card empty span2">Sin puntos de control. Agrega el primero.</div>'}</div>
        <div class="grid g2 mt">
          <div class="card"><div class="card-head"><h2>Cumplimiento por turno · 7 días</h2></div><div class="table-wrap"><table><thead><tr><th>Turno</th><th>Guardia</th><th>Marcaciones</th><th></th><th></th></tr></thead><tbody>
            ${turnos.slice(0, 20).map(t => { const c = SG.cumplimiento([t]); return `<tr><td class="nowrap">${d.dayName(t.fecha)} ${d.fmt(t.fecha)}<div class="muted small">${t.inicio}–${t.fin}</div></td><td>${esc(SG.nombre('empleados', t.empleadoId))}</td><td>${c.hechas} / ${c.esperadas}</td><td>${c.pct === null ? '' : SG.chip(c.pct + '%', SG.pctCls(c.pct))}</td><td><a class="btn sm" href="#/mapa/rondas/${t.id}" title="Ver las rondas de este turno en el mapa">${SG.icon('pin')}Mapa</a></td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">Sin turnos</td></tr>'}
          </tbody></table></div></div>
          <div class="card"><div class="card-head"><h2>Últimas marcaciones</h2></div><div class="table-wrap"><table><thead><tr><th>Fecha y hora</th><th>Punto</th><th>Guardia</th><th>Distancia al punto</th><th>GPS</th></tr></thead><tbody>
            ${scans.slice(0, 20).map(r => `<tr><td class="nowrap">${d.fmtDT(r.t)}</td><td>${esc(SG.nombre('puntos', r.puntoId))}</td><td>${esc(SG.nombre('empleados', r.empleadoId))}</td><td>${(dm => dm == null ? '<span class="muted small">—</span>' : SG.rondaLejos(r) ? SG.chip('Lejos: ' + SG.num(dm) + ' m', 'bad') : SG.chip(dm + ' m', 'ok'))(SG.distRonda(r))}</td><td class="small">${SG.mapLink(r.lat, r.lng)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sin marcaciones</td></tr>'}
          </tbody></table></div></div>
        </div>`;

      SG.$('[data-inst]', el).onchange = e => { st.inst = e.target.value; SG.render(); };
      const fields = [{ name: 'nombre', label: 'Nombre del punto', required: true, full: true, placeholder: 'Ej: Acceso principal' },
        { name: 'lat', label: 'Latitud', type: 'number', step: 'any', help: 'Opcional. Para verlo en el mapa y en el terreno 3D (clic derecho en Google Maps para copiar).' },
        { name: 'lng', label: 'Longitud', type: 'number', step: 'any' }];
      SG.$('[data-add]', el).onclick = () => SG.formModal({ title: 'Nuevo punto de control', fields, onSave: v => { db.insert('puntos', { instalacionId: inst.id, nombre: v.nombre, lat: v.lat, lng: v.lng, codigo: nuevoCodigo() }); SG.toast('Punto creado'); } });
      SG.$$('[data-edit]', el).forEach(b => b.onclick = () => {
        const p = db.get('puntos', b.dataset.edit);
        SG.formModal({ title: 'Editar punto', fields, values: p, onSave: v => { db.update('puntos', p.id, v); }, onDelete: () => db.remove('puntos', p.id) });
      });
    }
  });

  /* Hoja imprimible de códigos QR */
  SG.route({
    path: 'qr', title: 'Códigos QR', bare: true, roles: ['admin', 'supervisor'],
    render(el, [instId]) {
      const inst = db.get('instalaciones', instId); if (!inst) return SG.go('rondas');
      const pts = db.where('puntos', p => p.instalacionId === inst.id);
      el.innerHTML = `<div class="page" style="margin:0 auto">
        <div class="page-head no-print"><div><a href="#/rondas" class="small">← Volver a rondas</a><h1>Códigos QR · ${esc(inst.nombre)}</h1><p>Imprime, recorta y pega cada código en su punto (idealmente plastificado).</p></div><div><button class="btn primary" onclick="print()">${SG.icon('print')}Imprimir</button></div></div>
        <div class="grid g3 qr-sheet">${pts.map(p => `<div class="card qr-card"><div class="muted small">${esc(SG.db.config().empresa)} · ${esc(inst.nombre)}</div>${SG.qrSVG(SG.qrTexto(p), 6)}<h2>${esc(p.nombre)}</h2><div class="muted">Código: <b>${p.codigo}</b></div></div>`).join('')}</div></div>`;
      SG.$$('.qr-card svg', el).forEach(s => { s.style.width = '180px'; s.style.height = '180px'; });
    }
  });
})(window.SG);
