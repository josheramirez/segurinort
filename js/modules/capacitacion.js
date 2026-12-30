/* Módulo 10 — Capacitación y cursos */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  SG.F = SG.F || {};
  SG.F.capacitacion = [
    { name: 'empleadoId', label: 'Trabajador', type: 'ref', col: 'empleados', required: true, list: true, filter: e => e.estado === 'Activo' },
    { name: 'cursoId', label: 'Curso', type: 'ref', col: 'cursos', required: true, list: true },
    { name: 'fecha', label: 'Fecha de realización', type: 'date', required: true, list: true },
    { name: 'vence', label: 'Vence', type: 'date', vence: true, list: true, help: 'Si lo dejas vacío se calcula con la vigencia del curso.' },
    { name: 'clienteId', label: 'Inducción específica de cliente (opcional)', type: 'ref', col: 'clientes' },
    { name: 'obs', label: 'Observaciones', full: true }
  ];
  /* Completa la fecha de vencimiento según la vigencia del curso */
  SG.F.capValidate = v => {
    const c = db.get('cursos', v.cursoId);
    if (!v.vence && c && c.vigenciaMeses) { const x = d.parse(v.fecha); x.setMonth(x.getMonth() + Number(c.vigenciaMeses)); v.vence = d.ymd(x); }
  };
  const cursoFields = [
    { name: 'nombre', label: 'Nombre del curso', required: true, list: true, full: true },
    { name: 'vigenciaMeses', label: 'Vigencia (meses, 0 = no vence)', type: 'number', list: true, show: r => r.vigenciaMeses ? r.vigenciaMeses + ' meses' : 'No vence' },
    { name: 'obligatorio', label: 'Obligatorio para guardias', type: 'checkbox', list: true }
  ];

  SG.route({
    path: 'capacitacion', title: 'Capacitación', icon: 'grad', group: 'Personas', roles: ['admin', 'supervisor'],
    render(el) {
      const st = SG.keep('capacitacion', { tab: 'matriz' });
      el.innerHTML = SG.head('Capacitación', 'Cursos realizados, vencimientos e inducciones exigidas por los clientes.') + '<div class="tabs" data-tabs></div><div data-body></div>';
      const body = SG.$('[data-body]', el);
      const show = t => {
        st.tab = t;
        SG.tabs(SG.$('[data-tabs]', el), [{ id: 'matriz', label: 'Matriz por trabajador' }, { id: 'reg', label: 'Registros' }, { id: 'cursos', label: 'Cursos' }], t, show);
        if (t === 'reg') SG.crud(body, { col: 'capacitaciones', fields: SG.F.capacitacion, newLabel: 'Registrar curso', validate: SG.F.capValidate, defaults: () => ({ fecha: d.today() }), sort: (a, b) => (a.vence || '9').localeCompare(b.vence || '9'), filters: [{ name: 'cursoId', label: 'Curso', options: () => db.all('cursos').map(c => ({ value: c.id, label: c.nombre })) }] });
        else if (t === 'cursos') SG.crud(body, { col: 'cursos', fields: cursoFields, newLabel: 'Nuevo curso', defaults: () => ({ vigenciaMeses: 12, obligatorio: true }) });
        else matriz(body);
      };
      show(st.tab);
    }
  });

  function matriz(el) {
    const cursos = db.all('cursos'), hoy = d.today();
    const emps = db.where('empleados', e => e.estado === 'Activo' && e.cargo !== 'Administrativo').sort((a, b) => a.nombre.localeCompare(b.nombre));
    const celda = (e, c) => {
      const regs = db.where('capacitaciones', x => x.empleadoId === e.id && x.cursoId === c.id).sort((a, b) => (b.vence || '9999').localeCompare(a.vence || '9999'));
      const r = regs[0];
      if (!r) return c.obligatorio ? '<span class="chip bad">Falta</span>' : '<span class="muted">—</span>';
      if (!r.vence) return '<span class="chip ok">✔</span>';
      const n = d.diff(hoy, r.vence);
      return `<span class="chip ${n < 0 ? 'bad' : n <= 30 ? 'warn' : 'ok'}" title="Vence ${d.fmt(r.vence)}">${n < 0 ? 'Vencido' : n <= 30 ? n + ' d' : '✔'}</span>`;
    };
    const faltas = emps.reduce((s, e) => s + cursos.filter(c => c.obligatorio && !db.all('capacitaciones').some(x => x.empleadoId === e.id && x.cursoId === c.id && (!x.vence || x.vence >= hoy))).length, 0);
    el.innerHTML = `<p class="muted" style="margin-top:0">${faltas} cursos obligatorios faltantes o vencidos en total. ✔ vigente · número = días para vencer.</p>
      <div class="card table-wrap"><table><thead><tr><th>Trabajador</th><th>OS-10</th>${cursos.map(c => `<th title="${esc(c.nombre)}">${esc(c.nombre.length > 18 ? c.nombre.slice(0, 17) + '…' : c.nombre)}</th>`).join('')}</tr></thead>
      <tbody>${emps.map(e => `<tr class="click" data-e="${e.id}"><td class="nowrap"><b>${esc(e.nombre)}</b><div class="muted small">${esc(e.cargo)}</div></td><td>${SG.venceChip(e.os10Vence)}</td>${cursos.map(c => `<td>${celda(e, c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    SG.$$('[data-e]', el).forEach(r => r.onclick = () => { SG.keep('personal-tab', {}).tab = 'cursos'; SG.go('personal/' + r.dataset.e); });
  }
})(window.SG);
