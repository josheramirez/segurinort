/* Módulo 3 — Turnos y planificación */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  /* ¿El trabajador ya tiene un turno que se cruza con este? */
  SG.conflicto = (empId, t, excludeId) => {
    const [s, e] = d.span(t);
    return db.all('turnos').find(x => x.id !== excludeId && x.empleadoId === empId && Math.abs(d.diff(x.fecha, t.fecha)) <= 1 && (() => { const [s2, e2] = d.span(x); return s < e2 && s2 < e; })());
  };

  const corto = n => { const p = String(n).split(' '); return p[0] + ' ' + (p[1] || ''); };

  SG.route({
    path: 'turnos', title: 'Turnos', icon: 'calendar', group: 'Operación', roles: ['admin', 'supervisor'],
    render(el) {
      const insts = db.where('instalaciones', i => i.activa !== false);
      const st = SG.keep('turnos', { inst: insts[0] && insts[0].id, lunes: d.weekStart(d.today()) });
      if (!insts.find(i => i.id === st.inst)) st.inst = insts[0] && insts[0].id;
      const inst = db.get('instalaciones', st.inst);
      const lim = db.config().horasSemanales;
      const dias = [...Array(7)].map((_, k) => d.addDays(st.lunes, k));
      const hoy = d.today();
      const plantillas = inst ? SG.plantillas(inst) : [];
      const prom = db.config().calculoHE === 'promedio';

      el.innerHTML = SG.head('Turnos', 'Planificación semanal por instalación. Haz clic en un turno para cambiar el guardia.',
        `<button class="btn" data-copy>${SG.icon('copy')}Copiar semana anterior</button><button class="btn primary" data-ciclo>${SG.icon('swap')}Generar ciclo (4x4, 7x7…)</button>`) + `
        <div class="toolbar">
          <select data-inst>${insts.map(i => `<option value="${i.id}" ${i.id === st.inst ? 'selected' : ''}>${esc(i.nombre)} — ${esc(SG.nombre('clientes', i.clienteId))}</option>`).join('')}</select>
          <button class="btn icon" data-prev title="Semana anterior">${SG.icon('arrowL')}</button>
          <b>${d.fmt(dias[0])} al ${d.fmt(dias[6])}</b>
          <button class="btn icon" data-next title="Semana siguiente">${SG.icon('arrowR')}</button>
          <button class="btn sm" data-hoy>Hoy</button>
        </div>
        <div class="card table-wrap"><div class="week">
          <div class="wh"></div>${dias.map(f => `<div class="wh ${f === hoy ? 'today' : ''}">${d.dayName(f)} ${f.slice(8)}/${f.slice(5, 7)}</div>`).join('')}
          ${plantillas.map(p => `<div class="tpl">${p.label}<div class="muted small" style="font-weight:400">${d.hours(p.inicio, p.fin)} h</div></div>${dias.map(f => {
            const ts = db.where('turnos', t => t.instalacionId === st.inst && t.fecha === f && t.inicio === p.inicio);
            return `<div>${ts.map(t => {
              const hs = SG.horasSemana(t.empleadoId, st.lunes), hc = SG.horasControl(t.empleadoId, st.lunes), aus = SG.ausente(t.empleadoId, f);
              return `<div class="slot ${hc > lim + 0.01 || aus ? 'over' : ''}" data-t="${t.id}" title="${esc(SG.nombre('empleados', t.empleadoId))} · ${SG.num(hs)} h esta semana${aus ? ' · ' + aus.tipo : ''}">${esc(corto(SG.nombre('empleados', t.empleadoId)))}${aus ? ' ⚠' : ''}</div>`;
            }).join('') || `<div class="slot empty" data-add="${f}|${p.inicio}|${p.fin}">+ Sin cubrir</div>`}</div>`;
          }).join('')}`).join('')}
        </div>${!plantillas.length ? '<div class="empty">Esta instalación no tiene turnos definidos. Configúralos en Clientes e instalaciones.</div>' : ''}</div>
        <div class="grid g2 mt">
          <div class="card"><div class="card-head"><h2>Horas por trabajador · ${prom ? 'promedio 8 semanas' : 'esta semana'}</h2><span class="muted small">límite ${lim} h</span></div><div class="card-pad" data-horas></div></div>
          <div class="card"><div class="card-head"><h2>Ausencias en la semana</h2><a class="small" href="#/remuneraciones">Gestionar →</a></div><div class="list">${db.where('ausencias', a => a.desde <= dias[6] && a.hasta >= dias[0]).map(a => `<div class="li"><span class="dot warn"></span><div class="grow"><div class="t">${esc(SG.nombre('empleados', a.empleadoId))}</div><div class="s">${esc(a.tipo)} · ${d.fmt(a.desde)} al ${d.fmt(a.hasta)}</div></div></div>`).join('') || '<div class="empty">Sin ausencias esta semana.</div>'}</div></div>
        </div>`;

      // Horas de todos los que trabajan esta semana
      const emps = db.where('empleados', e => e.estado === 'Activo' && (e.cargo === 'Guardia' || e.cargo === 'Supervisor'))
        .map(e => ({ label: e.nombre, value: SG.horasControl(e.id, st.lunes) })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
      SG.$('[data-horas]', el).innerHTML = SG.hbars(emps.slice(0, 14), { suffix: ' h', max: Math.max(lim + 12, ...emps.map(x => x.value)), cls: i => i.value > lim + 0.01 ? 'bad' : i.value > lim - 4 ? 'warn' : 'ok' }) + (emps.length > 14 ? `<div class="muted small mt">… ${emps.length - 14} trabajadores más con menos horas</div>` : '');

      SG.$('[data-inst]', el).onchange = e => { st.inst = e.target.value; SG.render(); };
      SG.$('[data-prev]', el).onclick = () => { st.lunes = d.addDays(st.lunes, -7); SG.render(); };
      SG.$('[data-next]', el).onclick = () => { st.lunes = d.addDays(st.lunes, 7); SG.render(); };
      SG.$('[data-hoy]', el).onclick = () => { st.lunes = d.weekStart(hoy); SG.render(); };
      SG.$('.week', el).onclick = e => {
        const s = e.target.closest('[data-t]'), a = e.target.closest('[data-add]');
        if (s) asignar(db.get('turnos', s.dataset.t));
        if (a) { const [fecha, inicio, fin] = a.dataset.add.split('|'); asignar({ instalacionId: st.inst, fecha, inicio, fin }); }
      };
      SG.$('[data-ciclo]', el).onclick = () => ciclo(inst);
      SG.$('[data-copy]', el).onclick = () => {
        let n = 0;
        db.where('turnos', t => t.instalacionId === st.inst && t.fecha >= d.addDays(st.lunes, -7) && t.fecha < st.lunes).forEach(t => {
          const f = d.addDays(t.fecha, 7);
          if (db.all('turnos').some(x => x.instalacionId === t.instalacionId && x.fecha === f && x.inicio === t.inicio)) return;
          db.data.turnos.push({ id: SG.uid(), instalacionId: t.instalacionId, empleadoId: t.empleadoId, fecha: f, inicio: t.inicio, fin: t.fin }); n++;
        });
        db.save(); SG.toast(n + ' turnos copiados');
      };
    }
  });

  function opcionesGuardia(t, actual) {
    const lunes = d.weekStart(t.fecha);
    return db.where('empleados', e => e.estado === 'Activo' && (e.cargo === 'Guardia' || e.cargo === 'Supervisor'))
      .map(e => {
        const hs = SG.horasSemana(e.id, lunes), aus = SG.ausente(e.id, t.fecha), conf = SG.conflicto(e.id, t, t.id);
        const vencido = e.os10Vence && e.os10Vence < t.fecha;
        const nota = aus ? ' — ' + aus.tipo : conf ? ' — ocupado en ' + SG.nombre('instalaciones', conf.instalacionId) : vencido ? ' — OS-10 vencida' : '';
        return { e, hs, bloqueado: !!(aus || conf), txt: `${e.nombre} · ${SG.num(hs)} h${nota}`, score: (aus || conf ? 1000 : 0) + (vencido ? 500 : 0) + hs };
      }).sort((a, b) => a.score - b.score)
      .map(o => `<option value="${o.e.id}" ${o.e.id === actual ? 'selected' : ''} ${o.bloqueado && o.e.id !== actual ? 'disabled' : ''}>${esc(o.txt)}</option>`).join('');
  }

  function asignar(t) {
    const nuevo = !t.id;
    const m = SG.modal({
      title: (nuevo ? 'Asignar turno' : 'Turno') + ` · ${d.dayName(t.fecha)} ${d.fmt(t.fecha)}`,
      body: `<p class="muted" style="margin-top:0">${esc(SG.nombre('instalaciones', t.instalacionId))} · ${t.inicio}–${t.fin} (${d.hours(t.inicio, t.fin)} h)</p>
        <label class="f">Guardia <select data-emp><option value="">— Seleccionar —</option>${opcionesGuardia(t, t.empleadoId)}</select>
        <span class="muted small" style="font-weight:400">Ordenados por menos horas en la semana. Los ausentes u ocupados aparecen deshabilitados.</span></label>`,
      foot: `${nuevo ? '' : `<button class="btn danger" data-del style="margin-right:auto">${SG.icon('trash')}Quitar turno</button>`}<button class="btn" data-c>Cancelar</button><button class="btn primary" data-ok>${SG.icon('check')}Guardar</button>`
    });
    SG.$('[data-c]', m.el).onclick = m.close;
    SG.$('[data-ok]', m.el).onclick = () => {
      const emp = SG.$('[data-emp]', m.el).value; if (!emp) return alert('Selecciona un guardia');
      nuevo ? db.insert('turnos', Object.assign({}, t, { empleadoId: emp })) : db.update('turnos', t.id, { empleadoId: emp });
      m.close(); SG.toast('Turno asignado');
    };
    if (!nuevo) SG.$('[data-del]', m.el).onclick = () => { db.remove('turnos', t.id); m.close(); SG.toast('Turno quitado'); };
  }

  function ciclo(inst) {
    if (!inst) return;
    const pl = SG.plantillas(inst);
    const fields = [
      { name: 'empleadoId', label: 'Guardia', type: 'ref', col: 'empleados', required: true, full: true, filter: e => e.estado === 'Activo' && (e.cargo === 'Guardia' || e.cargo === 'Supervisor') },
      { name: 'turno', label: 'Turno', type: 'select', required: true, options: pl.map(p => ({ value: p.inicio + '|' + p.fin, label: p.label })) },
      { name: 'patron', label: 'Patrón', type: 'select', required: true, options: ['4x4', '5x2', '6x1', '7x7', '10x10', '14x14'] },
      { name: 'desde', label: 'Primer día de trabajo', type: 'date', required: true },
      { name: 'hasta', label: 'Hasta', type: 'date', required: true }
    ];
    SG.formModal({
      title: 'Generar ciclo de turnos · ' + inst.nombre, fields, saveLabel: 'Generar',
      values: { patron: '4x4', desde: d.today(), hasta: d.addDays(d.today(), 27), turno: pl[0] && pl[0].inicio + '|' + pl[0].fin },
      onSave: v => {
        const [on, off] = v.patron.split('x').map(Number), [inicio, fin] = v.turno.split('|');
        let n = 0, saltados = 0;
        for (let f = v.desde, k = 0; f <= v.hasta && k < 400; f = d.addDays(f, 1), k++) {
          if (k % (on + off) >= on) continue;
          const t = { instalacionId: inst.id, empleadoId: v.empleadoId, fecha: f, inicio, fin };
          const ocupado = db.all('turnos').some(x => x.instalacionId === inst.id && x.fecha === f && x.inicio === inicio);
          if (ocupado || SG.conflicto(v.empleadoId, t) || SG.ausente(v.empleadoId, f)) { saltados++; continue; }
          db.data.turnos.push(Object.assign({ id: SG.uid() }, t)); n++;
        }
        db.save();
        SG.toast(`${n} turnos creados${saltados ? ` · ${saltados} omitidos (ya cubiertos, ausencia o cruce)` : ''}`);
      }
    });
  }
})(window.SG);
