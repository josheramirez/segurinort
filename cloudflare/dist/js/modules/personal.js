/* Módulo 1 — Personal: ficha, OS-10, documentos y entrega de EPP */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  SG.F = SG.F || {};
  SG.F.empleado = [
    { name: 'nombre', label: 'Nombre completo', required: true, list: true, full: true, show: r => `<div class="row" style="gap:10px;flex-wrap:nowrap"><div class="avatar">${SG.initials(r.nombre)}</div><div><b>${esc(r.nombre)}</b><div class="muted small">${esc(r.rut)}</div></div></div>` },
    { name: 'rut', label: 'RUT', required: true, placeholder: '12.345.678-9' },
    { name: 'cargo', label: 'Cargo', type: 'select', required: true, list: true, options: ['Guardia', 'Supervisor', 'Operador de dron', 'Administrativo'] },
    { name: 'estado', label: 'Estado', type: 'select', required: true, list: true, chip: true, options: ['Activo', 'Desvinculado'] },
    { name: 'telefono', label: 'Teléfono', type: 'tel', list: true },
    { name: 'email', label: 'Correo', type: 'email' },
    { name: 'direccion', label: 'Dirección', full: true },
    { name: 'fechaIngreso', label: 'Fecha de ingreso', type: 'date', required: true },
    { name: 'fechaEgreso', label: 'Fecha de egreso', type: 'date' },
    { name: 'tipoContrato', label: 'Tipo de contrato', type: 'select', options: ['Indefinido', 'Plazo fijo', 'Por obra o faena'] },
    { name: 'sueldoBase', label: 'Sueldo base', type: 'number', money: true },
    { name: 'afp', label: 'AFP', type: 'select', options: ['Capital', 'Cuprum', 'Habitat', 'Modelo', 'PlanVital', 'ProVida', 'Uno'] },
    { name: 'salud', label: 'Salud', type: 'select', options: ['Fonasa', 'Banmédica', 'Colmena', 'Consalud', 'Cruz Blanca', 'Nueva Masvida', 'Vida Tres'] },
    { name: 'contactoEmergencia', label: 'Contacto de emergencia', full: true },
    { name: 'os10Numero', label: 'N° credencial OS-10' },
    { name: 'os10Vence', label: 'Vencimiento OS-10', type: 'date', vence: true, list: true },
    { name: 'dgacVence', label: 'Vencimiento credencial DGAC (solo pilotos de dron)', type: 'date', vence: true, full: true }
  ];

  const docFields = [
    { name: 'tipo', label: 'Tipo de documento', type: 'select', required: true, list: true, options: ['Contrato de trabajo', 'Anexo de contrato', 'Certificado de antecedentes', 'Credencial OS-10', 'Examen preocupacional', 'Certificado de estudios', 'Finiquito', 'Otro'] },
    { name: 'fecha', label: 'Fecha', type: 'date', list: true },
    { name: 'vence', label: 'Vence', type: 'date', vence: true, list: true },
    { name: 'obs', label: 'Observaciones', list: true, full: true },
    { name: 'archivos', label: 'Fotos o escaneos', type: 'images', list: true, show: r => (r.archivos || []).length ? SG.chip((r.archivos.length) + ' archivo(s)', 'info') : '<span class="muted">—</span>' }
  ];
  const eppFields = [
    { name: 'item', label: 'Elemento', type: 'select', required: true, list: true, options: ['Uniforme completo', 'Zapatos de seguridad', 'Chaleco reflectante', 'Chaqueta / parka', 'Casco', 'Lentes de seguridad', 'Linterna', 'Radio', 'Otro'] },
    { name: 'cantidad', label: 'Cantidad', type: 'number', list: true },
    { name: 'fecha', label: 'Fecha de entrega', type: 'date', required: true, list: true },
    { name: 'firmado', label: 'Recepción firmada por el trabajador', type: 'checkbox', list: true, full: true }
  ];

  SG.route({
    path: 'personal', title: 'Personal', icon: 'users', group: 'Personas', roles: ['admin', 'supervisor'],
    render(el, args) {
      if (args[0]) return detalle(el, args[0]);
      const activos = db.where('empleados', e => e.estado === 'Activo');
      const os10 = activos.filter(e => e.os10Vence && d.diff(d.today(), e.os10Vence) <= 30);
      el.innerHTML = SG.head('Personal', `${activos.length} trabajadores activos · ${os10.length ? `<b style="color:var(--bad)">${os10.length} con OS-10 vencida o por vencer</b>` : 'credenciales OS-10 al día'}`,
        `<button class="btn" data-csv>${SG.icon('download')}Exportar</button>`) + '<div data-c></div>';
      SG.crud(SG.$('[data-c]', el), {
        col: 'empleados', fields: SG.F.empleado, newLabel: 'Nuevo trabajador', wide: true,
        defaults: () => ({ estado: 'Activo', cargo: 'Guardia', fechaIngreso: d.today(), tipoContrato: 'Indefinido', salud: 'Fonasa' }),
        filters: [{ name: 'cargo', label: 'Cargo', options: ['Guardia', 'Supervisor', 'Operador de dron', 'Administrativo'] }, { name: 'estado', label: 'Estado', options: ['Activo', 'Desvinculado'] }],
        sort: (a, b) => (a.estado === b.estado ? 0 : a.estado === 'Activo' ? -1 : 1) || a.nombre.localeCompare(b.nombre),
        onRow: r => SG.go('personal/' + r.id)
      });
      SG.$('[data-csv]', el).onclick = () => {
        const f = SG.F.empleado;
        SG.download('personal.csv', SG.csv([f.map(x => x.label), ...db.all('empleados').map(e => f.map(x => e[x.name]))]));
      };
    }
  });

  function detalle(el, id) {
    const e = db.get('empleados', id);
    if (!e) { el.innerHTML = '<div class="empty">Trabajador no encontrado.</div>'; return; }
    const st = SG.keep('personal-tab', { tab: 'ficha' });
    const lunes = d.weekStart(d.today());
    const hs = SG.horasSemana(e.id, lunes), lim = db.config().horasSemanales;
    const aus = SG.ausente(e.id, d.today());
    el.innerHTML = `<a href="#/personal" class="small">← Personal</a>` + SG.head(e.nombre, `${esc(e.cargo)} · ${esc(e.rut)} · ${SG.estadoChip(e.estado)} ${aus ? SG.chip(aus.tipo + ' hasta ' + d.fmt(aus.hasta), 'warn') : ''}`,
      `<button class="btn" data-edit>${SG.icon('edit')}Editar ficha</button>`) + `
      <div class="grid g4">
        <div class="card kpi"><div class="lbl">Credencial OS-10</div><div class="val" style="font-size:16px;margin-top:10px">${SG.venceChip(e.os10Vence)}</div><div class="sub">N° ${esc(e.os10Numero || '—')}</div></div>
        <div class="card kpi"><div class="lbl">Horas esta semana</div><div class="val ${hs > lim ? '" style="color:var(--bad)' : ''}">${SG.num(hs)} h</div><div class="sub">límite legal ${lim} h</div></div>
        <div class="card kpi"><div class="lbl">Antigüedad</div><div class="val">${Math.max(0, Math.floor(d.diff(e.fechaIngreso, d.today()) / 30.4))}</div><div class="sub">meses · desde ${d.fmt(e.fechaIngreso)}</div></div>
        <div class="card kpi"><div class="lbl">Cursos vigentes</div><div class="val">${db.where('capacitaciones', c => c.empleadoId === e.id && (!c.vence || c.vence >= d.today())).length}</div><div class="sub">de ${db.all('cursos').length} cursos</div></div>
      </div>
      <div class="tabs mt" data-tabs></div><div data-body></div>`;
    SG.$('[data-edit]', el).onclick = () => SG.formModal({ title: 'Editar ficha', wide: true, fields: SG.F.empleado, values: e, onSave: v => { db.update('empleados', e.id, v); SG.toast('Ficha actualizada'); }, onDelete: SG.can('admin') ? () => { db.remove('empleados', e.id); SG.go('personal'); } : null });
    const body = SG.$('[data-body]', el);
    const tabs = [{ id: 'ficha', label: 'Ficha' }, { id: 'docs', label: 'Documentos' }, { id: 'epp', label: 'Uniformes y EPP' }, { id: 'cursos', label: 'Capacitación' }, { id: 'turnos', label: 'Próximos turnos' }];
    const show = t => {
      st.tab = t; SG.tabs(SG.$('[data-tabs]', el), tabs, t, show);
      if (t === 'ficha') {
        const row = (l, v) => `<div class="li"><div class="grow s">${l}</div><div class="t right">${v}</div></div>`;
        body.innerHTML = `<div class="grid g2"><div class="card"><div class="card-head"><h2>Datos personales</h2></div><div class="list">
          ${row('Teléfono', esc(e.telefono || '—'))}${row('Correo', esc(e.email || '—'))}${row('Dirección', esc(e.direccion || '—'))}${row('Contacto de emergencia', esc(e.contactoEmergencia || '—'))}</div></div>
          <div class="card"><div class="card-head"><h2>Contrato y previsión</h2></div><div class="list">
          ${row('Tipo de contrato', esc(e.tipoContrato || '—'))}${row('Sueldo base', SG.clp(e.sueldoBase))}${row('AFP', esc(e.afp || '—'))}${row('Salud', esc(e.salud || '—'))}${e.fechaEgreso ? row('Fecha de egreso', d.fmt(e.fechaEgreso)) : ''}${e.dgacVence ? row('Credencial DGAC', SG.venceChip(e.dgacVence)) : ''}</div></div></div>`;
      } else if (t === 'docs') {
        SG.crud(body, { col: 'documentos', key: 'docs', fields: docFields, newLabel: 'Agregar documento', filter: r => r.empleadoId === e.id, fixed: { empleadoId: e.id }, defaults: () => ({ fecha: d.today() }) });
      } else if (t === 'epp') {
        SG.crud(body, { col: 'epp', key: 'epp', fields: eppFields, newLabel: 'Registrar entrega', filter: r => r.empleadoId === e.id, fixed: { empleadoId: e.id }, defaults: () => ({ fecha: d.today(), cantidad: 1, firmado: true }), sort: (a, b) => b.fecha.localeCompare(a.fecha) });
      } else if (t === 'cursos') {
        SG.crud(body, { col: 'capacitaciones', key: 'cap-emp', fields: SG.F.capacitacion.filter(f => f.name !== 'empleadoId'), newLabel: 'Registrar curso', filter: r => r.empleadoId === e.id, fixed: { empleadoId: e.id }, defaults: () => ({ fecha: d.today() }), validate: SG.F.capValidate });
      } else {
        const ts = db.where('turnos', x => x.empleadoId === e.id && x.fecha >= d.today()).sort((a, b) => (a.fecha + a.inicio).localeCompare(b.fecha + b.inicio)).slice(0, 20);
        body.innerHTML = `<div class="card"><div class="list">${ts.map(x => `<div class="li"><div class="avatar">${SG.icon('calendar')}</div><div class="grow"><div class="t">${d.dayName(x.fecha)} ${d.fmt(x.fecha)} · ${x.inicio}–${x.fin}</div><div class="s">${esc(SG.nombre('instalaciones', x.instalacionId))}</div></div><span class="muted">${d.hours(x.inicio, x.fin)} h</span></div>`).join('') || '<div class="empty">Sin turnos programados.</div>'}</div></div>`;
      }
    };
    show(st.tab);
  }
})(window.SG);
