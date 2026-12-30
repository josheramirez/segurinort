/* Telemetría en terreno — mapa en vivo, recorridos y vehículos (GPS con Traccar) */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;
  const RECIENTE = 30 * 6e4;   // una posición de hace más de 30 min ya no se considera "en vivo"
  const C = { ok: '#12a150', bad: '#e5383b', warn: '#c27a00', veh: '#2f6bff', off: '#9aa1ad', inst: '#1f8a49' };

  /* ---------- Traccar: plataforma GPS gratuita y de código abierto ----------
   * Lee las últimas posiciones de los equipos GPS de las camionetas.
   * En el servidor Traccar hay que permitir este origen: <entry key='web.origin'>*</entry> en traccar.xml */
  SG.traccarSync = async () => {
    const c = db.config();
    if (!c.traccarUrl) return { ok: false, msg: 'Traccar no está configurado.' };
    const vs = db.where('vehiculos', v => v.traccarId !== '' && v.traccarId != null);
    if (!vs.length) return { ok: false, msg: 'Ningún vehículo tiene ID de equipo Traccar.' };
    try {
      const r = await fetch(c.traccarUrl.replace(/\/+$/, '') + '/api/positions', { headers: { Authorization: 'Basic ' + btoa(c.traccarUser + ':' + c.traccarPass), Accept: 'application/json' } });
      if (!r.ok) return { ok: false, msg: 'Traccar respondió ' + r.status + (r.status === 401 ? ' (usuario o contraseña incorrectos)' : '') };
      const pos = await r.json();
      let n = 0;
      pos.forEach(p => {
        const v = vs.find(x => String(x.traccarId) === String(p.deviceId)); if (!v) return;
        if (db.all('posiciones').some(x => x.traccarPosId === p.id)) return;
        db.data.posiciones.push({ id: SG.uid(), vehiculoId: v.id, t: new Date(p.fixTime || p.deviceTime).toISOString(), lat: p.latitude, lng: p.longitude, vel: Math.round((p.speed || 0) * 1.852), traccarPosId: p.id });
        n++;
      });
      if (n) db.save();
      SG.keep('traccar', {}).ultima = new Date().toISOString();
      return { ok: true, msg: n + ' posiciones nuevas' };
    } catch (e) {
      return { ok: false, msg: 'No se pudo conectar con Traccar (revisa la dirección y que el servidor permita este origen).' };
    }
  };

  const vehFields = [
    { name: 'patente', label: 'Patente', required: true, list: true, show: r => `<b>${esc(r.patente)}</b><div class="muted small">${esc(r.descripcion || '')}</div>` },
    { name: 'descripcion', label: 'Descripción', placeholder: 'Ej: Camioneta de patrullaje' },
    { name: 'conductorId', label: 'Conductor habitual', type: 'ref', col: 'empleados', list: true, filter: e => e.estado === 'Activo' },
    { name: 'traccarId', label: 'ID del equipo en Traccar', list: true, help: 'El número "ID" que muestra Traccar para el GPS instalado en este vehículo.' },
    { name: 'estado', label: 'Estado', type: 'select', required: true, list: true, chip: true, options: ['Operativo', 'En reparación', 'De baja'] },
    { name: 'ultima', label: 'Última posición', hideForm: true, list: true, show: r => { const p = SG.ultimaPos('posiciones', 'vehiculoId', r.id); return p ? d.fmtDT(p.t) + (p.vel ? ` · ${p.vel} km/h` : ' · detenido') : '<span class="muted">—</span>'; } }
  ];

  SG.route({
    path: 'mapa', title: 'Mapa en vivo', icon: 'pin', group: 'Operación', roles: ['admin', 'supervisor'],
    render(el, args) {
      const st = SG.keep('mapa', { tab: 'vivo' });
      if (!['vivo', 'rondas', 'rec', 'veh'].includes(st.tab)) st.tab = 'vivo';
      // Enlace directo a las rondas de un turno: #/mapa/rondas/<turnoId>
      if (args && args[0] === 'rondas') {
        st.tab = 'rondas';
        const t = args[1] && db.get('turnos', args[1]);
        if (t) Object.assign(SG.keep('mapa-rondas', {}), { inst: t.instalacionId, turno: t.id, vuelta: 0 });
        history.replaceState(null, '', '#/mapa');
      }
      el.innerHTML = SG.head('Mapa en vivo', 'Guardias en turno, camionetas y alertas sobre el mapa. Las instalaciones muestran su geocerca (perímetro permitido).') + '<div class="tabs" data-tabs></div><div data-body></div>';
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'vivo', label: 'En vivo' }, { id: 'rondas', label: 'Rondas' }, { id: 'rec', label: 'Recorridos' }, { id: 'veh', label: 'Vehículos y Traccar' }], t, show);
        if (t === 'vivo') vivo(body);
        else if (t === 'rondas') rondasMapa(body);
        else if (t === 'rec') recorridos(body);
        else vehiculos(body);
      };
      show(st.tab);
    }
  });

  function geocercas(m) {
    db.where('instalaciones', i => i.activa !== false && i.lat !== '' && i.lat != null).forEach(i => {
      L.circle([Number(i.lat), Number(i.lng)], { radius: Number(i.radio) || 150, color: C.inst, weight: 1.5, fillOpacity: .08 })
        .bindTooltip(`<b>${esc(i.nombre)}</b><br>${esc(SG.nombre('clientes', i.clienteId))} · radio ${Number(i.radio) || 150} m`).addTo(m);
    });
  }

  /* ---------- En vivo ---------- */
  function vivo(el) {
    const st = SG.keep('mapa-vivo', {});
    el.innerHTML = `<div class="split"><div class="map-wrap"><div data-map></div></div><div class="stack" data-side></div></div>
      <p class="muted small mt">Se actualiza cada 30 segundos. Las ubicaciones de los guardias llegan desde su app solo durante el turno y con su consentimiento.</p>`;
    const m = SG.mapa(SG.$('[data-map]', el), { keep: st, height: 560 });
    if (!m) return;
    geocercas(m);
    const capa = L.layerGroup().addTo(m);
    const dibujar = () => {
      capa.clearLayers();
      const now = Date.now();
      const turnos = SG.turnosAhora();
      const g = turnos.map(t => ({ t, e: db.get('empleados', t.empleadoId), p: SG.ultimaPos('ubicaciones', 'empleadoId', t.empleadoId) }));
      g.forEach(x => {
        if (!x.p || now - new Date(x.p.t) > RECIENTE) return;
        const col = x.p.dentro === false ? C.bad : C.ok;
        L.marker([x.p.lat, x.p.lng], { icon: SG.pin(SG.initials(x.e && x.e.nombre), col, x.p.dentro === false ? 'alert' : '') })
          .bindTooltip(`<b>${esc(x.e && x.e.nombre)}</b><br>${esc(SG.nombre('instalaciones', x.t.instalacionId))}<br>${d.hm(x.p.t)} · ±${x.p.precision || '?'} m${x.p.dentro === false ? '<br><b style="color:#e5383b">Fuera del perímetro</b>' : ''}`).addTo(capa);
      });
      const vs = db.where('vehiculos', v => v.estado !== 'De baja').map(v => ({ v, p: SG.ultimaPos('posiciones', 'vehiculoId', v.id) }));
      vs.forEach(x => {
        if (!x.p) return;
        const vivo = now - new Date(x.p.t) <= RECIENTE;
        L.marker([x.p.lat, x.p.lng], { icon: SG.pin(x.v.patente, vivo ? C.veh : C.off, 'sq') })
          .bindTooltip(`<b>${esc(x.v.patente)}</b> · ${esc(x.v.descripcion || '')}<br>${d.fmtDT(x.p.t)} · ${x.p.vel ? x.p.vel + ' km/h' : 'detenido'}`).addTo(capa);
      });
      const al = db.where('alertas', a => a.estado === 'Activa');
      al.filter(a => a.lat).forEach(a => L.marker([a.lat, a.lng], { icon: SG.pin('!', C.bad, 'alert') }).bindTooltip(`<b>${esc(a.tipo)}</b><br>${esc(SG.nombre('empleados', a.empleadoId))} · ${d.hm(a.fechaHora)}`).addTo(capa));

      // Panel lateral
      const li = (dot, t, s, extra = '') => `<div class="li"><span class="dot ${dot}"></span><div class="grow"><div class="t">${t}</div><div class="s">${s}</div></div>${extra}</div>`;
      SG.$('[data-side]', el).innerHTML = `
        ${al.length ? `<div class="card" style="border-color:var(--bad)"><div class="card-head"><h3 style="color:var(--bad)">Alertas activas</h3><a class="small" href="#/supervision">Atender →</a></div><div class="list">${al.map(a => li('bad', esc(a.tipo), `${esc(SG.nombre('empleados', a.empleadoId))} · ${d.hm(a.fechaHora)}`)).join('')}</div></div>` : ''}
        <div class="card"><div class="card-head"><h3>Guardias en turno</h3><span class="muted small">${g.length}</span></div><div class="list">${g.map(x => {
          const rec = x.p && now - new Date(x.p.t) <= RECIENTE;
          const est = !x.e || !x.e.gpsConsentimiento ? ['', 'sin consentimiento GPS'] : x.e.gpsConsentimiento === 'rechazado' ? ['', 'no comparte ubicación'] : !rec ? ['warn', x.p ? 'sin señal desde ' + d.hm(x.p.t) : 'sin ubicación'] : x.p.dentro === false ? ['bad', 'fuera del perímetro'] : ['ok', 'en su puesto · ' + d.hm(x.p.t)];
          return li(est[0], esc(x.e ? x.e.nombre : '—'), esc(SG.nombre('instalaciones', x.t.instalacionId)) + ' · ' + est[1], rec ? `<button class="btn icon" data-go="${x.p.lat},${x.p.lng}" title="Ver en el mapa">${SG.icon('pin')}</button>` : '');
        }).join('') || '<div class="empty">Nadie en turno ahora.</div>'}</div></div>
        <div class="card"><div class="card-head"><h3>Vehículos</h3><a class="small" href="javascript:void 0" data-vtab>Gestionar →</a></div><div class="list">${vs.map(x => {
          const rec = x.p && now - new Date(x.p.t) <= RECIENTE;
          return li(rec ? (x.p.vel ? 'ok' : 'warn') : '', esc(x.v.patente), x.p ? (rec ? (x.p.vel ? `en movimiento · ${x.p.vel} km/h` : 'detenido') + ' · ' + d.hm(x.p.t) : 'sin señal desde ' + d.fmtDT(x.p.t)) : 'sin datos', x.p ? `<button class="btn icon" data-go="${x.p.lat},${x.p.lng}" title="Ver en el mapa">${SG.icon('pin')}</button>` : '');
        }).join('') || '<div class="empty">Sin vehículos.</div>'}</div></div>`;
      SG.$$('[data-go]', el).forEach(b => b.onclick = () => { const [la, ln] = b.dataset.go.split(',').map(Number); m.setView([la, ln], 16); });
      const vt = SG.$('[data-vtab]', el); if (vt) vt.onclick = () => { SG.keep('mapa', {}).tab = 'veh'; SG.render(); };
    };
    dibujar();
    if (!st.center) {
      const pts = db.where('instalaciones', i => i.lat !== '' && i.lat != null).map(i => [Number(i.lat), Number(i.lng)]);
      if (pts.length) m.fitBounds(pts, { padding: [30, 30] });
    }
    // Actualización periódica mientras la página esté abierta
    const timer = setInterval(async () => {
      if (!el.isConnected) { clearInterval(timer); return; }
      if (db.config().traccarUrl) await SG.traccarSync();
      if (!SG.modalOpen()) dibujar();
    }, 30000);
  }

  /* ---------- Rondas sobre el mapa ----------
   * Por turno: cada punto QR coloreado según si se marcó, dónde escaneó realmente el guardia,
   * el orden del recorrido y las marcaciones hechas lejos del punto (sospechosas). */
  const COL_EST = { ok: C.ok, parcial: '#e0a100', omitido: C.bad, pendiente: C.off };
  const TXT_EST = { ok: 'Completo', parcial: 'Incompleto', omitido: 'Omitido', pendiente: 'Aún no corresponde' };
  function rondasMapa(el) {
    const st = SG.keep('mapa-rondas', {});
    const insts = db.where('instalaciones', i => i.activa !== false).sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (!insts.find(i => i.id === st.inst)) { const a = SG.turnosAhora()[0]; st.inst = a ? a.instalacionId : (insts[0] || {}).id; }
    const inst = db.get('instalaciones', st.inst);
    if (!inst) { el.innerHTML = '<div class="empty">No hay instalaciones.</div>'; return; }
    const now = new Date(), desde = d.addDays(d.today(), -14);
    const turnos = db.where('turnos', t => t.instalacionId === inst.id && t.fecha >= desde && d.span(t)[0] <= now).sort((a, b) => (b.fecha + b.inicio).localeCompare(a.fecha + a.inicio));
    if (!turnos.find(t => t.id === st.turno)) st.turno = (turnos[0] || {}).id;
    const t = db.get('turnos', st.turno);
    const E = t && SG.estadoRondas(t);
    const sinCoords = !(inst.lat !== '' && inst.lat != null);
    const ptsSin = E ? E.pts.filter(x => x.p.lat === '' || x.p.lat == null).length : 0;
    const omitidos = E ? E.pts.filter(x => x.estado === 'omitido').length : 0;
    const conGps = E ? E.scans.filter(r => r.lat != null && r.lat !== '').length : 0;

    el.innerHTML = `<div class="toolbar">
        <select data-inst>${insts.map(i => `<option value="${i.id}" ${i.id === inst.id ? 'selected' : ''}>${esc(i.nombre)}</option>`).join('')}</select>
        <select data-turno style="min-width:260px">${turnos.map(x => { const c = SG.cumplimiento([x]); const act = d.span(x)[1] > now; return `<option value="${x.id}" ${x.id === st.turno ? 'selected' : ''}>${act ? '● EN CURSO · ' : ''}${d.dayName(x.fecha)} ${d.fmt(x.fecha)} ${x.inicio}–${x.fin} · ${esc(SG.nombre('empleados', x.empleadoId).split(' ').slice(0, 2).join(' '))} · ${c.pct === null ? '—' : c.pct + '%'}</option>`; }).join('') || '<option>Sin turnos en los últimos 14 días</option>'}</select>
        ${E && E.vueltas.length > 1 ? `<select data-vuelta><option value="0">Todas las rondas (${E.vueltas.length})</option>${E.vueltas.map(v => `<option value="${v.n}" ${st.vuelta === v.n ? 'selected' : ''}>Ronda ${v.n} · ${d.hm(v.inicio)}–${d.hm(v.fin)}</option>`).join('')}</select>` : ''}
        <label class="row small"><input type="checkbox" data-trk ${st.trk ? 'checked' : ''}> GPS del celular</label>
        <span style="flex:1"></span>
        <span class="row small muted">${Object.entries(TXT_EST).map(([k, v]) => `<span class="row" style="gap:4px"><span class="dot" style="background:${COL_EST[k]}"></span>${v}</span>`).join('')}<span class="row" style="gap:4px"><span class="dot" style="background:${C.bad};outline:2px solid #fff;box-shadow:0 0 0 3px ${C.bad}"></span>Marcada lejos</span></span>
      </div>
      ${E ? `<div class="grid g4" style="margin-bottom:16px">
        <div class="card kpi ${E.pct !== null && E.pct < 80 ? 'bad' : 'ok'}"><div class="lbl">Cumplimiento del turno</div><div class="val">${E.pct === null ? '—' : E.pct + '%'}</div><div class="sub">${E.hechas} de ${E.esperadas} marcaciones esperadas</div></div>
        <div class="card kpi"><div class="lbl">Guardia</div><div class="val" style="font-size:18px;margin-top:10px">${esc(SG.nombre('empleados', t.empleadoId))}</div><div class="sub">${E.activo ? 'Turno en curso' : 'Turno terminado'} · ${inst.rondasPorTurno || 0} rondas por turno</div></div>
        <div class="card kpi ${omitidos ? 'bad' : ''}"><div class="lbl">Puntos omitidos</div><div class="val">${omitidos}</div><div class="sub">de ${E.pts.length} puntos</div></div>
        <div class="card kpi ${E.lejos.length ? 'bad' : ''}"><div class="lbl">Marcadas lejos del punto</div><div class="val">${E.lejos.length}</div><div class="sub">${conGps} de ${E.scans.length} con GPS · máx. ${Number(db.config().rondaDistMax) || 50} m</div></div>
      </div>` : ''}
      <div class="split"><div class="map-wrap"><div data-map></div></div><div class="stack" data-side></div></div>
      ${sinCoords ? '<p class="muted mt">Esta instalación no tiene coordenadas: agrégalas en Clientes → Instalaciones.</p>' : ''}
      ${ptsSin ? `<p class="muted small mt">${ptsSin} punto(s) QR sin coordenadas no aparecen en el mapa (agrégalas en Rondas QR).</p>` : ''}`;
    SG.$('[data-inst]', el).onchange = e => { st.inst = e.target.value; st.turno = ''; st.vuelta = 0; SG.render(); };
    SG.$('[data-turno]', el).onchange = e => { st.turno = e.target.value; st.vuelta = 0; SG.render(); };
    SG.$('[data-trk]', el).onchange = e => { st.trk = e.target.checked; SG.render(); };
    const fv = SG.$('[data-vuelta]', el); if (fv) fv.onchange = e => { st.vuelta = Number(e.target.value); SG.render(); };

    // Panel lateral: estado por punto y secuencia de marcaciones
    const side = SG.$('[data-side]', el);
    side.innerHTML = !E ? '<div class="card empty">Sin turnos para mostrar.</div>' : `
      <div class="card"><div class="card-head"><h3>Puntos de control</h3></div><div class="list">${E.pts.map(x => `<div class="li" ${x.p.lat !== '' && x.p.lat != null ? `data-go="${x.p.lat},${x.p.lng}" style="cursor:pointer"` : ''}><span class="dot" style="background:${COL_EST[x.estado]}"></span><div class="grow"><div class="t">${esc(x.p.nombre)}</div><div class="s">${TXT_EST[x.estado]}${x.scans.length ? ' · ' + x.scans.map(r => d.hm(r.t)).join(', ') : ''}</div></div><b>${x.n}/${x.esp}</b></div>`).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>Rondas del turno</h3><span class="muted small">${E.vueltas.length} · ${E.scans.length} marcaciones</span></div><div class="list" style="max-height:420px;overflow:auto">${E.vueltas.map(v => `
        ${v.esperaAntes != null ? `<div class="small muted" style="padding:6px 16px;background:var(--bg)">⏱ ${SG.durMin(v.esperaAntes)} entre rondas</div>` : ''}
        <div class="li vuelta ${st.vuelta && st.vuelta !== v.n ? 'apagada' : ''}" data-v="${v.n}" style="cursor:pointer"><span class="pin-mini" style="background:${SG.colorVuelta(v.n)};color:#fff;font-weight:700;font-size:12px">R${v.n}</span><div class="grow"><div class="t">Ronda ${v.n} · ${d.hm(v.inicio)}–${d.hm(v.fin)}</div><div class="s">${SG.durMin(v.min)} · ${v.puntos} de ${E.pts.length} puntos ${v.completa ? '✓' : '<b style="color:var(--bad)">incompleta</b>'}</div></div></div>
        ${v.scans.map((r, k) => {
          const dm = SG.distRonda(r), lejos = SG.rondaLejos(r), tr = k ? v.tramos[k - 1] : null;
          return `<div class="li sub" ${r.lat != null && r.lat !== '' ? `data-go="${r.lat},${r.lng}" style="cursor:pointer"` : ''}><span class="tramo" style="color:${tr && tr.pausa ? 'var(--bad)' : 'var(--muted, #778)'}">${tr ? '+' + tr.min + ' min' : 'inicio'}</span><div class="grow"><div class="t small">${d.hm(r.t)} · ${esc(SG.nombre('puntos', r.puntoId))}${tr && tr.pausa ? ' <b style="color:var(--bad)">· pausa</b>' : ''}</div><div class="s">${dm == null ? 'sin GPS' : lejos ? `<b style="color:var(--bad)">a ${SG.num(dm)} m del punto</b>` : `a ${dm} m del punto`}</div></div></div>`;
        }).join('')}`).join('') || '<div class="empty">Sin marcaciones en este turno.</div>'}</div></div>`;

    const m = SG.mapa(SG.$('[data-map]', el), { height: 560 });
    if (!m || !E) return;
    const inC = [Number(inst.lat), Number(inst.lng)], bounds = [];
    if (!sinCoords) { L.circle(inC, { radius: Number(inst.radio) || 150, color: C.inst, weight: 1.5, fillOpacity: .06 }).addTo(m); bounds.push(inC); }
    // Recorrido GPS del guardia durante el turno (si compartió ubicación)
    const track = db.where('ubicaciones', u => u.turnoId === t.id).sort((a, b) => a.t.localeCompare(b.t)).map(u => [u.lat, u.lng]);
    if (st.trk && track.length > 1) L.polyline(track, { color: C.veh, weight: 2, opacity: .35 }).bindTooltip('Recorrido GPS del celular').addTo(m);
    // Orden de las marcaciones (con el GPS del escaneo, o la ubicación del punto si no hubo GPS)
    // Cada ronda con su color: un tramo por cada par de marcaciones seguidas, con flecha de dirección y su tiempo
    const posDe = r => { const p = db.get('puntos', r.puntoId); return r.lat != null && r.lat !== '' ? [Number(r.lat), Number(r.lng)] : p && p.lat !== '' && p.lat != null ? [Number(p.lat), Number(p.lng)] : null; };
    E.vueltas.forEach(v => {
      if (st.vuelta && st.vuelta !== v.n) return;
      const col = SG.colorVuelta(v.n);
      v.tramos.forEach(tr => {
        const a = posDe(tr.de), b = posDe(tr.a); if (!a || !b) return;
        const tip = `<b>Ronda ${v.n}</b> · ${esc(SG.nombre('puntos', tr.de.puntoId))} → ${esc(SG.nombre('puntos', tr.a.puntoId))}<br>${d.hm(tr.de.t)} → ${d.hm(tr.a.t)} · <b style="${tr.pausa ? 'color:#e5383b' : ''}">${tr.min} min${tr.pausa ? ' (pausa)' : ''}</b>`;
        L.polyline([a, b], { color: col, weight: tr.pausa ? 4 : 3, opacity: .85, dashArray: tr.pausa ? '2 7' : null }).bindTooltip(tip, { sticky: true }).addTo(m);
        // flecha en la mitad del tramo, girada según la dirección en pantalla
        const pa = m.project(a, 18), pb = m.project(b, 18), ang = Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI;
        if (pa.distanceTo(pb) < 40) return;   // tramos muy cortos: sin flecha
        L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { interactive: true, icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: `<div class="arw" style="transform:rotate(${ang.toFixed(0)}deg);color:${col}">➤</div>` }) }).bindTooltip(tip).addTo(m);
      });
    });
    // Puntos QR coloreados por estado
    E.pts.forEach(x => {
      if (x.p.lat === '' || x.p.lat == null) return;
      const ll = [Number(x.p.lat), Number(x.p.lng)]; bounds.push(ll);
      L.marker(ll, { icon: SG.pin(x.n + '/' + x.esp, COL_EST[x.estado], 'sq'), zIndexOffset: 500 })
        .bindTooltip(`<b>${esc(x.p.nombre)}</b> · ${TXT_EST[x.estado]}<br>${x.n} de ${x.esp} marcaciones${x.scans.length ? '<br>' + x.scans.map(r => d.hm(r.t)).join(' · ') : ''}`).addTo(m);
    });
    // Donde realmente se escaneó; las marcaciones lejanas, en rojo con una línea hasta su punto
    E.scans.forEach((r, k) => {
      const nv = E.vueltaDe[r.id], cv = SG.colorVuelta(nv);
      if (r.lat == null || r.lat === '' || (st.vuelta && st.vuelta !== nv)) return;
      const ll = [Number(r.lat), Number(r.lng)], p = db.get('puntos', r.puntoId), lejos = SG.rondaLejos(r, p), dm = SG.distRonda(r, p);
      if (lejos) { bounds.push(ll); if (p && p.lat !== '') L.polyline([ll, [Number(p.lat), Number(p.lng)]], { color: C.bad, weight: 2, dashArray: '3 5' }).addTo(m); }
      L.circleMarker(ll, { radius: lejos ? 8 : 5, color: lejos ? C.bad : '#fff', weight: lejos ? 3 : 1.5, fillColor: lejos ? '#fff' : cv, fillOpacity: 1 })
        .bindTooltip(`Ronda ${nv} · #${k + 1} · ${d.hm(r.t)} · ${esc(p ? p.nombre : '')}<br>${dm == null ? '' : (lejos ? '<b style="color:#e5383b">Marcada a ' + SG.num(dm) + ' m del punto</b>' : 'a ' + dm + ' m del punto')}`).addTo(m);
    });
    if (bounds.length) m.fitBounds(bounds, { padding: [40, 40], maxZoom: 18 });
    SG.$$('[data-go]', el).forEach(b => b.onclick = () => { const [la, ln] = b.dataset.go.split(',').map(Number); m.setView([la, ln], 19); });
    // clic en una ronda de la lista: mostrar solo esa (otro clic: todas)
    SG.$$('[data-v]', el).forEach(b => b.onclick = () => { const n = Number(b.dataset.v); st.vuelta = st.vuelta === n ? 0 : n; SG.render(); });
  }

  /* ---------- Recorridos ---------- */
  function recorridos(el) {
    const st = SG.keep('mapa-rec', { tipo: 'veh', id: '', fecha: d.today() });
    const opts = st.tipo === 'veh'
      ? db.all('vehiculos').map(v => ({ id: v.id, n: v.patente + ' · ' + (v.descripcion || '') }))
      : db.where('empleados', e => e.estado === 'Activo' && e.cargo !== 'Administrativo').map(e => ({ id: e.id, n: e.nombre })).sort((a, b) => a.n.localeCompare(b.n));
    if (!opts.find(o => o.id === st.id)) {
      const con = opts.find(o => db.all(st.tipo === 'veh' ? 'posiciones' : 'ubicaciones').some(p => p[st.tipo === 'veh' ? 'vehiculoId' : 'empleadoId'] === o.id && d.ymd(new Date(p.t)) === st.fecha));
      st.id = (con || opts[0] || {}).id || '';
    }
    const pts = (st.tipo === 'veh' ? db.where('posiciones', p => p.vehiculoId === st.id) : db.where('ubicaciones', p => p.empleadoId === st.id))
      .filter(p => d.ymd(new Date(p.t)) === st.fecha).sort((a, b) => a.t.localeCompare(b.t));
    const km = SG.largoRuta(pts) / 1000;
    const fuera = st.tipo === 'emp' ? pts.filter(p => p.dentro === false).length : 0;
    const vmax = st.tipo === 'veh' ? Math.max(0, ...pts.map(p => p.vel || 0)) : 0;
    el.innerHTML = `<div class="toolbar">
        <select data-tipo><option value="veh" ${st.tipo === 'veh' ? 'selected' : ''}>Vehículo</option><option value="emp" ${st.tipo === 'emp' ? 'selected' : ''}>Guardia</option></select>
        <select data-id>${opts.map(o => `<option value="${o.id}" ${o.id === st.id ? 'selected' : ''}>${esc(o.n)}</option>`).join('')}</select>
        <input type="date" data-fecha value="${st.fecha}" max="${d.today()}">
      </div>
      <div class="grid g4" style="margin-bottom:16px">
        <div class="card kpi"><div class="lbl">Puntos registrados</div><div class="val">${pts.length}</div></div>
        <div class="card kpi"><div class="lbl">Distancia</div><div class="val">${SG.num(km)} km</div></div>
        <div class="card kpi"><div class="lbl">Horario</div><div class="val" style="font-size:20px;margin-top:10px">${pts.length ? d.hm(pts[0].t) + ' – ' + d.hm(pts[pts.length - 1].t) : '—'}</div></div>
        <div class="card kpi ${fuera ? 'bad' : ''}"><div class="lbl">${st.tipo === 'veh' ? 'Velocidad máxima' : 'Registros fuera del perímetro'}</div><div class="val">${st.tipo === 'veh' ? vmax + ' km/h' : fuera}</div></div>
      </div>
      <div class="map-wrap"><div data-map></div></div>
      ${!pts.length ? '<p class="muted mt">No hay recorrido registrado para esa fecha.</p>' : ''}`;
    SG.$('[data-tipo]', el).onchange = e => { st.tipo = e.target.value; st.id = ''; SG.render(); };
    SG.$('[data-id]', el).onchange = e => { st.id = e.target.value; SG.render(); };
    SG.$('[data-fecha]', el).onchange = e => { st.fecha = e.target.value || d.today(); SG.render(); };
    const m = SG.mapa(SG.$('[data-map]', el), { height: 480 });
    if (!m) return;
    geocercas(m);
    if (!pts.length) return;
    const ll = pts.map(p => [p.lat, p.lng]);
    L.polyline(ll, { color: st.tipo === 'veh' ? C.veh : C.ok, weight: 4, opacity: .85 }).addTo(m);
    pts.filter(p => p.dentro === false).forEach(p => L.circleMarker([p.lat, p.lng], { radius: 6, color: C.bad, fillOpacity: .9 }).bindTooltip('Fuera del perímetro · ' + d.hm(p.t)).addTo(m));
    L.marker(ll[0], { icon: SG.pin('A', C.ok) }).bindTooltip('Inicio ' + d.hm(pts[0].t)).addTo(m);
    L.marker(ll[ll.length - 1], { icon: SG.pin('B', C.bad) }).bindTooltip('Último punto ' + d.hm(pts[pts.length - 1].t)).addTo(m);
    m.fitBounds(ll, { padding: [30, 30], maxZoom: 17 });
  }

  /* ---------- Vehículos y conexión con Traccar ---------- */
  function vehiculos(el) {
    const c = db.config(), tr = SG.keep('traccar', {});
    el.innerHTML = `<div data-c></div>
      <div class="card card-pad mt">
        <h2>Conexión con GPS vehicular (Traccar)</h2>
        <p class="muted" style="margin:6px 0 14px">Instala un equipo GPS en cada camioneta (por ejemplo Teltonika FMB920, con un chip de datos) y regístralo en un servidor <b>Traccar</b>, que es gratuito. Luego anota aquí el ID del equipo en cada vehículo y configura la conexión en <a href="#/usuarios">Usuarios y ajustes → Configuración</a>.</p>
        <div class="row"><span>Estado: ${c.traccarUrl ? SG.chip('Configurado: ' + c.traccarUrl, 'info') : SG.chip('Sin configurar')}</span>
        ${tr.ultima ? `<span class="muted small">Última sincronización ${d.fmtDT(tr.ultima)}</span>` : ''}
        <span style="flex:1"></span><button class="btn primary" data-sync ${c.traccarUrl ? '' : 'disabled'}>${SG.icon('swap')}Sincronizar ahora</button></div>
        <p class="small" data-msg style="margin:10px 0 0"></p>
      </div>`;
    SG.crud(SG.$('[data-c]', el), { col: 'vehiculos', fields: vehFields, newLabel: 'Nuevo vehículo', defaults: () => ({ estado: 'Operativo' }) });
    SG.$('[data-sync]', el).onclick = async () => {
      const msg = SG.$('[data-msg]', el); msg.textContent = 'Conectando…';
      const r = await SG.traccarSync();
      msg.textContent = r.msg; msg.style.color = r.ok ? 'var(--ok)' : 'var(--bad)';
    };
  }
})(window.SG);
