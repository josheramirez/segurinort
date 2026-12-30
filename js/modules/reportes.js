/* Módulo 13 — Reportes y estadísticas */
(function (SG) {
  const d = SG.d, db = SG.db, esc = SG.esc;

  SG.route({
    path: 'reportes', title: 'Reportes', icon: 'chart', group: 'Administración', roles: ['admin', 'supervisor'],
    render(el) {
      const hoy = d.today(), mesAct = hoy.slice(0, 7);
      const meses = [...Array(6)].map((_, k) => { const x = d.parse(hoy.slice(0, 8) + '01'); x.setMonth(x.getMonth() - 5 + k); return d.ymd(x).slice(0, 7); });
      const lblMes = ym => d.monthName(Number(ym.slice(5)) - 1).slice(0, 3);
      const novs = db.where('novedades', n => n.tipo !== 'Entrega de turno');
      const ymOf = n => d.ym(d.ymd(new Date(n.fechaHora)));
      const novPeriodo = novs.filter(n => ymOf(n) >= meses[0]);

      const porMes = meses.map(m => ({ label: lblMes(m), value: novs.filter(n => ymOf(n) === m).length }));
      const cuenta = (arr, key) => { const o = {}; arr.forEach(x => { const k = key(x); o[k] = (o[k] || 0) + 1; }); return Object.entries(o).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); };
      const porTipo = cuenta(novPeriodo, n => n.tipo);
      const porInst = cuenta(novPeriodo, n => SG.nombre('instalaciones', n.instalacionId));
      const desde30 = d.addDays(hoy, -30);
      const cumInst = db.where('instalaciones', i => i.activa !== false).map(i => ({ label: i.nombre, value: SG.cumplimiento(db.where('turnos', t => t.instalacionId === i.id && t.fecha >= desde30 && t.fecha <= hoy)).pct || 0 })).sort((a, b) => a.value - b.value);
      const he = db.where('empleados', e => e.estado === 'Activo').map(e => ({ label: e.nombre, value: SG.resumenMes(e, mesAct).he })).filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
      const ingresos = meses.map(m => ({ label: lblMes(m), value: db.where('empleados', e => d.ym(e.fechaIngreso || '0000-00') === m).length }));
      const egresos = meses.map(m => ({ label: lblMes(m), value: db.where('empleados', e => e.fechaEgreso && d.ym(e.fechaEgreso) === m).length }));
      const dot = db.where('empleados', e => e.estado === 'Activo').length;
      const egr6 = egresos.reduce((s, x) => s + x.value, 0);
      const vis = db.where('visitas', v => v.fecha >= desde30);
      const venc = SG.vencimientos(30);

      el.innerHTML = SG.head('Reportes', 'Indicadores de los últimos 6 meses', `<button class="btn" onclick="print()">${SG.icon('print')}Imprimir</button>`) + `
        <div class="grid g4">
          <div class="card kpi"><div class="lbl">Novedades (6 meses)</div><div class="val">${novPeriodo.length}</div><div class="sub">${novPeriodo.filter(n => n.gravedad === 'Alta').length} de gravedad alta</div></div>
          <div class="card kpi"><div class="lbl">Rotación (6 meses)</div><div class="val">${dot ? Math.round(egr6 / dot * 100) : 0}%</div><div class="sub">${egr6} egresos · dotación ${dot}</div></div>
          <div class="card kpi"><div class="lbl">Visitas de supervisión (30 d)</div><div class="val">${vis.length}</div><div class="sub">${new Set(vis.map(v => v.instalacionId)).size} instalaciones visitadas</div></div>
          <div class="card kpi"><div class="lbl">Vencimientos (30 d)</div><div class="val">${venc.length}</div><div class="sub">${venc.filter(v => v.dias < 0).length} ya vencidos</div></div>
        </div>
        <div class="grid g2 mt">
          <div class="card"><div class="card-head"><h2>Novedades por mes</h2></div><div class="card-pad">${SG.bars(porMes)}</div></div>
          <div class="card"><div class="card-head"><h2>Novedades por tipo</h2></div><div class="card-pad">${SG.hbars(porTipo.slice(0, 8))}</div></div>
          <div class="card"><div class="card-head"><h2>Cumplimiento de rondas · 30 días</h2></div><div class="card-pad">${SG.hbars(cumInst, { suffix: '%', max: 100, cls: i => SG.pctCls(i.value) })}</div></div>
          <div class="card"><div class="card-head"><h2>Novedades por instalación</h2></div><div class="card-pad">${SG.hbars(porInst.slice(0, 8))}</div></div>
          <div class="card"><div class="card-head"><h2>Horas extra · ${d.monthName(Number(mesAct.slice(5)) - 1)}</h2><span class="muted small">top 10</span></div><div class="card-pad">${SG.hbars(he, { suffix: ' h', cls: () => 'warn' })}</div></div>
          <div class="card"><div class="card-head"><h2>Ingresos y egresos de personal</h2></div><div class="card-pad"><div class="grid g2"><div><div class="muted small">Ingresos</div>${SG.bars(ingresos, { color: 'var(--ok)' })}</div><div><div class="muted small">Egresos</div>${SG.bars(egresos, { color: 'var(--bad)' })}</div></div></div></div>
        </div>`;
    }
  });
})(window.SG);
