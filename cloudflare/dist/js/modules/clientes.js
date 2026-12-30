/* Módulo 2 — Clientes, instalaciones y consignas */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  const cliFields = [
    { name: 'razonSocial', label: 'Razón social', required: true, list: true, full: true, show: r => `<b>${esc(r.razonSocial)}</b><div class="muted small">${esc(r.rut)}</div>` },
    { name: 'rut', label: 'RUT', required: true },
    { name: 'rubro', label: 'Rubro', type: 'select', list: true, options: ['Minería', 'Comercio', 'Condominio', 'Logística', 'Construcción', 'Industria', 'Educación', 'Salud', 'Otro'] },
    { name: 'contacto', label: 'Contacto', list: true },
    { name: 'telefono', label: 'Teléfono', type: 'tel', list: true },
    { name: 'email', label: 'Correo', type: 'email' },
    { name: 'contratoInicio', label: 'Inicio de contrato', type: 'date' },
    { name: 'contratoFin', label: 'Fin de contrato', type: 'date', vence: true, list: true },
    { name: 'valorMensual', label: 'Valor mensual (neto)', type: 'number', money: true, list: true },
    { name: 'instalaciones', label: 'Instalaciones', hideForm: true, list: true, show: r => SG.chip(db.where('instalaciones', i => i.clienteId === r.id).length + ' sitio(s)', 'info') }
  ];
  SG.F = SG.F || {};
  SG.F.instalacion = [
    { name: 'nombre', label: 'Nombre del puesto / instalación', required: true, list: true, show: r => `<b>${esc(r.nombre)}</b><div class="muted small">${esc(r.direccion || '')}</div>` },
    { name: 'clienteId', label: 'Cliente', type: 'ref', col: 'clientes', required: true, list: true },
    { name: 'direccion', label: 'Dirección', full: true },
    { name: 'turnosTipo', label: 'Turnos del puesto', required: true, list: true, help: 'Formato HH:MM-HH:MM separados por ";". Ej: 08:00-20:00;20:00-08:00', show: r => SG.plantillas(r).map(p => SG.chip(p.label)).join(' ') },
    { name: 'rondasPorTurno', label: 'Rondas por turno', type: 'number', list: true },
    { name: 'activa', label: 'Instalación activa', type: 'checkbox', list: true },
    { name: 'lat', label: 'Latitud', type: 'number', step: 'any', help: 'En Google Maps: clic derecho sobre el lugar y clic en las coordenadas para copiarlas.' },
    { name: 'lng', label: 'Longitud', type: 'number', step: 'any' },
    { name: 'radio', label: 'Radio de la geocerca (metros)', type: 'number', list: true, help: 'Si el guardia se aleja más que esto durante su turno, se genera una alerta.', show: r => r.lat !== '' && r.lat != null ? SG.chip((r.radio || 150) + ' m', 'info') : SG.chip('Sin coordenadas', 'warn') },
    { name: 'consignas', label: 'Consignas (instrucciones del cliente para el guardia)', type: 'textarea' },
    { name: 'modelo3d', label: 'Modelo 3D', hideForm: true, list: true, show: r => r.lat !== '' && r.lat != null ? `<a class="btn sm" href="#/modelo/${r.id}">${SG.icon('building')}Ver 3D</a>` : '<span class="muted small">Faltan coordenadas</span>' }
  ];
  const valInst = v => {
    const ok = v.turnosTipo.split(';').map(s => s.trim()).filter(Boolean).every(s => /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(s));
    if (!ok) { alert('Los turnos deben tener el formato 08:00-20:00;20:00-08:00'); return false; }
  };

  SG.route({
    path: 'clientes', title: 'Clientes e instalaciones', icon: 'building', group: 'Clientes', roles: ['admin', 'supervisor'],
    render(el) {
      const st = SG.keep('clientes', { tab: 'clientes' });
      const total = db.all('clientes').reduce((s, c) => s + (Number(c.valorMensual) || 0), 0);
      el.innerHTML = SG.head('Clientes e instalaciones', `${db.all('clientes').length} clientes · ${db.where('instalaciones', i => i.activa !== false).length} instalaciones activas · facturación mensual ${SG.clp(total)} neto`) + '<div class="tabs" data-tabs></div><div data-body></div>';
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'clientes', label: 'Clientes' }, { id: 'inst', label: 'Instalaciones y consignas' }], t, show);
        if (t === 'clientes') SG.crud(body, {
          col: 'clientes', fields: cliFields, newLabel: 'Nuevo cliente', wide: true, sort: (a, b) => a.razonSocial.localeCompare(b.razonSocial),
          filters: [{ name: 'rubro', label: 'Rubro', options: () => [...new Set(db.all('clientes').map(c => c.rubro).filter(Boolean))] }]
        });
        else SG.crud(body, {
          col: 'instalaciones', fields: SG.F.instalacion, newLabel: 'Nueva instalación', wide: true, validate: valInst,
          defaults: () => ({ activa: true, rondasPorTurno: 3, turnosTipo: '08:00-20:00;20:00-08:00', radio: 150 }),
          filters: [{ name: 'clienteId', label: 'Cliente', options: () => db.all('clientes').map(c => ({ value: c.id, label: c.razonSocial })) }],
          extraTools: `<a class="btn" href="#/rondas">${SG.icon('qr')}Puntos de ronda</a>`
        });
      };
      show(st.tab);
    }
  });
})(window.SG);
