/* Módulo 12 — Inventario y activos */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;
  const TIPOS = ['Radio', 'Celular', 'Linterna', 'Vehículo', 'Detector de metales', 'Cámara corporal', 'Computador', 'Otro'];

  const fields = [
    { name: 'tipo', label: 'Tipo', type: 'select', required: true, list: true, options: TIPOS },
    { name: 'descripcion', label: 'Descripción', required: true, list: true, show: r => `<b>${esc(r.descripcion)}</b><div class="muted small">${esc(r.serie || '')}</div>` },
    { name: 'serie', label: 'N° serie / patente / IMEI' },
    { name: 'estado', label: 'Estado', type: 'select', required: true, list: true, chip: true, options: ['Operativo', 'En reparación', 'De baja'] },
    { name: 'asignadoA', label: 'Asignado a', type: 'ref', col: 'empleados', list: true, filter: e => e.estado === 'Activo', show: r => r.asignadoA ? esc(SG.nombre('empleados', r.asignadoA)) : r.instalacionId ? esc(SG.nombre('instalaciones', r.instalacionId)) : '<span class="muted">En bodega</span>' },
    { name: 'instalacionId', label: 'O dejado en instalación', type: 'ref', col: 'instalaciones' },
    { name: 'valor', label: 'Valor de compra', type: 'number', money: true },
    { name: 'proximaMantencion', label: 'Próxima mantención / revisión técnica', type: 'date', vence: true, list: true },
    { name: 'obs', label: 'Observaciones', type: 'textarea' }
  ];

  SG.route({
    path: 'inventario', title: 'Inventario', icon: 'box', group: 'Administración', roles: ['admin', 'supervisor'],
    render(el) {
      const all = db.all('activos');
      const porTipo = TIPOS.map(t => ({ t, n: all.filter(a => a.tipo === t && a.estado !== 'De baja').length })).filter(x => x.n);
      el.innerHTML = SG.head('Inventario y activos', `${all.filter(a => a.estado !== 'De baja').length} equipos · ${all.filter(a => a.estado === 'En reparación').length} en reparación`) +
        `<div class="row" style="margin-bottom:16px">${porTipo.map(x => SG.chip(x.t + ': ' + x.n, 'info')).join('')}</div><div data-c></div>`;
      SG.crud(SG.$('[data-c]', el), {
        col: 'activos', fields, newLabel: 'Nuevo equipo', wide: true, defaults: () => ({ estado: 'Operativo', tipo: 'Radio' }),
        sort: (a, b) => a.tipo.localeCompare(b.tipo) || a.descripcion.localeCompare(b.descripcion, 'es', { numeric: true }),
        filters: [{ name: 'tipo', label: 'Tipo', options: TIPOS }, { name: 'estado', label: 'Estado', options: ['Operativo', 'En reparación', 'De baja'] }]
      });
    }
  });
})(window.SG);
