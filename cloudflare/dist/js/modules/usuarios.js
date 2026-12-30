/* Módulo 14 — Usuarios, permisos, configuración y respaldos */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  const userFields = [
    { name: 'nombre', label: 'Nombre', required: true, list: true },
    { name: 'email', label: 'Correo (usuario)', type: 'email', required: true, list: true },
    { name: 'rol', label: 'Rol', type: 'select', required: true, list: true, options: Object.entries(SG.ROLES).map(([value, label]) => ({ value, label })), show: r => SG.chip(SG.ROLES[r.rol], r.rol === 'admin' ? 'info' : '') },
    { name: 'empleadoId', label: 'Trabajador vinculado (guardias y supervisores)', type: 'ref', col: 'empleados', filter: e => e.estado === 'Activo', list: true },
    { name: 'clienteId', label: 'Cliente vinculado (solo rol Cliente)', type: 'ref', col: 'clientes', list: true },
    { name: 'activo', label: 'Usuario activo', type: 'checkbox', list: true, full: true }
  ];

  const PERMISOS = [
    ['Inicio, turnos, rondas, novedades, supervisión, drones', '✔', '✔', '—', '—'],
    ['Personal, capacitación, clientes, inventario, reportes', '✔', '✔', '—', '—'],
    ['Remuneraciones', '✔', '—', '—', '—'],
    ['Usuarios y configuración', '✔', '—', '—', '—'],
    ['App del guardia (rondas, novedades, pánico)', '✔ vista previa', '✔ vista previa', '✔', '—'],
    ['Portal del cliente e informe mensual', '✔ todos', '✔ todos', '—', '✔ solo el suyo']
  ];

  SG.route({
    path: 'usuarios', title: 'Usuarios y ajustes', icon: 'settings', group: 'Administración', roles: ['admin'],
    render(el, args, u) {
      const st = SG.keep('usuarios', { tab: 'usuarios' });
      el.innerHTML = SG.head('Usuarios y ajustes', 'Accesos, permisos por rol, parámetros y respaldos.') + '<div class="tabs" data-tabs></div><div data-body></div>';
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'usuarios', label: 'Usuarios' }, { id: 'permisos', label: 'Permisos por rol' }, { id: 'config', label: 'Configuración' }, { id: 'respaldo', label: 'Respaldo de datos' }], t, show);
        if (t === 'usuarios') SG.crud(body, {
          col: 'usuarios', fields: userFields, newLabel: 'Nuevo usuario', wide: true, defaults: () => ({ rol: 'guardia', activo: true }),
          validate: (v, row) => {
            if (v.rol === 'cliente' && !v.clienteId) { alert('Un usuario Cliente debe tener un cliente vinculado.'); return false; }
            if (v.rol === 'guardia' && !v.empleadoId) { alert('Un usuario Guardia debe estar vinculado a un trabajador.'); return false; }
            if (db.all('usuarios').some(x => x.email.toLowerCase() === v.email.toLowerCase() && (!row || x.id !== row.id))) { alert('Ya existe un usuario con ese correo.'); return false; }
            if (row && row.id === u.id && (v.rol !== 'admin' || !v.activo)) { alert('No puedes quitarte el rol de administrador ni desactivarte a ti mismo.'); return false; }
          }
        });
        else if (t === 'permisos') body.innerHTML = `<div class="card table-wrap"><table><thead><tr><th>Módulo</th><th>Administrador</th><th>Supervisor</th><th>Guardia</th><th>Cliente</th></tr></thead><tbody>${PERMISOS.map(r => `<tr>${r.map((c, i) => `<td>${i ? (c === '—' ? '<span class="muted">—</span>' : SG.chip(c, 'ok')) : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        else if (t === 'config') {
          const fields = [
            { name: 'empresa', label: 'Nombre de la empresa', required: true },
            { name: 'ciudad', label: 'Ciudad', required: true },
            { name: 'horasSemanales', label: 'Jornada semanal legal (horas)', type: 'number', required: true, help: '42 h desde abril 2026; 40 h desde abril 2028 (Ley 21.561).' },
            { name: 'calculoHE', label: 'Cálculo de horas extra', type: 'select', required: true, options: [{ value: 'promedio', label: 'Promedio (jornada excepcional por ciclos 4x4, 7x7…)' }, { value: 'semanal', label: 'Semanal (jornada ordinaria)' }], help: 'La jornada excepcional requiere autorización de la Dirección del Trabajo.' },
            { name: 'factorHE', label: 'Factor hora extra', type: 'number', step: '0.05', required: true, help: '1,5 = recargo legal del 50 %.' },
            { name: 'rondaDistMax', label: 'Distancia máxima entre el guardia y el punto QR al marcar (m)', type: 'number', required: true, help: 'Si el GPS indica que escaneó más lejos, la marcación queda como sospechosa (por ejemplo, un QR fotografiado).' },
            { name: 'rondasMin', label: 'Minutos mínimos entre marcaciones del mismo punto', type: 'number', required: true },
            { name: 'gpsIntervaloMin', label: 'GPS de guardias: guardar ubicación cada (minutos)', type: 'number', required: true, help: 'Solo durante el turno y con consentimiento del guardia.' },
            { name: 'retencionDias', label: 'Conservar ubicaciones y recorridos (días)', type: 'number', required: true, help: 'Pasado este plazo se borran solos. Guardar solo lo necesario es una exigencia de la Ley 21.719.' },
            { name: 'supervisorWhatsapp', label: 'WhatsApp de la central o supervisor', type: 'tel', placeholder: '+56 9 1234 5678', help: 'El botón de pánico ofrece avisar también a este número con la ubicación.' },
            { name: 'traccarUrl', label: 'Servidor Traccar (GPS de vehículos)', placeholder: 'https://gps.tuempresa.cl', help: 'Déjalo vacío si aún no usas Traccar.' },
            { name: 'traccarUser', label: 'Usuario Traccar', type: 'email' },
            { name: 'traccarPass', label: 'Contraseña Traccar', type: 'password', help: 'En esta versión se guarda en el navegador: usa un usuario de Traccar de solo lectura.' }
          ];
          body.innerHTML = `<div class="card card-pad" style="max-width:640px">${SG.formHTML(fields, db.config())}<div class="row mt" style="justify-content:flex-end"><button class="btn primary" data-save>${SG.icon('check')}Guardar</button></div></div>`;
          SG.$('[data-save]', body).onclick = () => { const { values, missing } = SG.readForm(body, fields); if (missing.length) return alert('Completa: ' + missing.join(', ')); db.setConfig(values); SG.toast('Configuración guardada'); };
        } else {
          body.innerHTML = `<div class="grid g3">
            <div class="card card-pad"><h2>Descargar respaldo</h2><p class="muted">Guarda todos los datos en un archivo. Hazlo al menos una vez por semana.</p><button class="btn primary" data-exp>${SG.icon('download')}Descargar respaldo</button></div>
            <div class="card card-pad"><h2>Restaurar respaldo</h2><p class="muted">Reemplaza todos los datos actuales por los de un archivo de respaldo.</p><label class="btn">${SG.icon('upload')}Elegir archivo<input type="file" accept=".json" data-imp hidden></label></div>
            <div class="card card-pad"><h2>Datos de demostración</h2><p class="muted">Borra todo y vuelve a cargar los datos de ejemplo. Espacio usado: ${db.sizeKB()} KB de ~5.000 KB.</p><button class="btn danger" data-reset>${SG.icon('trash')}Reiniciar datos</button></div>
          </div>`;
          SG.$('[data-exp]', body).onclick = () => SG.download(`segurinort-respaldo-${d.today()}.json`, db.exportJSON(), 'application/json');
          SG.$('[data-imp]', body).onchange = async e => {
            const f = e.target.files[0]; if (!f) return;
            if (!await SG.confirm('Esto reemplazará TODOS los datos actuales. ¿Continuar?', { ok: 'Restaurar' })) return;
            try { db.importJSON(await f.text()); SG.toast('Respaldo restaurado'); } catch (err) { alert('No se pudo leer el archivo: ' + err.message); }
          };
          SG.$('[data-reset]', body).onclick = async () => { if (await SG.confirm('Se borrarán todos los datos y se cargarán los de demostración. ¿Continuar?', { ok: 'Reiniciar' })) { db.reset(); SG.logout(); } };
        }
      };
      show(st.tab);
    }
  });
})(window.SG);
