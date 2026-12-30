/* Módulo 9 — Vigilancia aérea con drones */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  const vueloFields = [
    { name: 'fecha', label: 'Fecha', type: 'date', required: true, list: true },
    { name: 'hora', label: 'Hora', type: 'time', list: true },
    { name: 'instalacionId', label: 'Instalación', type: 'ref', col: 'instalaciones', required: true, list: true },
    { name: 'objetivo', label: 'Objetivo', type: 'select', required: true, list: true, options: ['Patrullaje perimetral', 'Patrullaje nocturno térmico', 'Inspección de cierre perimetral', 'Verificación de alarma', 'Apoyo a incidente', 'Registro para cliente', 'Otro'] },
    { name: 'droneId', label: 'Dron', type: 'ref', col: 'drones', required: true, list: true, filter: x => x.estado !== 'De baja' },
    { name: 'pilotoId', label: 'Piloto', type: 'ref', col: 'empleados', required: true, list: true, filter: e => e.estado === 'Activo' && (e.cargo === 'Operador de dron' || e.dgacVence) },
    { name: 'estado', label: 'Estado', type: 'select', required: true, list: true, chip: true, options: ['Planificado', 'Realizado', 'Cancelado'] },
    { name: 'duracionMin', label: 'Duración (minutos)', type: 'number', list: true },
    { name: 'hallazgos', label: 'Hallazgos', type: 'textarea', list: true },
    { name: 'fotos', label: 'Fotos / capturas', type: 'images' },
    { name: 'ruta', label: 'Ruta GPS', hideForm: true, list: true, show: r => (r.track || []).length ? SG.chip(`${SG.num((r.distanciaM || 0) / 1000)} km · ${Math.round(r.alturaMaxM || 0)} m alt.`, 'info') : '<span class="muted">—</span>' }
  ];

  /* ---------- Importar registro de vuelo (CSV) ----------
   * Acepta el CSV que exporta Airdata UAV y los registros de DJI convertidos a CSV
   * (por ejemplo con PhantomHelp o DJI Flight Log Viewer). Busca columnas de latitud,
   * longitud, altura y hora por su nombre. */
  const splitCSV = (line, sep) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
  SG.parseVueloCSV = (txt) => {
    const lines = txt.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim());
    let hi = lines.findIndex(l => /lat/i.test(l) && /(lon|lng)/i.test(l));
    if (hi < 0) throw new Error('No encontré columnas de latitud y longitud.');
    const sep = (lines[hi].match(/;/g) || []).length > (lines[hi].match(/,/g) || []).length ? ';' : ',';
    const H = splitCSV(lines[hi], sep).map(h => h.toLowerCase());
    const find = (...res) => { for (const re of res) { const i = H.findIndex(h => re.test(h) && !/home|takeoff_lat|rc\.|gimbal/.test(h)); if (i >= 0) return i; } return -1; };
    const iLat = find(/^latitude$/, /osd\.latitude/, /latitude/, /^lat$/), iLng = find(/^longitude$/, /osd\.longitude/, /longitude/, /^(lon|lng)$/);
    const iAlt = find(/height_above_takeoff/, /osd\.height/, /altitude_above_seaLevel/i, /height|altitude|alt/);
    const iTime = find(/^datetime\(utc\)$/, /datetime/, /custom\.updatetime/, /^time\(millisecond\)$/, /osd\.flytime/, /time/);
    const pies = iAlt >= 0 && /feet|\[ft\]|\(ft\)/.test(H[iAlt]);
    const pts = [];
    for (const l of lines.slice(hi + 1)) {
      const c = splitCSV(l, sep), lat = parseFloat(c[iLat]), lng = parseFloat(c[iLng]);
      if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) continue;
      const alt = iAlt >= 0 ? (parseFloat(c[iAlt]) || 0) * (pies ? .3048 : 1) : 0;
      const tv = iTime >= 0 ? c[iTime] : '';
      pts.push({ lat, lng, alt, tv });
    }
    if (pts.length < 2) throw new Error('El archivo no tiene suficientes puntos GPS válidos.');
    // Duración: hora de inicio y fin si son fechas; si son milisegundos o segundos de vuelo, por diferencia
    const asDate = v => { if (!v || /^\d+(\.\d+)?$/.test(v)) return null; const x = new Date(v.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? '' : 'Z')); return isNaN(x) ? null : x; };
    const t0 = asDate(pts[0].tv), t1 = asDate(pts[pts.length - 1].tv);
    let durMin = 0;
    if (t0 && t1) durMin = (t1 - t0) / 6e4;
    else if (/^\d/.test(pts[0].tv)) { const a = parseFloat(pts[0].tv), b = parseFloat(pts[pts.length - 1].tv); durMin = (b - a) / (/millisecond/.test(H[iTime] || '') || b - a > 20000 ? 6e4 : 60); }
    const paso = Math.max(1, Math.ceil(pts.length / 400));   // máximo ~400 puntos para no llenar el almacenamiento
    const track = pts.filter((_, i) => i % paso === 0 || i === pts.length - 1).map(p => [Math.round(p.lat * 1e6) / 1e6, Math.round(p.lng * 1e6) / 1e6, Math.round(p.alt)]);
    return { track, inicio: t0, durMin: Math.max(0, Math.round(durMin)), distanciaM: Math.round(SG.largoRuta(pts)), alturaMaxM: Math.max(...pts.map(p => p.alt)), puntos: pts.length };
  };

  /* Instalación más cercana al punto de despegue */
  const instCercana = (lat, lng) => db.where('instalaciones', i => i.lat !== '' && i.lat != null).map(i => ({ i, dm: SG.distM({ lat, lng }, { lat: Number(i.lat), lng: Number(i.lng) }) })).sort((a, b) => a.dm - b.dm)[0];

  function importar(file, pilotos) {
    file.text().then(txt => {
      let r;
      try { r = SG.parseVueloCSV(txt); } catch (e) { alert('No se pudo leer el registro: ' + e.message); return; }
      const cerca = instCercana(r.track[0][0], r.track[0][1]);
      const f = r.inicio || new Date();
      SG.formModal({
        title: `Registro importado · ${r.puntos} puntos GPS`, fields: vueloFields, wide: true, saveLabel: 'Guardar vuelo',
        values: { fecha: d.ymd(f), hora: d.hm(f.toISOString()), duracionMin: r.durMin, estado: 'Realizado', objetivo: 'Patrullaje perimetral', instalacionId: cerca && cerca.dm < 5000 ? cerca.i.id : '', pilotoId: pilotos[0] && pilotos[0].id, droneId: (db.where('drones', x => x.estado === 'Operativo')[0] || {}).id,
          hallazgos: `Recorrido de ${SG.num(r.distanciaM / 1000)} km, altura máxima ${Math.round(r.alturaMaxM)} m.` },
        onSave: v => { db.insert('vuelos', Object.assign(v, { track: r.track, distanciaM: r.distanciaM, alturaMaxM: Math.round(r.alturaMaxM) })); SG.toast('Vuelo importado'); }
      });
    });
  }

  function verVuelo(v, editar) {
    if (!(v.track || []).length) return editar(v);
    const m = SG.modal({
      title: `${v.objetivo} · ${d.fmt(v.fecha)}`, wide: true,
      body: `<div class="grid g4" style="margin-bottom:14px">
          <div><div class="muted small">Instalación</div><b>${esc(SG.nombre('instalaciones', v.instalacionId))}</b></div>
          <div><div class="muted small">Duración</div><b>${v.duracionMin || 0} min</b></div>
          <div><div class="muted small">Distancia</div><b>${SG.num((v.distanciaM || 0) / 1000)} km</b></div>
          <div><div class="muted small">Altura máxima</div><b>${v.alturaMaxM || 0} m</b></div></div>
        <div class="map-wrap"><div data-map></div></div>${v.hallazgos ? `<p><b>Hallazgos:</b> ${esc(v.hallazgos)}</p>` : ''}`,
      foot: `<button class="btn" data-ed>${SG.icon('edit')}Editar</button>`
    });
    SG.$('[data-ed]', m.el).onclick = () => { m.close(); editar(v); };
    const map = SG.mapa(SG.$('[data-map]', m.el), { height: 380 }); if (!map) return;
    const inst = db.get('instalaciones', v.instalacionId);
    if (inst && inst.lat !== '') L.circle([Number(inst.lat), Number(inst.lng)], { radius: Number(inst.radio) || 150, color: '#1f8a49', weight: 1.5, fillOpacity: .08 }).addTo(map);
    const ll = v.track.map(p => [p[0], p[1]]);
    L.polyline(ll, { color: '#e4a83b', weight: 4 }).addTo(map);
    L.marker(ll[0], { icon: SG.pin('D', '#12a150') }).bindTooltip('Despegue').addTo(map);
    setTimeout(() => { map.invalidateSize(); map.fitBounds(ll, { padding: [25, 25] }); }, 80);
  }
  const droneFields = [
    { name: 'modelo', label: 'Modelo', required: true, list: true },
    { name: 'serie', label: 'N° de serie', list: true },
    { name: 'estado', label: 'Estado', type: 'select', required: true, list: true, chip: true, options: ['Operativo', 'En reparación', 'De baja'] },
    { name: 'horasVuelo', label: 'Horas de vuelo acumuladas', type: 'number', list: true, show: r => SG.num(r.horasVuelo) + ' h' },
    { name: 'ultimaMantencion', label: 'Última mantención', type: 'date', list: true },
    { name: 'proximaMantencion', label: 'Próxima mantención', type: 'date', vence: true, list: true }
  ];

  SG.route({
    path: 'drones', title: 'Drones', icon: 'drone', group: 'Operación', roles: ['admin', 'supervisor'],
    render(el) {
      const st = SG.keep('drones', { tab: 'vuelos' });
      const mes = d.today().slice(0, 7);
      const vm = db.where('vuelos', v => d.ym(v.fecha) === mes && v.estado === 'Realizado');
      const pilotos = db.where('empleados', e => e.estado === 'Activo' && (e.cargo === 'Operador de dron' || e.dgacVence));
      el.innerHTML = SG.head('Vigilancia aérea con drones', 'Planificación y bitácora de vuelos, equipos y credenciales DGAC de los pilotos.') + `
        <div class="grid g4">
          <div class="card kpi"><div class="lbl">Vuelos este mes</div><div class="val">${vm.length}</div><div class="sub">${vm.reduce((s, v) => s + (Number(v.duracionMin) || 0), 0)} minutos en total</div></div>
          <div class="card kpi"><div class="lbl">Planificados</div><div class="val">${db.where('vuelos', v => v.estado === 'Planificado' && v.fecha >= d.today()).length}</div><div class="sub">próximos vuelos</div></div>
          <div class="card kpi"><div class="lbl">Drones operativos</div><div class="val">${db.where('drones', x => x.estado === 'Operativo').length}<span class="muted" style="font-size:15px"> / ${db.all('drones').length}</span></div></div>
          <div class="card kpi"><div class="lbl">Pilotos</div><div class="val">${pilotos.length}</div><div class="sub">${pilotos.map(p => SG.venceChip(p.dgacVence)).join(' ')}</div></div>
        </div><div class="tabs mt" data-tabs></div><div data-body></div>`;
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'vuelos', label: 'Bitácora de vuelos' }, { id: 'equipos', label: 'Equipos' }, { id: 'pilotos', label: 'Pilotos' }], t, show);
        if (t === 'vuelos') { const cr = SG.crud(body, {
          col: 'vuelos', fields: vueloFields, newLabel: 'Planificar vuelo', wide: true, sort: (a, b) => (b.fecha + (b.hora || '')).localeCompare(a.fecha + (a.hora || '')),
          defaults: () => ({ fecha: d.today(), estado: 'Planificado', pilotoId: pilotos[0] && pilotos[0].id }),
          filters: [{ name: 'estado', label: 'Estado', options: ['Planificado', 'Realizado', 'Cancelado'] }, { name: 'instalacionId', label: 'Instalación', options: () => db.all('instalaciones').map(i => ({ value: i.id, label: i.nombre })) }],
          validate: v => {
            const p = db.get('empleados', v.pilotoId);
            if (p && p.dgacVence && p.dgacVence < v.fecha && !confirm('La credencial DGAC del piloto está vencida para esa fecha. ¿Guardar de todas formas?')) return false;
            const dr = db.get('drones', v.droneId);
            if (dr && dr.estado !== 'Operativo' && !confirm('El dron seleccionado no está operativo. ¿Guardar de todas formas?')) return false;
          },
          extraTools: `<label class="btn" title="CSV de Airdata o registro DJI convertido">${SG.icon('upload')}Importar registro (CSV)<input type="file" accept=".csv,text/csv" data-imp hidden></label>`,
          onRow: r => verVuelo(r, x => cr.edit(x))
        });
        SG.$('[data-imp]', body).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f, pilotos); }; }
        else if (t === 'equipos') SG.crud(body, { col: 'drones', fields: droneFields, newLabel: 'Nuevo dron', defaults: () => ({ estado: 'Operativo', horasVuelo: 0 }) });
        else body.innerHTML = `<div class="card"><table><thead><tr><th>Piloto</th><th>Credencial DGAC</th><th>Vuelos (90 días)</th><th>Minutos</th></tr></thead><tbody>${pilotos.map(p => { const vs = db.where('vuelos', v => v.pilotoId === p.id && v.estado === 'Realizado' && v.fecha >= d.addDays(d.today(), -90)); return `<tr class="click" data-p="${p.id}"><td><b>${esc(p.nombre)}</b><div class="muted small">${esc(p.cargo)}</div></td><td>${SG.venceChip(p.dgacVence)}</td><td>${vs.length}</td><td>${vs.reduce((s, v) => s + (Number(v.duracionMin) || 0), 0)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">Registra la fecha de vencimiento DGAC en la ficha del trabajador para que aparezca aquí.</td></tr>'}</tbody></table></div>`;
        SG.$$('[data-p]', body).forEach(r => r.onclick = () => SG.go('personal/' + r.dataset.p));
      };
      show(st.tab);
    }
  });
})(window.SG);
