/* Módulo 11 — Apoyo a remuneraciones y ausencias */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  const ausFields = [
    { name: 'empleadoId', label: 'Trabajador', type: 'ref', col: 'empleados', required: true, list: true, filter: e => e.estado === 'Activo' },
    { name: 'tipo', label: 'Tipo', type: 'select', required: true, list: true, options: ['Vacaciones', 'Licencia médica', 'Permiso con goce', 'Permiso sin goce', 'Falta injustificada', 'Permiso'] },
    { name: 'desde', label: 'Desde', type: 'date', required: true, list: true },
    { name: 'hasta', label: 'Hasta', type: 'date', required: true, list: true },
    { name: 'dias', label: 'Días', hideForm: true, list: true, show: r => d.diff(r.desde, r.hasta) + 1 },
    { name: 'folio', label: 'N° folio licencia (si aplica)' },
    { name: 'obs', label: 'Observaciones', full: true },
    { name: 'respaldo', label: 'Respaldo (foto)', type: 'images' }
  ];

  /* Resumen mensual de un trabajador */
  SG.resumenMes = (e, ym) => {
    const lim = db.config().horasSemanales, fac = db.config().factorHE || 1.5;
    const ts = db.where('turnos', t => t.empleadoId === e.id && d.ym(t.fecha) === ym);
    const semanas = {};
    ts.forEach(t => { const w = d.weekStart(t.fecha); semanas[w] = (semanas[w] || 0) + d.hours(t.inicio, t.fin); });
    const horas = ts.reduce((s, t) => s + d.hours(t.inicio, t.fin), 0);
    const [y, m] = ym.split('-').map(Number);
    const diasMes = new Date(y, m, 0).getDate();
    // Semanal: exceso sobre la jornada en cada semana. Promedio: exceso sobre la jornada promediada en el mes (ciclos 4x4, 7x7…)
    const he = db.config().calculoHE === 'promedio'
      ? Math.max(0, horas - lim * diasMes / 7)
      : Object.values(semanas).reduce((s, h) => s + Math.max(0, h - lim), 0);
    const noct = ts.filter(t => d.toMin(t.fin) <= d.toMin(t.inicio) || d.toMin(t.inicio) >= 20 * 60).length;
    const dom = ts.filter(t => d.parse(t.fecha).getDay() === 0).length;
    const ini = ym + '-01', fin = d.ymd(new Date(y, m, 0));
    const aus = {};
    db.where('ausencias', a => a.empleadoId === e.id && a.desde <= fin && a.hasta >= ini).forEach(a => {
      const n = d.diff(a.desde > ini ? a.desde : ini, a.hasta < fin ? a.hasta : fin) + 1;
      aus[a.tipo] = (aus[a.tipo] || 0) + n;
    });
    // Valor hora extra (fórmula usual): sueldo / 30 × 28 / (4 × jornada semanal) × recargo
    const valorHE = (Number(e.sueldoBase) || 0) / 30 * 28 / (4 * lim) * fac;
    return { turnos: ts.length, dias: new Set(ts.map(t => t.fecha)).size, horas, he, noct, dom, aus, valorHE, montoHE: he * valorHE };
  };

  SG.route({
    path: 'remuneraciones', title: 'Remuneraciones', icon: 'wallet', group: 'Personas', roles: ['admin'],
    render(el) {
      const st = SG.keep('remu', { ym: d.today().slice(0, 7), tab: 'resumen' });
      el.innerHTML = SG.head('Apoyo a remuneraciones', 'Resumen de horas, horas extra y ausencias para el cálculo de sueldos. Exporta la planilla para tu contador o software de remuneraciones.') + '<div class="tabs" data-tabs></div><div data-body></div>';
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'resumen', label: 'Resumen mensual' }, { id: 'aus', label: 'Vacaciones, licencias y permisos' }], t, show);
        if (t === 'aus') SG.crud(body, { col: 'ausencias', fields: ausFields, newLabel: 'Registrar ausencia', sort: (a, b) => b.desde.localeCompare(a.desde), defaults: () => ({ desde: d.today(), hasta: d.today() }), validate: v => { if (v.hasta < v.desde) { alert('La fecha "hasta" debe ser posterior a "desde".'); return false; } }, filters: [{ name: 'tipo', label: 'Tipo', options: ['Vacaciones', 'Licencia médica', 'Permiso con goce', 'Permiso sin goce', 'Falta injustificada', 'Permiso'] }] });
        else resumen(body, st);
      };
      show(st.tab);
    }
  });

  function resumen(el, st) {
    const emps = db.where('empleados', e => e.estado === 'Activo').sort((a, b) => a.nombre.localeCompare(b.nombre));
    const rows = emps.map(e => ({ e, r: SG.resumenMes(e, st.ym) }));
    const tot = rows.reduce((s, x) => ({ h: s.h + x.r.horas, he: s.he + x.r.he, m: s.m + x.r.montoHE }), { h: 0, he: 0, m: 0 });
    const [y, m] = st.ym.split('-').map(Number);
    const meses = [...Array(12)].map((_, k) => { const x = new Date(y, m - 1 + 3 - k, 1); return d.ymd(x).slice(0, 7); });
    const ausTxt = a => Object.entries(a).map(([k, v]) => `${k}: ${v}`).join(', ');
    el.innerHTML = `<div class="toolbar"><select data-ym>${meses.map(x => `<option value="${x}" ${x === st.ym ? 'selected' : ''}>${d.monthName(Number(x.slice(5)) - 1)} ${x.slice(0, 4)}</option>`).join('')}</select><span style="flex:1"></span><button class="btn primary" data-csv>${SG.icon('download')}Exportar planilla (CSV / Excel)</button></div>
      <div class="grid g3"><div class="card kpi"><div class="lbl">Horas programadas</div><div class="val">${SG.num(tot.h)}</div></div><div class="card kpi ${tot.he ? 'bad' : ''}"><div class="lbl">Horas extra</div><div class="val">${SG.num(tot.he)}</div><div class="sub">sobre ${db.config().horasSemanales} h ${db.config().calculoHE === 'promedio' ? 'promedio semanal del mes' : 'en cada semana'}</div></div><div class="card kpi"><div class="lbl">Costo estimado horas extra</div><div class="val">${SG.clp(tot.m)}</div><div class="sub">referencial, recargo ${Math.round(((db.config().factorHE || 1.5) - 1) * 100)}%</div></div></div>
      <div class="card table-wrap mt"><table><thead><tr><th>Trabajador</th><th>Días</th><th>Horas</th><th>H. extra</th><th>Noches</th><th>Domingos</th><th>Ausencias</th><th class="right">Monto HE est.</th></tr></thead><tbody>
      ${rows.map(({ e, r }) => `<tr><td><b>${esc(e.nombre)}</b><div class="muted small">${esc(e.rut)} · ${esc(e.cargo)}</div></td><td>${r.dias}</td><td>${SG.num(r.horas)}</td><td>${r.he ? SG.chip(SG.num(r.he), 'warn') : '0'}</td><td>${r.noct}</td><td>${r.dom}</td><td class="small">${esc(ausTxt(r.aus)) || '<span class="muted">—</span>'}</td><td class="right">${r.montoHE ? SG.clp(r.montoHE) : '—'}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted small mt">Las horas salen de los turnos programados. Para remuneraciones, la fuente legal es el registro de asistencia (libro o sistema certificado por la Dirección del Trabajo): cruza ambos antes de pagar. La planilla sirve de base para preparar el Libro de Remuneraciones Electrónico y Previred, pero no es el formato oficial del LRE.</p>`;
    SG.$('[data-ym]', el).onchange = e => { st.ym = e.target.value; SG.render(); };
    SG.$('[data-csv]', el).onclick = () => SG.download(`remuneraciones-${st.ym}.csv`, SG.csv([
      ['RUT', 'Nombre', 'Cargo', 'Sueldo base', 'AFP', 'Salud', 'Días trabajados', 'Turnos', 'Horas', 'Horas extra', 'Valor HE', 'Monto HE', 'Turnos nocturnos', 'Domingos', 'Vacaciones', 'Licencia médica', 'Permisos', 'Faltas'],
      ...rows.map(({ e, r }) => [e.rut, e.nombre, e.cargo, e.sueldoBase, e.afp, e.salud, r.dias, r.turnos, r.horas, r.he, Math.round(r.valorHE), Math.round(r.montoHE), r.noct, r.dom, r.aus['Vacaciones'] || 0, r.aus['Licencia médica'] || 0, (r.aus['Permiso'] || 0) + (r.aus['Permiso con goce'] || 0) + (r.aus['Permiso sin goce'] || 0), r.aus['Falta injustificada'] || 0])
    ]));
  }
})(window.SG);
