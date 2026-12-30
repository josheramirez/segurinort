/* Segurinort — componentes de interfaz reutilizables */
(function (SG) {
  const d = SG.d;

  /* ---------- Íconos (trazos estilo "lucide") ---------- */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
    building: '<rect x="4" y="3" width="11" height="18" rx="1.5"/><path d="M15 9h4.5a.5.5 0 0 1 .5.5V21"/><path d="M8 7h3M8 11h3M8 15h3M3 21h18"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
    alert: '<path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h14"/><path d="M8 7h8M8 11h6"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/>',
    shield: '<path d="M12 2.5 4 5.5v6c0 5 3.4 8.9 8 10 4.6-1.1 8-5 8-10v-6z"/><path d="m9 12 2 2 4-4"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    drone: '<circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/><path d="m7 7 2 2M17 7l-2 2M7 17l2-2M17 17l-2-2"/>',
    grad: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2M6 6l9-3 1 3"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx=".5"/><rect x="12" y="8" width="3" height="10" rx=".5"/><rect x="17" y="5" width="3" height="13" rx=".5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    radio: '<path d="M8 3 6 7M4 7h16v13H4z"/><circle cx="15" cy="13.5" r="3"/><path d="M7 11h3M7 14h3M7 17h3"/>',
    arrowL: '<path d="m15 18-6-6 6-6"/>', arrowR: '<path d="m9 18 6-6-6-6"/>',
    siren: '<path d="M7 18v-6a5 5 0 0 1 10 0v6M5 21h14v-3H5zM12 3V1M4.2 6.2 3 5M19.8 6.2 21 5M21 12h1M2 12h1"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'
  };
  SG.icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24">${P[n] || ''}</svg>`;

  SG.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  SG.$ = (sel, el = document) => el.querySelector(sel);
  SG.$$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  SG.initials = n => String(n || '?').split(' ').filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  SG.clp = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');
  SG.num = n => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('es-CL');

  /* ---------- Chips ---------- */
  SG.chip = (txt, cls = '') => `<span class="chip ${cls}">${SG.esc(txt)}</span>`;
  SG.venceChip = (fecha) => {
    if (!fecha) return '<span class="muted">—</span>';
    const n = d.diff(d.today(), fecha);
    if (n < 0) return SG.chip('Vencido ' + d.fmt(fecha), 'bad');
    if (n <= 30) return SG.chip(d.fmt(fecha) + ' · ' + n + ' d', 'warn');
    return SG.chip(d.fmt(fecha), 'ok');
  };
  SG.estadoChip = (txt) => {
    const map = { 'Abierta': 'bad', 'Activa': 'bad', 'Cerrada': 'ok', 'Atendida': 'ok', 'Activo': 'ok', 'Operativo': 'ok', 'Realizado': 'ok', 'Planificado': 'info', 'En reparación': 'warn', 'De baja': '', 'Desvinculado': '', 'Alta': 'bad', 'Media': 'warn', 'Baja': '' };
    return SG.chip(txt, map[txt] ?? '');
  };

  /* ---------- Toast, modal, confirmación ---------- */
  SG.toast = (msg) => {
    const t = document.createElement('div'); t.className = 'toast';
    t.innerHTML = SG.icon('check') + SG.esc(msg);
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  };

  SG.modal = ({ title, body, foot, wide, onMount }) => {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-h"><h2>${SG.esc(title)}</h2><button class="btn icon" data-x aria-label="Cerrar">${SG.icon('x')}</button></div>
      <div class="modal-b">${body || ''}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); if (api.onClose) api.onClose(); if (SG._dirty && !SG.modalOpen()) { SG._dirty = false; SG.rerender(); } };
    const esc = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
    bg.querySelector('[data-x]').onclick = close;
    document.body.appendChild(bg);
    const api = { el: bg.querySelector('.modal'), close };
    if (onMount) onMount(api.el, api);
    return api;
  };
  SG.modalOpen = () => !!document.querySelector('.modal-bg');

  SG.confirm = (msg, { ok = 'Eliminar', danger = true } = {}) => new Promise(res => {
    let done = false;
    const m = SG.modal({
      title: 'Confirmar', body: `<p style="margin:0">${SG.esc(msg)}</p>`,
      foot: `<button class="btn" data-no>Cancelar</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-ok>${SG.esc(ok)}</button>`
    });
    m.onClose = () => { if (!done) res(false); };
    m.el.querySelector('[data-no]').onclick = () => m.close();
    m.el.querySelector('[data-ok]').onclick = () => { done = true; m.close(); res(true); };
  });

  /* ---------- Formularios declarativos ----------
   * Campo: {name, label, type, options, col (para ref), full, required, list, show, placeholder}
   * type: text | email | tel | number | date | time | month | textarea | select | ref | checkbox | images */
  const opts = f => typeof f.options === 'function' ? f.options() : (f.options || []);
  const refOpts = f => {
    let rows = SG.db.all(f.col);
    if (f.filter) rows = rows.filter(f.filter);
    return rows.map(r => ({ value: r.id, label: f.label2 ? f.label2(r) : SG.nombre(f.col, r.id) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  };
  SG.fieldHTML = (f, v) => {
    const id = 'f_' + f.name, req = f.required ? 'required' : '';
    let val = v ?? '';
    if (f.type === 'datetime-local' && val) { const x = new Date(val); val = d.ymd(x) + 'T' + d.hm(val); }
    let input;
    switch (f.type) {
      case 'textarea': input = `<textarea id="${id}" name="${f.name}" ${req} placeholder="${SG.esc(f.placeholder || '')}">${SG.esc(val)}</textarea>`; break;
      case 'select': input = `<select id="${id}" name="${f.name}" ${req}>${f.required ? '' : '<option value=""></option>'}${opts(f).map(o => { const ov = typeof o === 'object' ? o.value : o, ol = typeof o === 'object' ? o.label : o; return `<option value="${SG.esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${SG.esc(ol)}</option>`; }).join('')}</select>`; break;
      case 'ref': input = `<select id="${id}" name="${f.name}" ${req}><option value="">— Seleccionar —</option>${refOpts(f).map(o => `<option value="${o.value}" ${o.value === val ? 'selected' : ''}>${SG.esc(o.label)}</option>`).join('')}</select>`; break;
      case 'checkbox': return `<label class="f check ${f.full ? 'full' : ''}"><input type="checkbox" name="${f.name}" ${val ? 'checked' : ''}> ${SG.esc(f.label)}</label>`;
      case 'images': input = `<div class="thumbs" data-thumbs="${f.name}"></div><input type="file" accept="image/*" capture="environment" multiple data-img="${f.name}">`; break;
      default: input = `<input id="${id}" type="${f.type || 'text'}" name="${f.name}" value="${SG.esc(val)}" ${req} ${f.step ? `step="${f.step}"` : ''} placeholder="${SG.esc(f.placeholder || '')}">`;
    }
    return `<label class="f ${f.full || f.type === 'textarea' || f.type === 'images' ? 'full' : ''}">${SG.esc(f.label)}${f.required ? ' *' : ''}${input}${f.help ? `<span class="muted small" style="font-weight:400">${SG.esc(f.help)}</span>` : ''}</label>`;
  };
  SG.formHTML = (fields, v = {}) => `<form class="form-grid" novalidate>${fields.filter(f => !f.hideForm).map(f => SG.fieldHTML(f, v[f.name])).join('')}</form>`;

  /* Conecta los campos de imagen (comprime a JPEG para ahorrar espacio) */
  SG.bindImages = (root, values = {}) => {
    SG.$$('[data-img]', root).forEach(inp => {
      const name = inp.dataset.img, box = SG.$(`[data-thumbs="${name}"]`, root);
      inp._imgs = [...(values[name] || [])];
      const draw = () => { box.innerHTML = inp._imgs.map((src, i) => `<img src="${src}" title="Clic para quitar" data-i="${i}" style="cursor:pointer">`).join(''); };
      box.onclick = e => { const i = e.target.dataset.i; if (i !== undefined) { inp._imgs.splice(+i, 1); draw(); } };
      inp.onchange = async () => { for (const file of inp.files) inp._imgs.push(await SG.compress(file)); inp.value = ''; draw(); };
      draw();
    });
  };
  SG.compress = (file, max = 900) => new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .6));
    };
    img.onerror = rej; img.src = url;
  });

  SG.readForm = (root, fields) => {
    const out = {}, missing = [];
    fields.filter(f => !f.hideForm).forEach(f => {
      if (f.type === 'images') { out[f.name] = SG.$(`[data-img="${f.name}"]`, root)._imgs || []; return; }
      const el = root.querySelector(`[name="${f.name}"]`); if (!el) return;
      let v = f.type === 'checkbox' ? el.checked : el.value.trim();
      if (f.type === 'number' && v !== '') v = Number(v);
      if (f.type === 'datetime-local' && v) v = new Date(v).toISOString();
      if (f.required && (v === '' || v === null)) missing.push(f.label);
      out[f.name] = v;
    });
    return { values: out, missing };
  };

  /* Abre un formulario en modal. onSave(values) puede devolver false para no cerrar */
  SG.formModal = ({ title, fields, values = {}, onSave, onDelete, wide, saveLabel = 'Guardar' }) => {
    const m = SG.modal({
      title, wide, body: SG.formHTML(fields, values),
      foot: `${onDelete ? `<button class="btn danger" data-del style="margin-right:auto">${SG.icon('trash')}Eliminar</button>` : ''}<button class="btn" data-cancel>Cancelar</button><button class="btn primary" data-save>${SG.icon('check')}${SG.esc(saveLabel)}</button>`,
      onMount: el => SG.bindImages(el, values)
    });
    const form = SG.$('form', m.el);
    SG.$('[data-cancel]', m.el).onclick = m.close;
    const save = () => {
      const { values: v, missing } = SG.readForm(form, fields);
      if (missing.length) { alert('Completa: ' + missing.join(', ')); return; }
      if (onSave(v) !== false) m.close();
    };
    SG.$('[data-save]', m.el).onclick = save;
    form.onsubmit = e => { e.preventDefault(); save(); };
    if (onDelete) SG.$('[data-del]', m.el).onclick = async () => { if (await SG.confirm('¿Eliminar este registro? No se puede deshacer.')) { onDelete(); m.close(); } };
    return m;
  };

  /* Muestra el valor de un campo en una tabla */
  SG.cell = (f, r) => {
    if (f.show) return f.show(r);
    const v = r[f.name];
    if (f.type === 'date') return f.vence ? SG.venceChip(v) : d.fmt(v);
    if (f.type === 'datetime-local') return '<span class="nowrap">' + d.fmtDT(v) + '</span>';
    if (f.type === 'ref') return SG.esc(SG.nombre(f.col, v));
    if (f.type === 'checkbox') return v ? SG.chip('Sí', 'ok') : SG.chip('No');
    if (f.type === 'number' && f.money) return SG.clp(v);
    if (f.chip) return v ? SG.estadoChip(v) : '';
    return SG.esc(v ?? '');
  };

  /* ---------- CRUD genérico ----------
   * cfg: {col, fields, title, newLabel, filter(row), sort(a,b), defaults(), filters:[{name,label,options}],
   *       readOnly, onRow(row) (clic en fila), extraTools (html), afterRender(el), empty} */
  SG.crud = (el, cfg) => {
    const state = SG.keep('crud:' + (cfg.key || cfg.col), { q: '', f: {} });
    const listFields = cfg.fields.filter(f => f.list);
    const can = !cfg.readOnly && SG.can('edit');
    el.innerHTML = `<div class="toolbar">
        <div class="search">${SG.icon('search')}<input placeholder="Buscar…" data-q></div>
        ${(cfg.filters || []).map(f => `<select data-filter="${f.name}"><option value="">${SG.esc(f.label)}: todos</option>${(typeof f.options === 'function' ? f.options() : f.options).map(o => { const v = typeof o === 'object' ? o.value : o, l = typeof o === 'object' ? o.label : o; return `<option value="${SG.esc(v)}">${SG.esc(l)}</option>`; }).join('')}</select>`).join('')}
        ${cfg.extraTools || ''}
        <span style="flex:1"></span>
        ${can ? `<button class="btn primary" data-new>${SG.icon('plus')}${SG.esc(cfg.newLabel || 'Nuevo')}</button>` : ''}
      </div><div class="card table-wrap" data-table></div>`;
    const draw = () => {
      let rows = SG.db.all(cfg.col).slice();
      if (cfg.filter) rows = rows.filter(cfg.filter);
      Object.entries(state.f).forEach(([k, v]) => { if (v) rows = rows.filter(r => String(r[k]) === v); });
      if (state.q) {
        const q = state.q.toLowerCase();
        rows = rows.filter(r => listFields.some(f => {
          const v = f.type === 'ref' ? SG.nombre(f.col, r[f.name]) : r[f.name];
          return String(v ?? '').toLowerCase().includes(q);
        }));
      }
      if (cfg.sort) rows.sort(cfg.sort);
      const t = SG.$('[data-table]', el);
      if (!rows.length) { t.innerHTML = `<div class="empty">${SG.esc(cfg.empty || 'No hay registros.')}</div>`; return; }
      const shown = rows.slice(0, 300);
      t.innerHTML = `<table><thead><tr>${listFields.map(f => `<th>${SG.esc(f.label)}</th>`).join('')}${can ? '<th></th>' : ''}</tr></thead>
        <tbody>${shown.map(r => `<tr data-id="${r.id}" class="${cfg.onRow || can ? 'click' : ''}">${listFields.map(f => `<td>${SG.cell(f, r)}</td>`).join('')}${can ? `<td class="act"><button class="btn icon" data-edit="${r.id}" title="Editar">${SG.icon('edit')}</button></td>` : ''}</tr>`).join('')}</tbody></table>
        ${rows.length > 300 ? `<div class="empty small">Mostrando 300 de ${rows.length}. Usa la búsqueda para filtrar.</div>` : ''}`;
    };
    const edit = (row) => SG.formModal({
      title: row ? 'Editar' : (cfg.newLabel || 'Nuevo'), fields: cfg.fields, wide: cfg.wide,
      values: row || (cfg.defaults ? cfg.defaults() : {}),
      onSave: v => { if (cfg.validate && cfg.validate(v, row) === false) return false; row ? SG.db.update(cfg.col, row.id, v) : SG.db.insert(cfg.col, Object.assign({}, cfg.fixed, v)); SG.toast('Guardado'); },
      onDelete: row ? () => { SG.db.remove(cfg.col, row.id); SG.toast('Eliminado'); } : null
    });
    SG.$('[data-q]', el).value = state.q;
    SG.$('[data-q]', el).oninput = e => { state.q = e.target.value; draw(); };
    SG.$$('[data-filter]', el).forEach(s => { s.value = state.f[s.dataset.filter] || ''; s.onchange = () => { state.f[s.dataset.filter] = s.value; draw(); }; });
    const nb = SG.$('[data-new]', el); if (nb) nb.onclick = () => edit(null);
    SG.$('[data-table]', el).onclick = e => {
      const eb = e.target.closest('[data-edit]');
      if (eb) { e.stopPropagation(); edit(SG.db.get(cfg.col, eb.dataset.edit)); return; }
      if (e.target.closest('a[href]')) return;   // los enlaces dentro de la fila navegan sin abrir el formulario
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      const row = SG.db.get(cfg.col, tr.dataset.id);
      if (cfg.onRow) cfg.onRow(row); else if (can) edit(row);
    };
    draw();
    if (cfg.afterRender) cfg.afterRender(el);
    return { draw, edit };
  };

  /* ---------- Gráficos simples ---------- */
  SG.bars = (items, { color } = {}) => {
    const max = Math.max(1, ...items.map(i => i.value));
    return `<div class="bars">${items.map(i => `<div class="b" title="${SG.esc(i.label)}: ${i.value}"><em>${SG.num(i.value)}</em><i style="height:${i.value / max * 100}%;${color ? 'background:' + color : ''}"></i><span>${SG.esc(i.label)}</span></div>`).join('')}</div>`;
  };
  SG.hbars = (items, { suffix = '', max: mx, cls } = {}) => {
    const max = mx || Math.max(1, ...items.map(i => i.value));
    return items.map(i => `<div class="hbar"><span class="lbl" title="${SG.esc(i.label)}">${SG.esc(i.label)}</span><div class="progress ${cls ? cls(i) : ''}"><i style="width:${Math.min(100, i.value / max * 100)}%"></i></div><b class="right">${SG.num(i.value)}${suffix}</b></div>`).join('') || '<div class="empty">Sin datos</div>';
  };
  SG.pctCls = p => p === null ? '' : p >= 90 ? 'ok' : p >= 70 ? 'warn' : 'bad';

  /* ---------- Varios ---------- */
  SG.download = (name, content, type = 'text/csv;charset=utf-8') => {
    const blob = new Blob([type.startsWith('text/csv') ? '\ufeff' + content : content], { type });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  SG.csv = rows => rows.map(r => r.map(v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n');

  SG.qrSVG = (text, cell = 4) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag(cell, 2); };

  SG.tabs = (el, tabs, active, onPick) => {
    el.innerHTML = tabs.map(t => `<a href="javascript:void 0" data-t="${t.id}" class="${t.id === active ? 'active' : ''}">${SG.esc(t.label)}</a>`).join('');
    el.onclick = e => { const a = e.target.closest('[data-t]'); if (a) onPick(a.dataset.t); };
  };

  SG.geo = () => new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, prec: Math.round(p.coords.accuracy || 0) }), () => res(null), { timeout: 6000, enableHighAccuracy: true });
  });
  SG.mapLink = (lat, lng) => lat ? `<a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener">${SG.icon('pin')} Ver en mapa</a>` : '<span class="muted">Sin GPS</span>';

  /* ---------- Mapas (Leaflet + OpenStreetMap, gratuito) ----------
   * Crea un mapa en el elemento. Si se pasa "keep", recuerda el zoom y el centro entre redibujos. */
  SG.mapa = (el, { keep, height = 520 } = {}) => {
    if (!window.L) { el.innerHTML = '<div class="empty">No se pudo cargar el mapa.</div>'; return null; }
    el.style.height = typeof height === 'number' ? height + 'px' : height;
    const m = L.map(el, { zoomControl: true, attributionControl: true });
    // Capas base: calles (OpenStreetMap) o foto satelital (Esri). La elección se recuerda.
    const pref = SG.keep('mapa-base', { base: 'Calles' });
    const bases = {
      'Calles': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }),
      'Satélite': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 18, attribution: 'Imagen © Esri, Maxar, Earthstar Geographics' })
    };
    (bases[pref.base] || bases['Calles']).addTo(m);
    L.control.layers(bases, null, { position: 'topright', collapsed: false }).addTo(m);
    m.on('baselayerchange', e => { pref.base = e.name; });
    if (keep && keep.center) m.setView(keep.center, keep.zoom);
    else m.setView([-27.3668, -70.3323], 12);
    if (keep) m.on('moveend', () => { const c = m.getCenter(); keep.center = [c.lat, c.lng]; keep.zoom = m.getZoom(); });
    setTimeout(() => m.invalidateSize(), 50);
    return m;
  };
  /* Marcador circular con iniciales o texto corto */
  SG.pin = (txt, color = '#2f6bff', extra = '') => L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15],
    html: `<div class="pin ${extra}" style="background:${color}">${SG.esc(txt)}</div>` });
})(window.SG);
