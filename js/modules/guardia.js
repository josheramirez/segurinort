/* Módulo 6 — App del guardia (pensada para celular) */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  /* Turno actual (o el próximo) de un trabajador */
  SG.turnoDe = (empId) => {
    const now = new Date();
    const ts = db.where('turnos', t => t.empleadoId === empId && Math.abs(d.diff(d.today(), t.fecha)) <= 14)
      .map(t => ({ t, s: d.span(t) })).sort((a, b) => a.s[0] - b.s[0]);
    const act = ts.find(x => x.s[0] - 30 * 6e4 <= now && now < x.s[1]);   // 30 min de tolerancia antes del inicio
    if (act) return { turno: act.t, activo: true };
    const prox = ts.find(x => x.s[0] > now);
    return { turno: prox ? prox.t : null, activo: false };
  };

  SG.route({
    path: 'guardia', title: 'App del guardia', icon: 'phone', group: 'Operación', roles: ['admin', 'supervisor', 'guardia'],
    render(el, args, u) {
      let empId = u.empleadoId;
      let selector = '';
      if (u.rol !== 'guardia') {
        const st = SG.keep('guardia', {});
        if (!st.emp) { const a = SG.turnosAhora()[0]; st.emp = a ? a.empleadoId : (db.where('empleados', e => e.cargo === 'Guardia')[0] || {}).id; }
        empId = st.emp;
        selector = `<div class="toolbar no-print" style="max-width:480px;margin:0 auto 14px"><span class="muted small">Vista previa como:</span><select data-emp style="flex:1">${db.where('empleados', e => e.estado === 'Activo' && e.cargo !== 'Administrativo').sort((a, b) => a.nombre.localeCompare(b.nombre)).map(e => `<option value="${e.id}" ${e.id === empId ? 'selected' : ''}>${esc(e.nombre)}${SG.turnosAhora().some(t => t.empleadoId === e.id) ? ' · en turno' : ''}</option>`).join('')}</select></div>`;
      }
      const emp = db.get('empleados', empId);
      if (!emp) { el.innerHTML = '<div class="empty">Este usuario no está vinculado a un trabajador.</div>'; return; }
      const { turno, activo } = SG.turnoDe(emp.id);
      const inst = turno && db.get('instalaciones', turno.instalacionId);
      const pts = inst ? db.where('puntos', p => p.instalacionId === inst.id) : [];
      const mias = activo ? db.where('rondas', r => r.turnoId === turno.id) : [];
      const total = inst ? pts.length * (inst.rondasPorTurno || 0) : 0;
      const pct = total ? Math.min(100, Math.round(mias.length / total * 100)) : 0;
      const alertaActiva = db.where('alertas', a => a.empleadoId === emp.id && a.estado === 'Activa' && a.tipo === 'Pánico')[0];
      // Seguimiento GPS: solo en el celular del propio guardia, con su consentimiento y mientras el turno está activo
      if (u.rol === 'guardia' && activo && emp.gpsConsentimiento && emp.gpsConsentimiento !== 'rechazado') SG.tracker.start(emp, turno, inst); else if (u.rol === 'guardia') SG.tracker.stop();

      el.innerHTML = selector + `<div class="mobile">
        <div class="m-head">
          <div class="row"><div class="row"><div class="avatar" style="background:rgba(255,255,255,.15);color:#fff">${SG.initials(emp.nombre)}</div><div><b>${esc(emp.nombre.split(' ').slice(0, 2).join(' '))}</b><br><small>${esc(emp.cargo)}</small></div></div>
          ${u.rol === 'guardia' ? `<button class="btn icon" style="color:#fff" data-logout>${SG.icon('logout')}</button>` : ''}</div>
          <div style="margin-top:18px"><small>${activo ? 'EN TURNO AHORA' : turno ? 'PRÓXIMO TURNO' : 'SIN TURNOS PROGRAMADOS'}</small>
          ${turno ? `<div style="font-size:19px;font-weight:700;margin-top:2px">${esc(inst.nombre)}</div><small>${esc(SG.nombre('clientes', inst.clienteId))} · ${activo ? '' : d.dayName(turno.fecha) + ' ' + d.fmt(turno.fecha) + ' · '}${turno.inicio}–${turno.fin}</small>` : ''}</div>
        </div>
        <div class="m-body">
          ${alertaActiva ? `<div class="card card-pad" style="border-color:var(--bad);background:var(--bad-soft)"><b style="color:var(--bad)">${SG.icon('siren')} Alerta de pánico enviada</b><p class="small" style="margin:6px 0 0">La central y tu supervisor fueron avisados (${d.hm(alertaActiva.fechaHora)}). Si puedes, ponte a resguardo. Emergencias: Carabineros 133 · SAMU 131 · Bomberos 132.</p><a class="btn primary" style="margin-top:10px;width:100%;justify-content:center;background:#1f8a49;border-color:#1f8a49" target="_blank" rel="noopener" href="${waLink(emp, inst, alertaActiva)}">Avisar también por WhatsApp</a></div>` : ''}
          ${activo ? gpsCard(emp, inst, u) : ''}
          ${activo ? `<div class="card card-pad"><div class="row" style="justify-content:space-between"><b>Rondas del turno</b><span class="muted">${mias.length} / ${total}</span></div>
            <div class="progress ${pct >= 90 ? 'ok' : ''}" style="margin:10px 0 12px"><i style="width:${pct}%"></i></div>
            ${pts.map(p => { const n = mias.filter(r => r.puntoId === p.id).length; return `<div class="row small" style="justify-content:space-between;padding:4px 0"><span>${n >= (inst.rondasPorTurno || 1) ? '✅' : n ? '🟡' : '⚪'} ${esc(p.nombre)}</span><span class="muted">${n}/${inst.rondasPorTurno}</span></div>`; }).join('')}</div>` : ''}
          <div class="m-actions">
            <button class="m-btn" data-scan><div class="ic">${SG.icon('qr')}</div>Marcar ronda<small>Escanear QR</small></button>
            <button class="m-btn" data-nov><div class="ic" style="background:var(--warn-soft);color:var(--warn)">${SG.icon('alert')}</div>Reportar novedad<small>Con foto</small></button>
            <button class="m-btn" data-ent><div class="ic" style="background:var(--ok-soft);color:var(--ok)">${SG.icon('swap')}</div>Entrega de turno<small>Al relevo</small></button>
            <button class="m-btn" data-cons><div class="ic" style="background:#f1ecff;color:#6b46c1">${SG.icon('file')}</div>Consignas<small>Instrucciones</small></button>
          </div>
          <button class="panic" data-panic><div class="fill"></div><span>${SG.icon('siren')}</span><span>MANTÉN PRESIONADO · PÁNICO</span></button>
          <div class="card"><div class="card-head"><h3>Mis próximos turnos</h3></div><div class="list">${db.where('turnos', t => t.empleadoId === emp.id && t.fecha >= d.today()).sort((a, b) => (a.fecha + a.inicio).localeCompare(b.fecha + b.inicio)).slice(0, 5).map(t => `<div class="li"><div class="grow"><div class="t">${d.dayName(t.fecha)} ${d.fmt(t.fecha)}</div><div class="s">${esc(SG.nombre('instalaciones', t.instalacionId))}</div></div><span class="muted">${t.inicio}–${t.fin}</span></div>`).join('') || '<div class="empty">Sin turnos</div>'}</div></div>
        </div></div>`;

      const q = s => SG.$(s, el);
      if (q('[data-emp]')) q('[data-emp]').onchange = e => { SG.keep('guardia', {}).emp = e.target.value; SG.render(); };
      if (q('[data-logout]')) q('[data-logout]').onclick = SG.logout;
      q('[data-cons]').onclick = () => SG.modal({ title: 'Consignas · ' + (inst ? inst.nombre : ''), body: `<p style="white-space:pre-wrap;margin:0">${esc(inst ? inst.consignas || 'Sin consignas registradas.' : 'No tienes un turno asignado.')}</p>` });
      q('[data-scan]').onclick = () => escanear(emp, turno, activo);
      q('[data-nov]').onclick = () => reportar(emp, turno, inst);
      q('[data-ent]').onclick = () => entrega(emp, turno, inst);
      panico(q('[data-panic]'), emp, inst);
      const ok = q('[data-gps-ok]'), no = q('[data-gps-no]');
      if (ok) ok.onclick = () => db.update('empleados', emp.id, { gpsConsentimiento: new Date().toISOString() });
      if (no) no.onclick = () => db.update('empleados', emp.id, { gpsConsentimiento: 'rechazado' });
    }
  });

  /* ---------- Seguimiento GPS durante el turno ----------
   * Lee la posición con watchPosition y guarda un punto cada N minutos (configurable).
   * Si el guardia sale de la geocerca de su instalación, crea una alerta "Fuera de perímetro".
   * Limitación de una página web: solo funciona con la app abierta en pantalla. */
  SG.tracker = {
    watch: null, turnoId: null, ultimo: 0, estado: null, error: '',
    start(emp, turno, inst) {
      if (!navigator.geolocation) { this.error = 'Este celular no permite leer la ubicación.'; return; }
      if (this.watch !== null && this.turnoId === turno.id) return;
      this.stop();
      this.turnoId = turno.id;
      this.watch = navigator.geolocation.watchPosition(
        pos => this.punto(emp, turno, inst, pos),
        err => { this.error = err.code === 1 ? 'Permiso de ubicación denegado en el navegador.' : 'No se pudo obtener la ubicación.'; },
        { enableHighAccuracy: true, maximumAge: 60000, timeout: 30000 });
    },
    stop() { if (this.watch !== null) navigator.geolocation.clearWatch(this.watch); this.watch = null; this.turnoId = null; },
    punto(emp, turno, inst, pos) {
      this.error = '';
      const { latitude: lat, longitude: lng, accuracy } = pos.coords;
      const dentro = SG.dentroPerimetro(inst, lat, lng, accuracy);
      const cada = (Number(db.config().gpsIntervaloMin) || 5) * 6e4;
      // Se guarda cada N minutos, o de inmediato si cambió entre dentro y fuera del perímetro
      if (Date.now() - this.ultimo < cada && dentro === this.estado) return;
      this.ultimo = Date.now(); this.estado = dentro;
      db.insert('ubicaciones', { empleadoId: emp.id, turnoId: turno.id, instalacionId: inst ? inst.id : '', t: new Date().toISOString(), lat, lng, precision: Math.round(accuracy), dentro });
      if (dentro === false) {
        const reciente = db.all('alertas').some(a => a.tipo === 'Fuera de perímetro' && a.empleadoId === emp.id && (a.estado === 'Activa' || Date.now() - new Date(a.fechaHora) < 30 * 6e4));
        if (!reciente) db.insert('alertas', { tipo: 'Fuera de perímetro', empleadoId: emp.id, instalacionId: inst ? inst.id : '', fechaHora: new Date().toISOString(), lat, lng, estado: 'Activa', atendidaPor: '', obs: '' });
      }
    }
  };

  function gpsCard(emp, inst, u) {
    const ult = SG.ultimaPos('ubicaciones', 'empleadoId', emp.id);
    const estado = ult ? `Última ubicación ${d.hm(ult.t)} · ${ult.dentro === false ? '<b style="color:var(--bad)">fuera del perímetro</b>' : ult.dentro ? 'dentro del perímetro' : 'instalación sin geocerca'}` : 'Aún sin ubicaciones registradas';
    if (u.rol !== 'guardia') return `<div class="card card-pad small">${SG.icon('pin')} <b>Seguimiento GPS</b><p class="muted" style="margin:4px 0 0">Se activa solo en el celular del guardia, con su consentimiento. ${estado}.</p></div>`;
    if (!emp.gpsConsentimiento || emp.gpsConsentimiento === 'rechazado') return `<div class="card card-pad">
      <b>${SG.icon('pin')} Compartir mi ubicación durante el turno</b>
      <p class="small muted" style="margin:6px 0 10px">${esc(db.config().empresa)} registrará tu ubicación cada ${Number(db.config().gpsIntervaloMin) || 5} minutos <b>solo mientras tu turno esté activo y esta app esté abierta</b>, para tu seguridad y para verificar la cobertura del puesto. Los datos se guardan ${Number(db.config().retencionDias) || 90} días y no se usan fuera del horario laboral.${emp.gpsConsentimiento === 'rechazado' ? ' Actualmente no compartes tu ubicación.' : ''}</p>
      <div class="row"><button class="btn primary" data-gps-ok>Acepto</button>${emp.gpsConsentimiento === 'rechazado' ? '' : '<button class="btn" data-gps-no>No acepto</button>'}</div></div>`;
    const t = SG.tracker;
    return `<div class="card card-pad small" style="${ult && ult.dentro === false ? 'border-color:var(--bad)' : ''}"><span class="dot ${t.error ? 'bad' : 'ok'}" style="display:inline-block;margin-right:6px"></span><b>Ubicación compartida durante el turno</b>
      <p class="muted" style="margin:4px 0 0">${t.error ? '<span style="color:var(--bad)">' + esc(t.error) + '</span> ' : ''}${estado}. Mantén esta app abierta para que el registro continúe.</p></div>`;
  }

  /* Mensaje de WhatsApp con la ubicación, para complementar la alerta de pánico */
  function waLink(emp, inst, a) {
    const num = String(db.config().supervisorWhatsapp || '').replace(/\D/g, '');
    const txt = `ALERTA DE PÁNICO — ${emp.nombre}${inst ? ' en ' + inst.nombre : ''} (${d.hm(a.fechaHora)}).` + (a.lat ? ` Ubicación: https://maps.google.com/?q=${a.lat},${a.lng}` : '');
    return `https://wa.me/${num}?text=${encodeURIComponent(txt)}`;
  }

  function registrarCodigo(texto, emp, turno, activo) {
    const code = String(texto).trim().toUpperCase().replace(/^SEGURINORT:/, '');
    const p = db.all('puntos').find(x => x.codigo === code);
    if (!p) { alert('Código no reconocido: ' + code); return false; }
    if (turno && activo && p.instalacionId !== turno.instalacionId) { alert('Este punto pertenece a otra instalación (' + SG.nombre('instalaciones', p.instalacionId) + ').'); return false; }
    const min = db.config().rondasMin || 10;
    const rep = db.all('rondas').find(r => r.puntoId === p.id && r.empleadoId === emp.id && (Date.now() - new Date(r.t)) < min * 6e4);
    if (rep) { alert(`Ya marcaste "${p.nombre}" hace menos de ${min} minutos.`); return false; }
    SG.geo().then(g => {
      // Se guarda dónde se escaneó; si fue lejos del punto, el supervisor lo verá marcado como sospechoso
      db.insert('rondas', { puntoId: p.id, instalacionId: p.instalacionId, empleadoId: emp.id, turnoId: activo ? turno.id : null, t: new Date().toISOString(), lat: g && g.lat, lng: g && g.lng, prec: g && g.prec });
      SG.toast('Ronda marcada: ' + p.nombre);
    });
    return true;
  }

  function escanear(emp, turno, activo) {
    let stream = null, loop = null;
    const soporta = 'BarcodeDetector' in window && navigator.mediaDevices;
    const m = SG.modal({
      title: 'Marcar ronda',
      body: `${!activo ? '<p class="chip warn" style="margin:0 0 12px">No tienes un turno activo; la marcación quedará fuera de turno.</p>' : ''}
        ${soporta ? '<video class="scan" playsinline muted></video><p class="muted small" style="text-align:center">Apunta la cámara al código QR del punto</p>' : '<p class="muted">Este navegador no puede leer QR con la cámara. Escribe el código impreso bajo el QR.</p>'}
        <form class="row" data-man style="flex-wrap:nowrap"><input placeholder="Código del punto (ej: A1B2C3)" data-code style="text-transform:uppercase"><button class="btn primary">Marcar</button></form>`
    });
    m.onClose = () => { if (loop) clearInterval(loop); if (stream) stream.getTracks().forEach(t => t.stop()); };
    SG.$('[data-man]', m.el).onsubmit = e => { e.preventDefault(); if (registrarCodigo(SG.$('[data-code]', m.el).value, emp, turno, activo)) m.close(); };
    if (!soporta) return;
    const video = SG.$('video', m.el);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(s => {
      stream = s; video.srcObject = s; video.play();
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      const run = () => {
        loop = setInterval(async () => {
          try {
            const r = await det.detect(video);
            if (!r[0] || !loop) return;
            clearInterval(loop); loop = null;
            if (registrarCodigo(r[0].rawValue, emp, turno, activo)) m.close();
            else setTimeout(() => { if (document.body.contains(video)) run(); }, 1500);
          } catch (e) { }
        }, 350);
      };
      run();
    }).catch(() => { video.replaceWith(Object.assign(document.createElement('p'), { className: 'muted', textContent: 'No se pudo abrir la cámara. Escribe el código manualmente.' })); });
  }

  function reportar(emp, turno, inst) {
    const fields = SG.F.novedad.filter(f => ['tipo', 'gravedad', 'descripcion', 'fotos'].includes(f.name)).map(f => f.name === 'tipo' ? Object.assign({}, f, { options: SG.TIPOS_NOV.filter(x => x !== 'Entrega de turno') }) : f);
    if (!inst) fields.unshift({ name: 'instalacionId', label: 'Instalación', type: 'ref', col: 'instalaciones', required: true });
    SG.formModal({
      title: 'Reportar novedad', fields, values: { gravedad: 'Media' }, saveLabel: 'Enviar',
      onSave: v => {
        SG.geo().then(g => {
          db.insert('novedades', Object.assign({ instalacionId: inst && inst.id, empleadoId: emp.id, fechaHora: new Date().toISOString(), estado: 'Abierta', visibleCliente: true, lat: g && g.lat, lng: g && g.lng }, v));
          SG.toast('Novedad enviada al supervisor');
        });
      }
    });
  }

  function entrega(emp, turno, inst) {
    const fields = [
      { name: 'llaves', label: 'Entregué llaves', type: 'checkbox' }, { name: 'radio', label: 'Entregué radio y cargador', type: 'checkbox' },
      { name: 'libro', label: 'Libro de novedades al día', type: 'checkbox' }, { name: 'equipos', label: 'Equipos en buen estado', type: 'checkbox' },
      { name: 'relevo', label: 'Guardia que recibe', type: 'ref', col: 'empleados', filter: e => e.estado === 'Activo' && e.id !== emp.id, full: true },
      { name: 'obs', label: 'Observaciones para el relevo', type: 'textarea' }
    ];
    SG.formModal({
      title: 'Entrega de turno', fields, values: { llaves: true, radio: true, libro: true, equipos: true }, saveLabel: 'Registrar entrega',
      onSave: v => {
        const chk = [['llaves', 'Llaves'], ['radio', 'Radio'], ['libro', 'Libro al día'], ['equipos', 'Equipos OK']].map(([k, l]) => (v[k] ? '✔ ' : '✘ ') + l).join(' · ');
        db.insert('novedades', { instalacionId: inst ? inst.id : '', empleadoId: emp.id, fechaHora: new Date().toISOString(), tipo: 'Entrega de turno', gravedad: 'Baja', estado: 'Cerrada', visibleCliente: false, fotos: [],
          descripcion: `${chk}\nRecibe: ${v.relevo ? SG.nombre('empleados', v.relevo) : '—'}\n${v.obs || 'Sin observaciones.'}` });
        SG.toast('Entrega de turno registrada');
      }
    });
  }

  /* Botón de pánico: mantener presionado 2 segundos para evitar activaciones accidentales */
  function panico(btn, emp, inst) {
    const fill = SG.$('.fill', btn); let timer = null, start = 0, raf = null;
    const reset = () => { clearTimeout(timer); cancelAnimationFrame(raf); fill.style.transform = 'scaleX(0)'; };
    const anim = () => { fill.style.transform = `scaleX(${Math.min(1, (Date.now() - start) / 2000)})`; raf = requestAnimationFrame(anim); };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); start = Date.now(); anim();
      timer = setTimeout(async () => {
        reset(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        const g = await SG.geo();
        db.insert('alertas', { tipo: 'Pánico', empleadoId: emp.id, instalacionId: inst ? inst.id : '', fechaHora: new Date().toISOString(), lat: g && g.lat, lng: g && g.lng, estado: 'Activa', atendidaPor: '', obs: '' });
        SG.toast('ALERTA ENVIADA');
      }, 2000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, reset));
    btn.addEventListener('contextmenu', e => e.preventDefault());
  }
})(window.SG);
