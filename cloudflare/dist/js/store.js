/* Segurinort — capa de datos.
 * Guarda todo en localStorage del navegador. Toda la app pasa por SG.db,
 * así que más adelante se puede cambiar por un backend (Supabase, PocketBase,
 * API propia) sin tocar los módulos. */
window.SG = window.SG || {};

(function (SG) {
  const KEY = 'segurinort.v1';
  const COLS = ['usuarios', 'empleados', 'documentos', 'epp', 'clientes', 'instalaciones', 'puntos',
    'turnos', 'rondas', 'novedades', 'alertas', 'visitas', 'cursos', 'capacitaciones', 'drones',
    'vuelos', 'ausencias', 'activos', 'ubicaciones', 'vehiculos', 'posiciones'];

  /* ---------- Fechas (siempre hora local) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const d = {
    ymd(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); },
    today() { return d.ymd(new Date()); },
    parse(s) { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd); },
    addDays(s, n) { const x = d.parse(s); x.setDate(x.getDate() + n); return d.ymd(x); },
    diff(a, b) { return Math.round((d.parse(b) - d.parse(a)) / 864e5); }, // días de a a b
    weekStart(s) { const x = d.parse(s); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return d.ymd(x); },
    fmt(s) { if (!s) return '—'; const [y, m, dd] = s.slice(0, 10).split('-'); return dd + '-' + m + '-' + y; },
    fmtDT(iso) { if (!iso) return '—'; const x = new Date(iso); return d.fmt(d.ymd(x)) + ' ' + pad(x.getHours()) + ':' + pad(x.getMinutes()); },
    hm(iso) { const x = new Date(iso); return pad(x.getHours()) + ':' + pad(x.getMinutes()); },
    dayName(s) { return ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][d.parse(s).getDay()]; },
    monthName(m) { return ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][m]; },
    ym(s) { return s.slice(0, 7); },
    toMin(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; },
    /* Horas de un turno; si fin <= inicio cruza la medianoche */
    hours(ini, fin) { let a = d.toMin(ini), b = d.toMin(fin); if (b <= a) b += 1440; return (b - a) / 60; },
    /* Inicio y fin reales (Date) de un turno */
    span(t) {
      const s = d.parse(t.fecha); s.setMinutes(d.toMin(t.inicio));
      const e = new Date(s.getTime() + d.hours(t.inicio, t.fin) * 36e5);
      return [s, e];
    },
    pad
  };
  SG.d = d;

  SG.uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7);

  /* ---------- Base de datos ---------- */
  const listeners = new Set();
  const db = {
    data: null,
    load() {
      try { db.data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db.data = null; }
      if (!db.data || !db.data.version) { db.data = seed(); db.save(true); }
      COLS.forEach(c => { db.data[c] = db.data[c] || []; });
      if (migrate(db.data)) db.save(true);
    },
    save(silent) {
      try { localStorage.setItem(KEY, JSON.stringify(db.data)); }
      catch (e) { alert('No hay espacio suficiente en el navegador. Exporta un respaldo y borra fotos antiguas.'); throw e; }
      if (!silent) listeners.forEach(fn => fn());
    },
    onChange(fn) { listeners.add(fn); },
    all(col) { return db.data[col]; },
    get(col, id) { return db.data[col].find(r => r.id === id); },
    where(col, fn) { return db.data[col].filter(fn); },
    insert(col, obj) { const r = Object.assign({ id: SG.uid() }, obj); db.data[col].push(r); db.save(); return r; },
    update(col, id, patch) { const r = db.get(col, id); if (r) Object.assign(r, patch); db.save(); return r; },
    remove(col, id) { db.data[col] = db.data[col].filter(r => r.id !== id); db.save(); },
    config() { return db.data.config; },
    setConfig(patch) { Object.assign(db.data.config, patch); db.save(); },
    exportJSON() { return JSON.stringify(db.data); },
    importJSON(txt) { const x = JSON.parse(txt); if (!x.version) throw new Error('Archivo no válido'); db.data = x; COLS.forEach(c => { x[c] = x[c] || []; }); migrate(x); db.save(); },
    reset() { db.data = seed(); migrate(db.data); db.save(); },
    sizeKB() { return Math.round((localStorage.getItem(KEY) || '').length / 1024); }
  };
  SG.db = db;

  /* ---------- Telemetría: distancias y geocercas ---------- */
  /* Distancia en metros entre dos puntos {lat, lng} (fórmula de haversine) */
  SG.distM = (a, b) => {
    const R = 6371000, rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  SG.largoRuta = pts => pts.reduce((s, p, i) => i ? s + SG.distM(pts[i - 1], p) : 0, 0);
  /* ¿El punto está dentro de la geocerca de la instalación? null si la instalación no tiene coordenadas.
     Se descuenta la precisión del GPS (hasta 100 m) para no alertar por un error de lectura. */
  SG.dentroPerimetro = (inst, lat, lng, precision = 0) => {
    if (!inst || inst.lat === '' || inst.lat == null || inst.lng === '' || inst.lng == null) return null;
    const dist = SG.distM({ lat: Number(inst.lat), lng: Number(inst.lng) }, { lat, lng });
    return dist <= (Number(inst.radio) || 150) + Math.min(precision || 0, 100);
  };
  /* Distancia (m) entre el lugar donde se escaneó la ronda y el punto QR. null si falta algún dato. */
  SG.distRonda = (r, p) => {
    p = p || db.get('puntos', r.puntoId);
    if (!p || r.lat == null || r.lat === '' || p.lat == null || p.lat === '') return null;
    return Math.round(SG.distM({ lat: Number(r.lat), lng: Number(r.lng) }, { lat: Number(p.lat), lng: Number(p.lng) }));
  };
  /* Marcación sospechosa: escaneada lejos del punto (posible QR fotografiado o copiado).
     Se descuenta la precisión del GPS, hasta 50 m. */
  SG.rondaLejos = (r, p) => { const dm = SG.distRonda(r, p); return dm != null && dm - Math.min(r.prec || 0, 50) > (Number(db.config().rondaDistMax) || 50); };
  /* Un tramo entre dos marcaciones de la misma ronda que dura esto o más se destaca como pausa */
  SG.PAUSA_MIN = 15;
  /* Color de cada ronda (1.ª, 2.ª, 3.ª…) para distinguirlas en los mapas */
  SG.colorVuelta = n => ['#e07a00', '#7b3fe4', '#0f9fa8', '#d6336c', '#2f6bff', '#8a6d00', '#3f8f2f', '#b5179e'][(n - 1) % 8];
  /* "1 h 05 min" */
  SG.durMin = m => m == null ? '—' : m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min' : m + ' min';
  /* Estado de las rondas de un turno, punto por punto */
  SG.estadoRondas = t => {
    const inst = db.get('instalaciones', t.instalacionId); if (!inst) return null;
    const [s, e] = d.span(t), now = new Date();
    const frac = s > now ? 0 : Math.min(1, (now - s) / (e - s));
    const esp = Math.round((inst.rondasPorTurno || 0) * frac);
    const scans = db.data.rondas.filter(r => r.turnoId === t.id).sort((a, b) => a.t.localeCompare(b.t));
    const pts = db.data.puntos.filter(p => p.instalacionId === inst.id).map(p => {
      const mias = scans.filter(r => r.puntoId === p.id), n = mias.length;
      const estado = esp === 0 ? 'pendiente' : n >= esp ? 'ok' : n > 0 ? 'parcial' : 'omitido';
      return { p, n, esp, estado, scans: mias };
    });
    const lejos = scans.filter(r => SG.rondaLejos(r));
    const c = SG.cumplimiento([t]);
    // Separa las marcaciones en vueltas (rondas): una vuelta nueva empieza cuando se repite un punto ya marcado en la vuelta actual
    const vueltas = [], vueltaDe = {};
    let cur = null;
    scans.forEach(r => {
      if (!cur || cur._p.has(r.puntoId)) { cur = { n: vueltas.length + 1, scans: [], _p: new Set() }; vueltas.push(cur); }
      cur.scans.push(r); cur._p.add(r.puntoId); vueltaDe[r.id] = cur.n;
    });
    vueltas.forEach(v => {
      const a0 = new Date(v.scans[0].t), a1 = new Date(v.scans[v.scans.length - 1].t);
      v.inicio = v.scans[0].t; v.fin = v.scans[v.scans.length - 1].t; v.min = Math.round((a1 - a0) / 6e4);
      v.puntos = v._p.size; v.completa = v._p.size >= pts.length; delete v._p;
      v.tramos = v.scans.slice(1).map((r, k) => ({ de: v.scans[k], a: r, min: Math.round((new Date(r.t) - new Date(v.scans[k].t)) / 6e4) }));
      v.tramos.forEach(x => { x.pausa = x.min >= SG.PAUSA_MIN; });
    });
    // Tiempo entre una vuelta y la siguiente
    vueltas.forEach((v, k) => { v.esperaAntes = k ? Math.round((new Date(v.inicio) - new Date(vueltas[k - 1].fin)) / 6e4) : null; });
    return { inst, turno: t, activo: s <= now && now < e, esp, pts, scans, lejos, vueltas, vueltaDe, pct: c.pct, hechas: c.hechas, esperadas: c.esperadas };
  };

  /* Última posición conocida (ubicación de guardia o de vehículo) */
  SG.ultimaPos = (col, campo, id) => db.data[col].filter(r => r[campo] === id).reduce((a, b) => !a || b.t > a.t ? b : a, null);

  /* ---------- Utilidades de dominio ---------- */
  SG.nombre = (col, id) => { const r = id && db.get(col, id); return r ? (r.nombre || r.razonSocial || r.modelo || r.descripcion || '—') : '—'; };

  SG.rutDV = function (num) {
    let s = 0, m = 2;
    for (let i = String(num).length - 1; i >= 0; i--) { s += Number(String(num)[i]) * m; m = m === 7 ? 2 : m + 1; }
    const r = 11 - (s % 11);
    return r === 11 ? '0' : r === 10 ? 'K' : String(r);
  };
  SG.fmtRut = num => String(num).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + SG.rutDV(num);

  /* Turnos de una instalación definidos como "08:00-20:00;20:00-08:00" */
  SG.plantillas = inst => (inst.turnosTipo || '').split(';').map(s => s.trim()).filter(Boolean)
    .map(s => { const [inicio, fin] = s.split('-'); return { inicio, fin, label: inicio + '–' + fin }; });

  /* Empleado ausente (vacaciones, licencia...) en una fecha */
  SG.ausente = (empId, fecha) => db.data.ausencias.find(a => a.empleadoId === empId && a.desde <= fecha && a.hasta >= fecha);

  /* Horas por semana (lunes) de un empleado */
  SG.horasSemana = (empId, lunes) => {
    const fin = d.addDays(lunes, 6);
    return db.data.turnos.filter(t => t.empleadoId === empId && t.fecha >= lunes && t.fecha <= fin)
      .reduce((s, t) => s + d.hours(t.inicio, t.fin), 0);
  };

  /* Horas a comparar con el límite legal: semanal, o promedio de 4 semanas
     cuando la empresa trabaja con jornada excepcional por ciclos (4x4, 7x7…).
     8 semanas = 56 días, múltiplo exacto de los ciclos 4x4, 7x7 y 14x14 */
  SG.horasControl = (empId, lunes) => {
    if (db.data.config.calculoHE !== 'promedio') return SG.horasSemana(empId, lunes);
    let t = 0; for (let k = 0; k < 8; k++) t += SG.horasSemana(empId, d.addDays(lunes, -7 * k));
    return t / 8;
  };

  /* Turnos activos en este momento */
  SG.turnosAhora = () => {
    const now = new Date();
    return db.data.turnos.filter(t => { const [s, e] = d.span(t); return s <= now && now < e; });
  };

  /* Cumplimiento de rondas para un conjunto de turnos ya iniciados */
  SG.cumplimiento = (turnos) => {
    let esperadas = 0, hechas = 0;
    const now = new Date();
    turnos.forEach(t => {
      const inst = db.get('instalaciones', t.instalacionId); if (!inst) return;
      const pts = db.data.puntos.filter(p => p.instalacionId === inst.id).length;
      const [s, e] = d.span(t);
      if (s > now) return;
      const frac = Math.min(1, (now - s) / (e - s));
      const esp = Math.round((inst.rondasPorTurno || 0) * frac) * pts;
      esperadas += esp;
      hechas += Math.min(esp, db.data.rondas.filter(r => r.turnoId === t.id).length);
    });
    return { esperadas, hechas, pct: esperadas ? Math.min(100, Math.round(hechas / esperadas * 100)) : null };
  };

  /* Todos los vencimientos relevantes (OS-10, DGAC, cursos, mantenciones, contratos) */
  SG.vencimientos = (dias = 45) => {
    const hoy = d.today(), out = [];
    const add = (fecha, que, quien, link) => { if (!fecha) return; const n = d.diff(hoy, fecha); if (n <= dias) out.push({ fecha, dias: n, que, quien, link }); };
    db.data.empleados.filter(e => e.estado === 'Activo').forEach(e => {
      add(e.os10Vence, 'Credencial OS-10', e.nombre, '#/personal/' + e.id);
      add(e.dgacVence, 'Credencial DGAC (piloto)', e.nombre, '#/drones');
    });
    db.data.capacitaciones.forEach(c => {
      const e = db.get('empleados', c.empleadoId); if (!e || e.estado !== 'Activo') return;
      add(c.vence, 'Curso: ' + SG.nombre('cursos', c.cursoId), e.nombre, '#/capacitacion');
    });
    db.data.drones.forEach(x => add(x.proximaMantencion, 'Mantención dron', x.modelo, '#/drones'));
    db.data.activos.forEach(x => add(x.proximaMantencion, 'Mantención ' + x.tipo.toLowerCase(), x.descripcion, '#/inventario'));
    db.data.clientes.forEach(c => add(c.contratoFin, 'Fin de contrato', c.razonSocial, '#/clientes'));
    return out.sort((a, b) => a.dias - b.dias);
  };

  /* Turnos sin cubrir en los próximos N días */
  SG.sinCubrir = (dias = 7) => {
    const hoy = d.today(), out = [];
    db.data.instalaciones.filter(i => i.activa !== false).forEach(inst => {
      SG.plantillas(inst).forEach(p => {
        for (let k = 0; k < dias; k++) {
          const f = d.addDays(hoy, k);
          const ok = db.data.turnos.some(t => t.instalacionId === inst.id && t.fecha === f && t.inicio === p.inicio);
          if (!ok) out.push({ inst, fecha: f, plantilla: p });
        }
      });
    });
    return out;
  };

  /* ---------- Datos de demostración ---------- */
  function seed() {
    let s = 20261221;
    const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const hoy = d.today();
    const id = SG.uid;
    const D = { version: 1 };
    COLS.forEach(c => { D[c] = []; });
    D.config = { empresa: 'Segurinort SpA', ciudad: 'Copiapó', horasSemanales: 42, factorHE: 1.5, rondasMin: 10, calculoHE: 'promedio' };

    const nombres = ['Juan', 'Pedro', 'Luis', 'Carlos', 'José', 'Miguel', 'Jorge', 'Francisco', 'Diego', 'Manuel', 'Cristián', 'Rodrigo', 'Patricio', 'Héctor', 'Sergio', 'Marcelo', 'Claudio', 'Andrés', 'Felipe', 'Ricardo', 'María', 'Carolina', 'Paola', 'Daniela', 'Camila', 'Valentina', 'Fernanda', 'Jessica', 'Karen', 'Andrea', 'Nicolás', 'Matías', 'Sebastián', 'Gonzalo', 'Alejandro'];
    const apellidos = ['González', 'Muñoz', 'Rojas', 'Díaz', 'Pérez', 'Soto', 'Contreras', 'Silva', 'Martínez', 'Sepúlveda', 'Morales', 'Rodríguez', 'López', 'Fuentes', 'Hernández', 'Torres', 'Araya', 'Flores', 'Espinoza', 'Valenzuela', 'Castillo', 'Tapia', 'Reyes', 'Gutiérrez', 'Castro', 'Pizarro', 'Álvarez', 'Vásquez', 'Cortés', 'Ramírez'];
    const afps = ['Capital', 'Cuprum', 'Habitat', 'Modelo', 'PlanVital', 'ProVida', 'Uno'];
    const salud = ['Fonasa', 'Fonasa', 'Fonasa', 'Banmédica', 'Colmena', 'Consalud', 'Cruz Blanca'];
    const calles = ['Los Carrera', 'Chacabuco', 'Atacama', 'O\'Higgins', 'Colipí', 'Copayapu', 'Henríquez', 'Yerbas Buenas', 'Rodríguez', 'Vallejos'];

    // 40 empleados
    for (let i = 0; i < 40; i++) {
      const cargo = i < 2 ? 'Administrativo' : i < 5 ? 'Supervisor' : i === 5 ? 'Operador de dron' : 'Guardia';
      const num = int(12000000, 21000000);
      const n = pick(nombres) + ' ' + pick(apellidos) + ' ' + pick(apellidos);
      D.empleados.push({
        id: id(), rut: SG.fmtRut(num), nombre: n, cargo, estado: 'Activo',
        telefono: '+56 9 ' + int(4000, 9999) + ' ' + int(1000, 9999),
        email: n.split(' ')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '.' + i + '@correo.cl',
        direccion: pick(calles) + ' ' + int(100, 2500) + ', Copiapó',
        afp: pick(afps), salud: pick(salud), tipoContrato: rnd() < .8 ? 'Indefinido' : 'Plazo fijo',
        fechaIngreso: d.addDays(hoy, -int(40, 1800)), fechaEgreso: '',
        contactoEmergencia: pick(nombres) + ' — +56 9 ' + int(4000, 9999) + ' ' + int(1000, 9999),
        os10Numero: cargo === 'Administrativo' ? '' : String(int(100000, 999999)),
        os10Vence: cargo === 'Administrativo' ? '' : d.addDays(hoy, i % 9 === 0 ? int(-15, 25) : int(60, 1000)),
        dgacVence: cargo === 'Operador de dron' ? d.addDays(hoy, 38) : '',
        sueldoBase: cargo === 'Guardia' ? 560000 : cargo === 'Supervisor' ? 850000 : 720000
      });
    }
    // Dos ex-trabajadores, para el indicador de rotación
    for (let i = 0; i < 2; i++) {
      D.empleados.push({ id: id(), rut: SG.fmtRut(int(12000000, 21000000)), nombre: pick(nombres) + ' ' + pick(apellidos), cargo: 'Guardia', estado: 'Desvinculado', telefono: '', email: '', direccion: '', afp: pick(afps), salud: 'Fonasa', tipoContrato: 'Plazo fijo', fechaIngreso: d.addDays(hoy, -int(200, 400)), fechaEgreso: d.addDays(hoy, -int(20, 120)), contactoEmergencia: '', os10Numero: '', os10Vence: '', dgacVence: '', sueldoBase: 560000 });
    }
    const emp = D.empleados;
    const guardias = emp.filter(e => e.cargo === 'Guardia' && e.estado === 'Activo');

    emp.forEach(e => {
      D.documentos.push({ id: id(), empleadoId: e.id, tipo: 'Contrato de trabajo', fecha: e.fechaIngreso, vence: '', obs: '' });
      D.documentos.push({ id: id(), empleadoId: e.id, tipo: 'Certificado de antecedentes', fecha: e.fechaIngreso, vence: '', obs: '' });
      if (e.cargo === 'Guardia' || e.cargo === 'Supervisor') {
        D.epp.push({ id: id(), empleadoId: e.id, item: 'Uniforme completo', cantidad: 2, fecha: e.fechaIngreso, firmado: true });
        D.epp.push({ id: id(), empleadoId: e.id, item: 'Zapatos de seguridad', cantidad: 1, fecha: e.fechaIngreso, firmado: true });
        D.epp.push({ id: id(), empleadoId: e.id, item: 'Chaleco reflectante', cantidad: 1, fecha: d.addDays(hoy, -int(10, 200)), firmado: rnd() < .85 });
      }
    });

    // Clientes e instalaciones (nombres ficticios)
    const cli = [
      ['Servicios Mineros del Norte Ltda. (demo)', 'Minería', 2],
      ['Comercial Atacama SpA (demo)', 'Comercio', 1],
      ['Condominio Valle Verde (demo)', 'Condominio', 1],
      ['Transportes y Bodegas Copayapu (demo)', 'Logística', 2],
      ['Constructora Río Copiapó (demo)', 'Construcción', 1]
    ];
    const sitios = [
      ['Campamento Faena Norte', 'Camino a Paipote km 12'], ['Bodega de Insumos', 'Ruta C-35 km 4'],
      ['Local Centro', 'Calle Atacama 540, Copiapó'],
      ['Portería Principal', 'Av. Copayapu 3200, Copiapó'],
      ['Centro de Distribución', 'Panamericana Norte km 810'], ['Patio de Camiones', 'Panamericana Norte km 812'],
      ['Obra Edificio Los Carrera', 'Los Carrera 1450, Copiapó']
    ];
    let si = 0;
    cli.forEach(([razon, rubro, nInst], ci) => {
      const c = { id: id(), rut: SG.fmtRut(int(76000000, 77999999)), razonSocial: razon, rubro, contacto: pick(nombres) + ' ' + pick(apellidos), telefono: '+56 52 2' + int(100000, 999999), email: 'contacto@cliente' + (ci + 1) + '.cl', contratoInicio: d.addDays(hoy, -int(120, 700)), contratoFin: d.addDays(hoy, ci === 4 ? 30 : int(90, 500)), valorMensual: int(30, 120) * 100000 };
      D.clientes.push(c);
      for (let k = 0; k < nInst; k++) {
        const [nom, dir] = sitios[si++];
        const soloDia = rubro === 'Comercio';
        D.instalaciones.push({ id: id(), clienteId: c.id, nombre: nom, direccion: dir, activa: true, rondasPorTurno: soloDia ? 2 : 3, turnosTipo: soloDia ? '09:00-21:00' : '08:00-20:00;20:00-08:00', consignas: 'Controlar acceso de personas y vehículos, registrando patente y RUT.\nRealizar rondas por todos los puntos de control según programa.\nNo permitir ingreso sin autorización del contacto del cliente.\nAnte una emergencia: llamar al supervisor y luego a Carabineros (133).' });
      }
    });

    D.instalaciones.forEach(inst => {
      const n = int(3, 5), lugares = ['Acceso principal', 'Perímetro norte', 'Perímetro sur', 'Bodega', 'Estacionamiento', 'Sala eléctrica', 'Acceso posterior'];
      for (let k = 0; k < n; k++) D.puntos.push({ id: id(), instalacionId: inst.id, nombre: lugares[k], codigo: Math.random().toString(36).slice(2, 8).toUpperCase() });
    });

    // Turnos 4x4 desde hace 8 semanas hasta 14 días adelante
    let gi = 0;
    D.instalaciones.forEach(inst => {
      SG.plantillas(inst).forEach((p, pi) => {
        const A = guardias[gi++], B = guardias[gi++];
        for (let k = -56; k <= 14; k++) {
          const f = d.addDays(hoy, k);
          const block = Math.floor((k + 100 + pi * 2) / 4) % 2;
          if (k > 2 && rnd() < .04) continue; // algunos turnos futuros sin cubrir
          D.turnos.push({ id: id(), instalacionId: inst.id, empleadoId: (block ? B : A).id, fecha: f, inicio: p.inicio, fin: p.fin });
        }
      });
    });

    // Rondas (escaneos) del último mes
    const now = new Date(), desdeRondas = d.addDays(hoy, -31);
    D.turnos.forEach(t => {
      const [ts, te] = d.span(t); if (ts > now || t.fecha < desdeRondas) return;
      const inst = D.instalaciones.find(i => i.id === t.instalacionId);
      const pts = D.puntos.filter(p => p.instalacionId === inst.id);
      const dur = te - ts;
      for (let r = 0; r < inst.rondasPorTurno; r++) {
        if (rnd() < .07) continue; // ronda omitida
        pts.forEach((p, pi) => {
          const when = new Date(ts.getTime() + dur * (r + .4) / inst.rondasPorTurno + pi * 4 * 6e4 + int(0, 6) * 6e4);
          if (when < now) D.rondas.push({ id: id(), puntoId: p.id, instalacionId: inst.id, empleadoId: t.empleadoId, turnoId: t.id, t: when.toISOString() });
        });
      }
    });

    // Novedades
    const tipos = ['Persona sospechosa', 'Acceso no autorizado', 'Falla eléctrica / técnica', 'Daño a la propiedad', 'Robo / hurto', 'Accidente', 'Emergencia médica', 'Otro'];
    const descs = {
      'Persona sospechosa': 'Se observa a persona merodeando el perímetro. Se le pide retirarse y se informa al supervisor.',
      'Acceso no autorizado': 'Vehículo intenta ingresar sin autorización. Se niega el acceso y se registra la patente.',
      'Falla eléctrica / técnica': 'Corte de energía en sector bodega por aprox. 40 minutos. Se informa al encargado del cliente.',
      'Daño a la propiedad': 'Se detecta malla perimetral cortada en sector norte. Se toman fotos y se informa.',
      'Robo / hurto': 'Se constata faltante de herramientas en contenedor. Se da aviso a Carabineros y al cliente.',
      'Accidente': 'Trabajador del cliente sufre caída menor en acceso. Se le presta asistencia.',
      'Emergencia médica': 'Visita presenta malestar. Se llama a SAMU (131) y se acompaña hasta su llegada.',
      'Otro': 'Portón de acceso vehicular presenta falla en el motor. Queda operando en modo manual.'
    };
    for (let k = 0; k < 34; k++) {
      const t = pick(D.turnos.filter(x => x.fecha <= hoy));
      const tipo = pick(tipos), when = new Date(d.span(t)[0].getTime() + int(1, 10) * 36e5);
      if (when > now) continue;
      const diasAtras = int(0, 170), w = new Date(when.getTime() - diasAtras * 864e5);
      D.novedades.push({ id: id(), instalacionId: t.instalacionId, empleadoId: t.empleadoId, fechaHora: w.toISOString(), tipo, gravedad: tipo.match(/Robo|Emergencia|Accidente/) ? 'Alta' : pick(['Baja', 'Media', 'Media']), descripcion: descs[tipo], fotos: [], estado: diasAtras < 4 && rnd() < .6 ? 'Abierta' : 'Cerrada', visibleCliente: true });
    }
    D.turnos.filter(t => t.fecha >= d.addDays(hoy, -2) && t.fecha < hoy).slice(0, 8).forEach(t => {
      D.novedades.push({ id: id(), instalacionId: t.instalacionId, empleadoId: t.empleadoId, fechaHora: d.span(t)[1].toISOString(), tipo: 'Entrega de turno', gravedad: 'Baja', descripcion: 'Turno sin novedades relevantes. Se entregan llaves, radio y libro al relevo.', fotos: [], estado: 'Cerrada', visibleCliente: false });
    });
    D.novedades.sort((a, b) => b.fechaHora.localeCompare(a.fechaHora));

    D.alertas.push({ id: id(), tipo: 'Pánico', empleadoId: guardias[3].id, instalacionId: D.instalaciones[1].id, fechaHora: new Date(now - 9 * 864e5).toISOString(), lat: null, lng: null, estado: 'Atendida', atendidaPor: emp[2].nombre, obs: 'Falsa alarma, activación accidental.' });

    // Visitas de supervisión
    for (let k = 0; k < 16; k++) {
      const inst = pick(D.instalaciones), f = d.addDays(hoy, -int(0, 30));
      D.visitas.push({ id: id(), supervisorId: emp[int(2, 4)].id, instalacionId: inst.id, fecha: f, hora: pad(int(8, 22)) + ':' + pad(int(0, 59)), presentacion: rnd() < .9, uniforme: rnd() < .9, libro: rnd() < .85, consignas: rnd() < .9, equipos: rnd() < .95, observaciones: pick(['Sin observaciones.', 'Se refuerza registro en libro de novedades.', 'Guardia sin chaleco reflectante, se corrige en el momento.', 'Radio con batería baja, se reemplaza.']) });
    }
    D.visitas.sort((a, b) => b.fecha.localeCompare(a.fecha));

    // Capacitación
    const cursos = [['Primeros auxilios', 24], ['Uso y manejo de extintores', 12], ['Inducción faena minera', 12], ['Manejo defensivo', 24], ['Ley 21.659 de Seguridad Privada', 36]];
    cursos.forEach(([nombre, vig]) => D.cursos.push({ id: id(), nombre, vigenciaMeses: vig, obligatorio: nombre !== 'Manejo defensivo' }));
    emp.filter(e => e.estado === 'Activo' && e.cargo !== 'Administrativo').forEach(e => {
      D.cursos.forEach(c => {
        if (rnd() < .35) return;
        const f = d.addDays(hoy, -int(20, c.vigenciaMeses * 30 + 20));
        D.capacitaciones.push({ id: id(), empleadoId: e.id, cursoId: c.id, fecha: f, vence: d.addDays(f, c.vigenciaMeses * 30), obs: '' });
      });
    });

    // Drones
    D.drones.push({ id: id(), modelo: 'DJI Mavic 3 Enterprise', serie: '1581F5FH' + int(1000, 9999), estado: 'Operativo', horasVuelo: 86, ultimaMantencion: d.addDays(hoy, -70), proximaMantencion: d.addDays(hoy, 20) });
    D.drones.push({ id: id(), modelo: 'DJI Matrice 30T', serie: '1ZNBJ' + int(10000, 99999), estado: 'Operativo', horasVuelo: 41, ultimaMantencion: d.addDays(hoy, -30), proximaMantencion: d.addDays(hoy, 150) });
    const piloto = emp[5];
    for (let k = 0; k < 15; k++) {
      const futuro = k >= 12, f = futuro ? d.addDays(hoy, int(1, 10)) : d.addDays(hoy, -int(1, 60));
      const inst = pick(D.instalaciones.filter(i => i.turnosTipo.includes(';')));
      D.vuelos.push({ id: id(), droneId: pick(D.drones).id, pilotoId: piloto.id, instalacionId: inst.id, fecha: f, hora: pad(int(7, 21)) + ':00', duracionMin: futuro ? 0 : int(15, 45), objetivo: pick(['Patrullaje perimetral', 'Inspección de cierre perimetral', 'Verificación de alarma', 'Patrullaje nocturno térmico']), hallazgos: futuro ? '' : pick(['Sin hallazgos.', 'Se detecta acumulación de material junto a malla norte.', 'Huella de vehículo en sector no autorizado.', 'Perímetro en buen estado.']), estado: futuro ? 'Planificado' : 'Realizado' });
    }
    D.vuelos.sort((a, b) => b.fecha.localeCompare(a.fecha));

    // Ausencias
    for (let k = 0; k < 7; k++) {
      const e = pick(guardias), desde = d.addDays(hoy, int(-40, 20));
      D.ausencias.push({ id: id(), empleadoId: e.id, tipo: pick(['Vacaciones', 'Licencia médica', 'Permiso', 'Licencia médica']), desde, hasta: d.addDays(desde, int(1, 10)), obs: '' });
    }

    // Inventario
    for (let k = 1; k <= 12; k++) D.activos.push({ id: id(), tipo: 'Radio', descripcion: 'Radio Motorola DEP450 #' + k, serie: 'MT' + int(100000, 999999), estado: k === 7 ? 'En reparación' : 'Operativo', asignadoA: guardias[k] ? guardias[k].id : '', proximaMantencion: k < 3 ? d.addDays(hoy, int(5, 30)) : '' });
    for (let k = 1; k <= 8; k++) D.activos.push({ id: id(), tipo: 'Celular', descripcion: 'Celular de puesto #' + k, serie: 'IMEI 35' + int(1000000, 9999999), estado: 'Operativo', asignadoA: '', proximaMantencion: '' });
    for (let k = 1; k <= 6; k++) D.activos.push({ id: id(), tipo: 'Linterna', descripcion: 'Linterna táctica #' + k, serie: '', estado: 'Operativo', asignadoA: '', proximaMantencion: '' });
    D.activos.push({ id: id(), tipo: 'Vehículo', descripcion: 'Camioneta de supervisión', serie: 'Patente demo', estado: 'Operativo', asignadoA: emp[2].id, proximaMantencion: d.addDays(hoy, 12) });

    // Usuarios de demostración
    D.usuarios.push({ id: id(), nombre: 'Administración', email: 'admin@segurinort.cl', rol: 'admin', empleadoId: emp[0].id, clienteId: '', activo: true });
    D.usuarios.push({ id: id(), nombre: emp[2].nombre, email: 'supervisor@segurinort.cl', rol: 'supervisor', empleadoId: emp[2].id, clienteId: '', activo: true });
    const gHoy = D.turnos.find(t => t.fecha === hoy && t.inicio === '08:00');
    const gEmp = gHoy ? emp.find(e => e.id === gHoy.empleadoId) : guardias[0];
    D.usuarios.push({ id: id(), nombre: gEmp.nombre, email: 'guardia@segurinort.cl', rol: 'guardia', empleadoId: gEmp.id, clienteId: '', activo: true });
    D.usuarios.push({ id: id(), nombre: D.clientes[0].contacto, email: 'cliente@cliente1.cl', rol: 'cliente', empleadoId: '', clienteId: D.clientes[0].id, activo: true });
    return D;
  }

  /* ---------- Migraciones ----------
   * Completa datos guardados con versiones anteriores sin perder nada.
   * Devuelve true si cambió algo. */
  function migrate(D) {
    let cambio = false;
    const cfg = D.config;
    const defs = { rondaDistMax: 50, gpsIntervaloMin: 5, retencionDias: 90, supervisorWhatsapp: '', traccarUrl: '', traccarUser: '', traccarPass: '' };
    Object.entries(defs).forEach(([k, v]) => { if (cfg[k] === undefined) { cfg[k] = v; cambio = true; } });

    if (!D.telemetria) {
      D.telemetria = 1; cambio = true;
      // Coordenadas de ejemplo en Copiapó y alrededores para las instalaciones de demostración
      const coords = { 'Campamento Faena Norte': [-27.4235, -70.2650, 400], 'Bodega de Insumos': [-27.4010, -70.2880, 150], 'Local Centro': [-27.3665, -70.3318, 60],
        'Portería Principal': [-27.3555, -70.3400, 120], 'Centro de Distribución': [-27.3290, -70.3560, 250], 'Patio de Camiones': [-27.3255, -70.3590, 200], 'Obra Edificio Los Carrera': [-27.3690, -70.3290, 80] };
      D.instalaciones.forEach((i, k) => {
        const c = coords[i.nombre];
        if (i.lat === undefined || i.lat === '' || i.lat === null) {
          if (c) { i.lat = c[0]; i.lng = c[1]; } else { i.lat = -27.3668 + (k % 5 - 2) * 0.012; i.lng = -70.3323 + (k % 3 - 1) * 0.015; }
        }
        if (!i.radio) i.radio = c ? c[2] : 150;
      });
      const now = Date.now(), jit = m => (Math.random() - .5) * m / 55000;  // ~m metros en grados
      // Recorrido de hoy de los guardias en turno (cada 5 minutos, últimas 6 horas)
      D.turnos.forEach(t => {
        const [s, e] = SG.d.span(t); if (!(s <= now && now < e)) return;
        const inst = D.instalaciones.find(i => i.id === t.instalacionId); if (!inst || inst.lat === '') return;
        const r = Number(inst.radio) || 150;
        const emp = D.empleados.find(e => e.id === t.empleadoId); if (emp && !emp.gpsConsentimiento) emp.gpsConsentimiento = new Date(now - 30 * 864e5).toISOString();
        for (let x = Math.max(s.getTime(), now - 6 * 36e5); x <= now; x += 5 * 6e4) {
          D.ubicaciones.push({ id: SG.uid(), empleadoId: t.empleadoId, turnoId: t.id, instalacionId: inst.id, t: new Date(x).toISOString(), lat: Number(inst.lat) + jit(r), lng: Number(inst.lng) + jit(r), precision: 8 + Math.round(Math.random() * 15), dentro: true });
        }
      });
      // Dos camionetas con su recorrido de las últimas 4 horas entre instalaciones
      const sup = D.empleados.find(e => e.cargo === 'Supervisor' && e.estado === 'Activo');
      const v1 = { id: SG.uid(), patente: 'DEMO-01', descripcion: 'Camioneta de supervisión', conductorId: sup ? sup.id : '', traccarId: '', estado: 'Operativo' };
      const v2 = { id: SG.uid(), patente: 'DEMO-02', descripcion: 'Camioneta de patrullaje', conductorId: '', traccarId: '', estado: 'Operativo' };
      D.vehiculos.push(v1, v2);
      const ruta = (v, orden) => {
        const pts = orden.map(k => D.instalaciones[k]).filter(Boolean).map(i => ({ lat: Number(i.lat), lng: Number(i.lng) }));
        if (pts.length < 2) return;
        const n = 120; // una posición cada 2 minutos
        for (let k = 0; k <= n; k++) {
          const f = k / n * (pts.length - 1), a = pts[Math.floor(f)], b = pts[Math.min(pts.length - 1, Math.floor(f) + 1)], u = f - Math.floor(f);
          const parado = u < .25 || u > .85;   // se detiene un rato en cada instalación
          D.posiciones.push({ id: SG.uid(), vehiculoId: v.id, t: new Date(now - (n - k) * 2 * 6e4).toISOString(), lat: a.lat + (b.lat - a.lat) * u, lng: a.lng + (b.lng - a.lng) * u, vel: parado ? 0 : 35 + Math.round(Math.random() * 30) });
        }
      };
      ruta(v1, [2, 3, 4, 5, 6, 2]);
      ruta(v2, [0, 1, 6, 4, 0]);
      // Un evento histórico de salida de perímetro, ya atendido
      const g = D.turnos.find(t => t.fecha < SG.d.today());
      if (g) D.alertas.push({ id: SG.uid(), tipo: 'Fuera de perímetro', empleadoId: g.empleadoId, instalacionId: g.instalacionId, fechaHora: new Date(now - 26 * 36e5).toISOString(), lat: null, lng: null, estado: 'Atendida', atendidaPor: sup ? sup.nombre : '', obs: 'Salió a recibir un camión en el acceso exterior; informado por radio.' });
    }

    // v2: ubicación de ejemplo para los puntos de ronda, repartidos dentro de cada geocerca
    if ((D.telemetria || 0) < 2) {
      D.telemetria = 2; cambio = true;
      D.instalaciones.forEach(i => {
        if (i.lat === '' || i.lat == null) return;
        const pts = D.puntos.filter(p => p.instalacionId === i.id && (p.lat === undefined || p.lat === ''));
        const r = (Number(i.radio) || 150) * .7;
        pts.forEach((p, k) => {
          const a = (k / pts.length) * 2 * Math.PI + .4;
          p.lat = Math.round((Number(i.lat) + r * Math.cos(a) / 111320) * 1e6) / 1e6;
          p.lng = Math.round((Number(i.lng) + r * Math.sin(a) / (111320 * Math.cos(Number(i.lat) * Math.PI / 180))) * 1e6) / 1e6;
        });
      });
    }

    // v3: los puntos de ronda de ejemplo se ubican según su nombre (norte, sur, acceso…)
    if ((D.telemetria || 0) < 3) {
      D.telemetria = 3; cambio = true;
      const rumbos = [[/norte/i, 0], [/este|oriente/i, 90], [/acceso|porter|entrada|port[oó]n/i, 180], [/sur/i, 180], [/oeste|poniente/i, 270], [/bodega|patio|estacionamiento/i, 45], [/sala|oficina|recepci/i, 300]];
      D.instalaciones.forEach(i => {
        if (i.lat === '' || i.lat == null) return;
        const pts = D.puntos.filter(p => p.instalacionId === i.id), r = (Number(i.radio) || 150) * .7, kx = 111320 * Math.cos(Number(i.lat) * Math.PI / 180);
        const pos = (a, f = 1) => [Math.round((Number(i.lat) + r * f * Math.cos(a) / 111320) * 1e6) / 1e6, Math.round((Number(i.lng) + r * f * Math.sin(a) / kx) * 1e6) / 1e6];
        const usados = {};
        pts.forEach((p, k) => {
          const v2 = pos((k / pts.length) * 2 * Math.PI + .4);
          if (p.lat !== v2[0] || p.lng !== v2[1]) return;   // coordenadas cambiadas a mano: no tocar
          const m = rumbos.find(([re]) => re.test(p.nombre)); if (!m) return;
          let b = m[1]; const n = usados[b] = (usados[b] || 0) + 1; b += (n - 1) * 25;
          const acceso = /acceso|porter|entrada|port[oó]n/i.test(p.nombre);
          [p.lat, p.lng] = pos(b * Math.PI / 180, acceso ? .75 : 1);
        });
      });
    }

    // v4: GPS en las rondas de ejemplo de los últimos 14 días (unas pocas, marcadas lejos del punto)
    if ((D.telemetria || 0) < 4) {
      D.telemetria = 4; cambio = true;
      const desde = new Date(Date.now() - 14 * 864e5).toISOString();
      const ptos = Object.fromEntries(D.puntos.map(p => [p.id, p]));
      let seed = 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      D.rondas.forEach(r => {
        const p = ptos[r.puntoId]; if (r.t < desde || r.lat != null || !p || p.lat === '' || p.lat == null) return;
        const lejos = rnd() < .015, dist = lejos ? 150 + rnd() * 450 : 2 + rnd() * 10, a = rnd() * 2 * Math.PI;
        const lat = Number(p.lat) + dist * Math.cos(a) / 111320, lng = Number(p.lng) + dist * Math.sin(a) / (111320 * Math.cos(Number(p.lat) * Math.PI / 180));
        r.lat = Math.round(lat * 1e6) / 1e6; r.lng = Math.round(lng * 1e6) / 1e6; r.prec = 5 + Math.round(rnd() * 12);
      });
    }

    // Retención: borra ubicaciones y posiciones más antiguas que el plazo configurado
    const lim = new Date(Date.now() - (Number(cfg.retencionDias) || 90) * 864e5).toISOString();
    ['ubicaciones', 'posiciones'].forEach(c => { const n = D[c].length; D[c] = D[c].filter(r => r.t >= lim); if (D[c].length !== n) cambio = true; });
    return cambio;
  }
})(window.SG);
