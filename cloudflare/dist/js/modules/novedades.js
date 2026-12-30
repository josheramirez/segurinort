/* Módulo 5 — Libro de novedades digital */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;
  SG.TIPOS_NOV = ['Persona sospechosa', 'Acceso no autorizado', 'Robo / hurto', 'Daño a la propiedad', 'Falla eléctrica / técnica', 'Accidente', 'Emergencia médica', 'Incendio / amago', 'Entrega de turno', 'Otro'];

  SG.F = SG.F || {};
  SG.F.novedad = [
    { name: 'fechaHora', label: 'Fecha y hora', type: 'datetime-local', required: true, list: true },
    { name: 'tipo', label: 'Tipo', type: 'select', required: true, list: true, options: SG.TIPOS_NOV, show: r => `<b>${esc(r.tipo)}</b>${(r.fotos || []).length ? ' ' + SG.chip('📷 ' + r.fotos.length) : ''}` },
    { name: 'instalacionId', label: 'Instalación', type: 'ref', col: 'instalaciones', required: true, list: true },
    { name: 'empleadoId', label: 'Reportado por', type: 'ref', col: 'empleados', filter: e => e.estado === 'Activo', list: true },
    { name: 'gravedad', label: 'Gravedad', type: 'select', required: true, list: true, chip: true, options: ['Baja', 'Media', 'Alta'] },
    { name: 'estado', label: 'Estado', type: 'select', required: true, list: true, chip: true, options: ['Abierta', 'Cerrada'] },
    { name: 'descripcion', label: 'Descripción de lo ocurrido', type: 'textarea', required: true },
    { name: 'resolucion', label: 'Acciones tomadas / resolución', type: 'textarea' },
    { name: 'fotos', label: 'Fotos', type: 'images' },
    { name: 'visibleCliente', label: 'Visible para el cliente en su portal', type: 'checkbox', full: true }
  ];

  SG.verNovedad = (n) => {
    const can = SG.can('edit');
    const m = SG.modal({
      title: n.tipo, wide: true,
      body: `<div class="row" style="margin-bottom:14px">${SG.estadoChip(n.gravedad)} ${SG.estadoChip(n.estado)} ${n.visibleCliente ? SG.chip('Visible al cliente', 'info') : ''}</div>
        <div class="grid g3" style="margin-bottom:16px"><div><div class="muted small">Fecha</div><b>${d.fmtDT(n.fechaHora)}</b></div><div><div class="muted small">Instalación</div><b>${esc(SG.nombre('instalaciones', n.instalacionId))}</b></div><div><div class="muted small">Reportado por</div><b>${esc(SG.nombre('empleados', n.empleadoId))}</b></div></div>
        <h3>Descripción</h3><p style="white-space:pre-wrap">${esc(n.descripcion)}</p>
        ${n.resolucion ? `<h3>Resolución</h3><p style="white-space:pre-wrap">${esc(n.resolucion)}</p>` : ''}
        ${(n.fotos || []).length ? `<h3 style="margin-bottom:8px">Fotos</h3><div class="thumbs">${n.fotos.map(f => `<a href="${f}" target="_blank"><img src="${f}" style="width:140px;height:140px"></a>`).join('')}</div>` : ''}
        ${n.lat ? `<p>${SG.mapLink(n.lat, n.lng)}</p>` : ''}`,
      foot: can ? `<button class="btn" data-ed>${SG.icon('edit')}Editar</button>${n.estado === 'Abierta' ? `<button class="btn primary" data-close>${SG.icon('check')}Cerrar novedad</button>` : ''}` : ''
    });
    if (!can) return;
    SG.$('[data-ed]', m.el).onclick = () => { m.close(); SG.formModal({ title: 'Editar novedad', wide: true, fields: SG.F.novedad, values: n, onSave: v => { db.update('novedades', n.id, v); SG.toast('Guardado'); }, onDelete: () => db.remove('novedades', n.id) }); };
    const c = SG.$('[data-close]', m.el);
    if (c) c.onclick = () => {
      const res = prompt('Acciones tomadas / resolución:', n.resolucion || '');
      if (res === null) return;
      db.update('novedades', n.id, { estado: 'Cerrada', resolucion: res }); m.close(); SG.toast('Novedad cerrada');
    };
  };

  SG.route({
    path: 'novedades', title: 'Libro de novedades', icon: 'book', group: 'Operación', roles: ['admin', 'supervisor'],
    render(el) {
      const ab = db.where('novedades', n => n.estado === 'Abierta').length;
      el.innerHTML = SG.head('Libro de novedades', `Registro digital de incidentes y entregas de turno · ${ab} abiertas`, `<button class="btn" data-csv>${SG.icon('download')}Exportar</button>`) + '<div data-c></div>';
      SG.crud(SG.$('[data-c]', el), {
        col: 'novedades', fields: SG.F.novedad, newLabel: 'Registrar novedad', wide: true,
        sort: (a, b) => b.fechaHora.localeCompare(a.fechaHora),
        defaults: () => ({ fechaHora: new Date().toISOString(), estado: 'Abierta', gravedad: 'Media', visibleCliente: true }),
        filters: [
          { name: 'estado', label: 'Estado', options: ['Abierta', 'Cerrada'] },
          { name: 'tipo', label: 'Tipo', options: SG.TIPOS_NOV },
          { name: 'gravedad', label: 'Gravedad', options: ['Alta', 'Media', 'Baja'] },
          { name: 'instalacionId', label: 'Instalación', options: () => db.all('instalaciones').map(i => ({ value: i.id, label: i.nombre })) }
        ],
        onRow: SG.verNovedad
      });
      SG.$('[data-csv]', el).onclick = () => SG.download('novedades.csv', SG.csv([['Fecha', 'Tipo', 'Instalación', 'Cliente', 'Reportado por', 'Gravedad', 'Estado', 'Descripción', 'Resolución'],
        ...db.all('novedades').map(n => { const i = db.get('instalaciones', n.instalacionId); return [d.fmtDT(n.fechaHora), n.tipo, i && i.nombre, i && SG.nombre('clientes', i.clienteId), SG.nombre('empleados', n.empleadoId), n.gravedad, n.estado, n.descripcion, n.resolucion]; })]));
    }
  });
})(window.SG);
