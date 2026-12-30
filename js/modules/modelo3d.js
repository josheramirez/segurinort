/* Modelos 3D livianos de las instalaciones.
 *
 * Cómo se mantiene liviano:
 *  - El modelo se guarda como una lista corta de elementos con medidas (JSON de pocos KB),
 *    no como una malla. La geometría se arma al abrirlo.
 *  - Los elementos repetidos (módulos, paneles solares, contenedores, camiones, postes) se dibujan
 *    con "instancias": miles de objetos iguales en una sola llamada a la tarjeta gráfica.
 *  - Colores planos, sin texturas ni sombras. La foto satelital del suelo es opcional.
 *  - La escena solo se vuelve a dibujar cuando algo cambia (no hay animación continua).
 *
 * Coordenadas locales en metros: x hacia el este, y hacia el norte, origen en la instalación.
 * El motor three.js (MIT) se carga solo al abrir un modelo. */
(function (SG) {
  const db = SG.db, esc = SG.esc, d = SG.d;
  const RECIENTE = 30 * 6e4;
  const DEG = Math.PI / 180;

  /* ---------- Carga del motor ---------- */
  let cargando = null;
  const cargarThree = () => {
    if (window.THREE) return Promise.resolve();
    return cargando || (cargando = new Promise((ok, mal) => {
      const s = document.createElement('script'); s.src = 'vendor/three/three.min.js';
      s.onload = ok; s.onerror = () => { cargando = null; mal(new Error('No se pudo cargar el motor 3D')); };
      document.head.appendChild(s);
    }));
  };

  /* ---------- Archivos grandes (modelos .glb del dron) en IndexedDB ---------- */
  SG.idb = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((ok, mal) => { const r = indexedDB.open('segurinort.archivos', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }));
    const tx = (mode, fn) => open().then(x => new Promise((ok, mal) => { const t = x.transaction('f', mode); const q = fn(t.objectStore('f')); t.oncomplete = () => ok(q && q.result); t.onerror = () => mal(t.error); }));
    return { get: k => tx('readonly', s => s.get(k)), put: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)) };
  })();

  /* ---------- Plantillas: generan un modelo inicial según el tipo de instalación ---------- */
  const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rect = (cx, cy, hw, hh) => [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]];
  const rumboA = (x, y, tx, ty) => Math.round((Math.atan2(tx - x, ty - y) / DEG + 360) % 360);
  const r1 = n => Math.round(n * 10) / 10;

  const TIPOS = [
    { id: 'mineria', n: 'Minería / campamento', re: /campamento|faena|miner|mina|rajo|chancado/i },
    { id: 'solar', n: 'Planta fotovoltaica', re: /fotovolt|solar|\bpv\b|parque eólico/i },
    { id: 'agricola', n: 'Agrícola / packing', re: /agr[ií]cola|fundo|parr[oó]n|packing|vi[ñn]a|huerto|campo/i },
    { id: 'obra', n: 'Obra en construcción', re: /\bobra\b|construc/i },
    { id: 'distribucion', n: 'Centro de distribución', re: /distribuci|log[ií]stic|\bcd\b/i },
    { id: 'patio', n: 'Patio de camiones', re: /patio|cami[oó]n|transporte|flota/i },
    { id: 'bodega', n: 'Bodega', re: /bodega|insumo|almac[eé]n|galp[oó]n/i },
    { id: 'condominio', n: 'Condominio / portería', re: /porter[ií]a|condominio|edificio residencial|villa/i },
    { id: 'comercio', n: 'Local comercial', re: /local|tienda|sucursal|comercial|oficina|banco/i },
    { id: 'general', n: 'General', re: /.^/ }
  ];
  const tipoDe = inst => {
    const n = inst.nombre || '', c = SG.nombre('clientes', inst.clienteId) || '';
    return (TIPOS.find(t => t.re.test(n)) || TIPOS.find(t => t.re.test(c)) || TIPOS[TIPOS.length - 1]);
  };

  function generar(inst) {
    const R = Number(inst.radio) || 150, rnd = rng(hash(inst.id)), tipo = tipoDe(inst), E = [];
    const add = o => { E.push(o); return o; };
    const caja = (x, y, w, dd, h, c, n, r = 0) => add({ t: 'caja', x: r1(x), y: r1(y), w, d: dd, h, r, c, n });
    const cerco = (H, k = 'cerco', n = 'Cerco perimetral') => add({ t: 'cerco', k, p: rect(0, 0, H, H).map(p => p.map(r1)), h: k === 'muro' ? 2.6 : k === 'malla' ? 2.2 : 2.4, n });
    const acceso = (H, w = 8) => {
      add({ t: 'porton', x: 0, y: r1(-H), w, r: 0, n: 'Portón de acceso' });
      caja(w / 2 + 4, -H + 4, 4, 3, 2.8, '#f2b33d', 'Garita de acceso');
      add({ t: 'camara', x: r1(w / 2 + 2), y: r1(-H + 2), h: 4, rumbo: 200, a: 80, d: 25, n: 'Cámara acceso' });
    };
    const camaras = (H, h = 6, d = Math.min(80, H * 1.1)) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
      const x = r1(sx * (H - 3)), y = r1(sy * (H - 3));
      add({ t: 'camara', x, y, h, rumbo: rumboA(x, y, 0, 0), a: 70, d: Math.round(d), n: 'Cámara ' + ['SO', 'SE', 'NE', 'NO'][i] });
    });
    const luces = (x0, y0, x1, y1, paso, off = 0, h = 8) => {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.floor(L / paso));
      for (let k = 0; k <= n; k++) { const f = k / n; add({ t: 'luz', x: r1(x0 + (x1 - x0) * f + off), y: r1(y0 + (y1 - y0) * f), h }); }
    };
    const camino = (p, w = 7, n = 'Camino') => add({ t: 'camino', p: p.map(q => q.map(r1)), w, n });
    const zona = (cx, cy, hw, hh, c, n) => add({ t: 'zona', p: rect(cx, cy, hw, hh).map(q => q.map(r1)), c, n });
    const filas = (x, y, w, dd, tipo, n, r = 0) => add({ t: 'filas', x: r1(x), y: r1(y), w: Math.round(w), d: Math.round(dd), r, tipo, n });

    if (tipo.id === 'mineria') {
      const H = Math.round(Math.min(R * 0.7, 230));
      cerco(H); acceso(H, 10); camaras(H, 7);
      camino([[0, -H - 40], [0, H * 0.7]], 9, 'Camino principal'); camino([[-H * 0.75, 0], [H * 0.75, 0]], 7, 'Camino interior');
      let k = 0;
      for (let x = -H * 0.7; x <= -18; x += 17) for (let y = 14; y <= H * 0.72; y += 8) if (k < 48) caja(x, y, 13, 3.2, 3, '#ece6d8', 'Módulo habitacional ' + (++k));
      caja(H * 0.38, H * 0.32, 32, 16, 5, '#c9d6e3', 'Comedor');
      caja(H * 0.38, -H * 0.22, 24, 10, 4, '#d6dee8', 'Oficinas');
      caja(-H * 0.42, -H * 0.38, 32, 20, 7.5, '#b5bec9', 'Taller de mantención');
      zona(H * 0.45, -H * 0.62, 30, 14, '#6b6f75', 'Estacionamiento');
      filas(H * 0.45, -H * 0.62, 56, 24, 'camioneta', 'Camionetas');
      add({ t: 'cil', x: r1(H * 0.65), y: r1(H * 0.62), w: 8, h: 7, c: '#d9dde2', n: 'Estanque de agua' });
      add({ t: 'cil', x: r1(H * 0.65 + 11), y: r1(H * 0.62), w: 8, h: 7, c: '#d9dde2', n: 'Estanque de agua 2' });
      add({ t: 'torre', x: r1(-H + 6), y: r1(H - 6), h: 12, n: 'Torre de vigilancia NO' });
      add({ t: 'torre', x: r1(H - 6), y: r1(-H + 6), h: 12, n: 'Torre de vigilancia SE' });
      luces(0, -H + 10, 0, H * 0.7, 40, 6); luces(-H * 0.7, 0, H * 0.7, 0, 45, 0, 7);
    } else if (tipo.id === 'bodega') {
      const H = Math.round(Math.min(R * 0.65, 95));
      cerco(H); acceso(H); camaras(H);
      caja(0, H * 0.25, 42, 26, 8.5, '#b9c2cc', 'Bodega principal');
      zona(H * 0.35, -H * 0.38, H * 0.45, H * 0.35, '#7a7e84', 'Patio de carga');
      filas(-H * 0.5, -H * 0.4, H * 0.7, H * 0.55, 'contenedor', 'Contenedores');
      camino([[0, -H], [0, H * 0.25 - 14]], 7, 'Acceso vehicular');
      luces(-H + 4, H - 4, H - 4, H - 4, 30, 0, 7);
    } else if (tipo.id === 'comercio') {
      const H = Math.round(Math.max(R * 0.8, 35));
      caja(0, 0, 22, 16, 6, '#e3d3b8', 'Local comercial');
      caja(-25, 0, 18, 16, 10, '#cfd4da', 'Edificio vecino').k = 'vecino';
      caja(24, 1, 20, 18, 4.5, '#d8d2c6', 'Local vecino').k = 'vecino';
      zona(0, -11, H * 1.2, 3, '#bdb8ae', 'Vereda');
      camino([[-H * 1.3, -17], [H * 1.3, -17]], 10, 'Calle');
      add({ t: 'camara', x: -10, y: -8.5, h: 4, rumbo: 160, a: 90, d: 20, n: 'Cámara fachada O' });
      add({ t: 'camara', x: 10, y: -8.5, h: 4, rumbo: 200, a: 90, d: 20, n: 'Cámara fachada E' });
      add({ t: 'camara', x: 10, y: 7, h: 3, rumbo: 0, a: 80, d: 14, n: 'Cámara patio' });
      add({ t: 'porton', x: 0, y: -8.2, w: 5, r: 0, n: 'Cortina de acceso' });
      luces(-H, -12.5, H, -12.5, 25, 0, 7);
    } else if (tipo.id === 'condominio') {
      const H = Math.round(Math.min(R * 0.8, 160));
      cerco(H, 'muro', 'Muro perimetral');
      caja(-7, -H + 5, 6, 4, 3, '#f2b33d', 'Portería');
      add({ t: 'porton', x: 0, y: r1(-H), w: 7, r: 0, k: 'barrera', n: 'Barrera vehicular' });
      add({ t: 'camara', x: -4, y: r1(-H + 2), h: 4, rumbo: 180, a: 80, d: 20, n: 'Cámara acceso' });
      camaras(H, 5);
      camino([[0, -H - 15], [0, H * 0.85]], 7, 'Calle interior');
      const cols = ['#e8d9c4', '#d9e2e8', '#eadfd0', '#dfe6d8', '#efe3cf'];
      for (let y = -H + 24; y <= H - 12; y += 15) [-1, 1].forEach(s => caja(s * 13, y, 9, 11, 5.5, cols[Math.floor(rnd() * cols.length)], 'Casa'));
      luces(0, -H + 10, 0, H * 0.85, 30, 4.5, 6);
    } else if (tipo.id === 'distribucion') {
      const H = Math.round(Math.min(R * 0.7, 175));
      cerco(H); acceso(H, 12); camaras(H, 8, 100);
      const yb = H * 0.28;
      caja(0, yb, 95, 46, 11, '#c6ced8', 'Centro de distribución');
      zona(0, yb - 31, 47, 8, '#5c6066', 'Andenes');
      filas(0, yb - 41, 88, 14, 'camion', 'Camiones en andén');
      zona(-H * 0.55, -H * 0.5, 26, 16, '#6b6f75', 'Estacionamiento');
      filas(-H * 0.55, -H * 0.5, 48, 28, 'camioneta', 'Vehículos');
      caja(H * 0.55, -H * 0.5, 20, 12, 4, '#d6dee8', 'Oficinas');
      camino([[0, -H], [0, yb - 50]], 10, 'Acceso de camiones');
      add({ t: 'torre', x: r1(H - 6), y: r1(H - 6), h: 12, n: 'Torre de vigilancia' });
      luces(-H * 0.8, yb - 52, H * 0.8, yb - 52, 30, 0, 10);
    } else if (tipo.id === 'patio') {
      const H = Math.round(Math.min(R * 0.7, 140));
      cerco(H); acceso(H, 12); camaras(H, 8);
      zona(0, 0, H * 0.9, H * 0.75, '#74787e', 'Patio de estacionamiento');
      filas(-H * 0.3, H * 0.15, H * 1.1, 24, 'camion', 'Camiones fila 1');
      filas(-H * 0.3, -H * 0.35, H * 1.1, 24, 'camion', 'Camiones fila 2');
      caja(H * 0.6, H * 0.55, 30, 18, 8, '#b5bec9', 'Taller');
      caja(H * 0.6, -H * 0.2, 8, 4, 4, '#e5383b', 'Surtidor de combustible');
      luces(-H * 0.85, -H * 0.1, H * 0.85, -H * 0.1, 30, 0, 10);
    } else if (tipo.id === 'obra') {
      const H = Math.round(Math.max(Math.min(R * 0.75, 90), 30));
      cerco(H, 'malla', 'Cierre con malla'); acceso(H, 7);
      caja(0, H * 0.1, 26, 18, 21, '#a7adb4', 'Edificio en construcción');
      add({ t: 'grua', x: r1(H * 0.45), y: r1(H * 0.15), h: 36, n: 'Grúa torre' });
      caja(-H * 0.6, -H * 0.55, 6, 2.5, 2.6, '#f0f0f0', 'Oficina de obra');
      caja(-H * 0.6, -H * 0.4, 6, 2.5, 2.6, '#f0f0f0', 'Bodega de obra');
      zona(H * 0.45, -H * 0.5, H * 0.35, H * 0.25, '#a58b62', 'Acopio de materiales');
      camaras(H, 5, H * 1.2);
    } else if (tipo.id === 'solar') {
      const H = Math.round(Math.min(R * 0.8, 420));
      cerco(H); acceso(H, 10); camaras(H, 8, 150);
      filas(0, H * 0.08, H * 1.75, H * 1.5, 'solar', 'Paneles fotovoltaicos');
      caja(H * 0.75, -H * 0.8, 14, 9, 4.5, '#cfd5dc', 'Subestación');
      camino([[0, -H], [0, H * 0.85]], 6, 'Camino de servicio'); camino([[-H * 0.9, -H * 0.8], [H * 0.9, -H * 0.8]], 6, 'Camino perimetral');
      add({ t: 'torre', x: r1(-H + 8), y: r1(H - 8), h: 14, n: 'Torre de vigilancia' });
    } else if (tipo.id === 'agricola') {
      const H = Math.round(Math.min(R * 0.8, 380));
      cerco(H); acceso(H); camaras(H, 6, 100);
      filas(-H * 0.15, H * 0.15, H * 1.4, H * 1.3, 'parron', 'Parronal');
      caja(H * 0.6, -H * 0.6, 40, 24, 7, '#c9cfd6', 'Packing');
      camino([[0, -H], [H * 0.6, -H * 0.6]], 6, 'Acceso');
    } else {
      const H = Math.round(Math.max(R * 0.7, 30));
      cerco(H); acceso(H); camaras(H);
      caja(0, H * 0.2, Math.min(30, H), Math.min(18, H * 0.6), 5, '#d6dee8', 'Edificio principal');
    }
    return { v: 1, tipo: tipo.id, creado: new Date().toISOString(), el: E };
  }

  /* Modelo de la instalación (lo genera la primera vez y lo guarda sin redibujar la app) */
  const modeloDe = inst => {
    if (!inst.modelo || !inst.modelo.el) { inst.modelo = generar(inst); db.save(true); }
    return inst.modelo;
  };
  const guardar = inst => db.save(true);
  SG.modeloKB = m => Math.round(JSON.stringify(m).length / 102.4) / 10;

  /* ---------- Edificios de OpenStreetMap (mosaicos vectoriales de OpenFreeMap) ---------- */
  let tileUrl = null;
  async function edificiosOSM(inst, R) {
    if (!window.SGVT) throw new Error('Falta el lector de mosaicos');
    if (!tileUrl) tileUrl = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0];
    const lat0 = Number(inst.lat), lng0 = Number(inst.lng), z = 14, n = 2 ** z, k = Math.cos(lat0 * DEG) * 111320;
    const tile = (lat, lng) => [Math.floor((lng + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(lat * DEG) + 1 / Math.cos(lat * DEG)) / Math.PI) / 2 * n)];
    const dLat = R * 1.2 / 111320, dLng = R * 1.2 / k;
    const [x0, y0] = tile(lat0 + dLat, lng0 - dLng), [x1, y1] = tile(lat0 - dLat, lng0 + dLng);
    const out = [], vistos = new Set();
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const r = await fetch(tileUrl.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (!r.ok) continue;
      const vt = new SGVT.VectorTile(new SGVT.Pbf(await r.arrayBuffer())), L = vt.layers.building; if (!L) continue;
      for (let i = 0; i < L.length; i++) {
        const f = L.feature(i), g = f.toGeoJSON(x, y, z).geometry;
        const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
        polys.forEach(pg => {
          const ring = pg[0].slice(0, -1).map(([lng, lat]) => [r1((lng - lng0) * k), r1((lat - lat0) * 111320)]);
          if (ring.length < 3) return;
          const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
          if (Math.hypot(cx, cy) > R * 1.2) return;
          const key = Math.round(cx) + ',' + Math.round(cy); if (vistos.has(key)) return; vistos.add(key);
          out.push({ t: 'poli', k: 'osm', p: ring, h: Math.max(3, Number(f.properties.render_height) || 6), b: Number(f.properties.render_min_height) || 0, c: '#dfe3e8', n: 'Edificio (OpenStreetMap)' });
        });
      }
    }
    return out;
  }

  /* ---------- Foto satelital del suelo (opcional, no se guarda) ---------- */
  function satelite(lat, lng, metros) {
    return new Promise(ok => {
      const px = 1024, mpp0 = 156543.034 * Math.cos(lat * DEG);
      const z = Math.min(19, Math.floor(Math.log2(mpp0 / (metros / px))));
      const mpp = mpp0 / 2 ** z, n = 2 ** z;
      const xf = (lng + 180) / 360 * n * 256, yf = (1 - Math.log(Math.tan(lat * DEG) + 1 / Math.cos(lat * DEG)) / Math.PI) / 2 * n * 256;
      const ox = xf - px / 2, oy = yf - px / 2, cv = document.createElement('canvas'); cv.width = cv.height = px;
      const g = cv.getContext('2d'); let pend = 0, malos = 0;
      for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + px) / 256); tx++) for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + px) / 256); ty++) {
        pend++; const im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = () => { g.drawImage(im, tx * 256 - ox, ty * 256 - oy); if (!--pend) ok({ canvas: cv, metros: px * mpp }); };
        im.onerror = () => { malos++; if (!--pend) ok(malos > 3 ? null : { canvas: cv, metros: px * mpp }); };
        im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      }
    });
  }

  /* ---------- Construcción de la escena ---------- */
  const LIGHT = c => { const x = new THREE.Color(c); return x.lerp(new THREE.Color('#ffffff'), .55); };

  /* H(x, y): altura del terreno en metros respecto del centro de la instalación (0 si el suelo es plano) */
  function construir(m, estilo, R, extra, H = () => 0) {
    const T = THREE, grupo = new T.Group(), lineas = [];  // lineas: aristas para el estilo "aristas"
    let B = null;  // altura base del elemento actual; null = cada pieza toma la altura del terreno donde está
    const plano = H(0, 0) === 0 && H(R, R) === 0 && H(-R, -R) === 0 && H(R, -R) === 0;
    const mats = new Map();
    const mat = (c, o = {}) => {
      const key = c + estilo + JSON.stringify(o);
      if (mats.has(key)) return mats.get(key);
      let mm;
      if (estilo === 'alambre') mm = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(.75), wireframe: true, transparent: !!o.op, opacity: o.op ? Math.max(o.op, .5) : 1 });
      else if (o.basic) mm = new T.MeshBasicMaterial({ color: c, transparent: !!o.op, opacity: o.op || 1, depthWrite: !o.op, side: T.DoubleSide });
      else mm = new T.MeshLambertMaterial({ color: estilo === 'aristas' ? LIGHT(c) : c, transparent: !!o.op, opacity: o.op || 1, depthWrite: !o.op, side: o.op ? T.DoubleSide : T.FrontSide });
      mats.set(key, mm); return mm;
    };
    const geoCaja = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0);
    const geoCil = new T.CylinderGeometry(.5, .5, 1, 18).translate(0, .5, 0);
    const lotes = new Map(); // clave -> {geo, mat, items:[{pos,rot,esc,id,color}]}
    const lote = (key, geo, mm) => { if (!lotes.has(key)) lotes.set(key, { geo, mat: mm, items: [] }); return lotes.get(key).items; };
    const P = (x, y) => [x, -y];  // local (este, norte) -> three (x, z)
    const caja = (key, c, x, y, z0, w, h, dd, rot, id, o) => lote(key + c, geoCaja, mat(c, o)).push({ x, y, z0, w, h, d: dd, rot, id, base: B });
    const aristasCaja = (x, y, z0, w, h, dd, rot) => {
      if (estilo !== 'aristas') return;
      z0 += B != null ? B : H(x, y);
      const cs = Math.cos(rot), sn = Math.sin(rot), pts = [[-w / 2, -dd / 2], [w / 2, -dd / 2], [w / 2, dd / 2], [-w / 2, dd / 2]].map(([u, v]) => [x + u * cs - v * sn, y + u * sn + v * cs]);
      for (let k = 0; k < 4; k++) { const a = pts[k], b = pts[(k + 1) % 4]; [z0, z0 + h].forEach(z => lineas.push(a[0], z, -a[1], b[0], z, -b[1])); lineas.push(a[0], z0, -a[1], a[0], z0 + h, -a[1]); }
    };

    // Divide un tramo largo en piezas cortas para que siga la pendiente del terreno
    const tramos = (ax, ay, bx, by, max) => { const L = Math.hypot(bx - ax, by - ay), n = plano ? 1 : Math.max(1, Math.ceil(L / max)), out = []; for (let k = 0; k < n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n, ax + (bx - ax) * (k + 1) / n, ay + (by - ay) * (k + 1) / n]); return out; };
    m.el.forEach((e, id) => {
      const rot = (e.r || 0) * DEG;
      B = e.p || e.t === 'filas' ? null : H(e.x, e.y);
      if (e.t === 'caja') {
        // En pendiente la construcción parte desde su esquina más baja (como una fundación) y su techo queda a la altura indicada sobre el centro
        const cs = Math.cos(rot), sn = Math.sin(rot), hc = B;
        const hmin = plano ? hc : Math.min(hc, ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => H(e.x + u * e.w / 2 * cs - v * e.d / 2 * sn, e.y + u * e.w / 2 * sn + v * e.d / 2 * cs)));
        B = hmin; const hh = e.h + (hc - hmin);
        caja('caja', e.c || '#d6dee8', e.x, e.y, 0, e.w, hh, e.d, rot, id); aristasCaja(e.x, e.y, 0, e.w, hh, e.d, rot);
      }
      else if (e.t === 'cil') lote('cil' + e.c, geoCil, mat(e.c || '#d9dde2')).push({ x: e.x, y: e.y, z0: 0, w: e.w, h: e.h, d: e.w, rot: 0, id });
      else if (e.t === 'poli') {
        const sh = new T.Shape(e.p.map(([x, y]) => new T.Vector2(x, y)));
        const [cx, cy] = centro(e), hb = Math.min(...e.p.map(([x, y]) => H(x, y)), H(cx, cy));
        const g = new T.ExtrudeGeometry(sh, { depth: Math.max(.5, e.h - (e.b || 0)), bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, (e.b || 0) + hb, 0);
        const me = new T.Mesh(g, mat(e.c || '#dfe3e8')); me.userData.id = id; grupo.add(me);
        if (estilo === 'aristas') { const eg = new T.EdgesGeometry(g, 25), a = eg.attributes.position.array; for (let k = 0; k < a.length; k++) lineas.push(a[k]); eg.dispose(); }
      }
      else if (e.t === 'cerco') {
        const k = e.k || 'cerco', c = k === 'muro' ? '#cbbfa8' : k === 'malla' ? '#2f4a3a' : '#8c96a1', o = k === 'cerco' ? { op: .35 } : k === 'malla' ? { op: .85 } : {};
        const grosor = k === 'muro' ? .25 : .06, pts = e.p.concat(e.cerrado === false ? [] : [e.p[0]]);
        for (let i = 1; i < pts.length; i++) tramos(...pts[i - 1], ...pts[i], 6).forEach(([ax, ay, bx, by]) => {
          const L = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
          caja('cercoP', c, (ax + bx) / 2, (ay + by) / 2, -.3, L + .05, e.h + .3, grosor, a, id, o);
          if (k !== 'muro') for (let s = 0; s < L; s += 4) caja('poste', '#6d757e', ax + (bx - ax) * s / L, ay + (by - ay) * s / L, -.3, .1, e.h + .5, .1, a, id);
          if (k === 'muro') aristasCaja((ax + bx) / 2, (ay + by) / 2, 0, L, e.h, grosor, a);
        });
      }
      else if (e.t === 'camino') {
        // Cinta continua que sigue el terreno (muestreada cada ~4 m)
        const v = [], hw = e.w / 2, up = .1;
        for (let i = 1; i < e.p.length; i++) {
          const [ax, ay] = e.p[i - 1], [bx, by] = e.p[i], L = Math.hypot(bx - ax, by - ay); if (!L) continue;
          const nx = -(by - ay) / L * hw, ny = (bx - ax) / L * hw, n = plano ? 1 : Math.max(1, Math.ceil(L / 4));
          const P2 = (x, y) => [x, H(x, y) + up, -y];
          for (let k = 0; k < n; k++) {
            const x0 = ax + (bx - ax) * k / n, y0 = ay + (by - ay) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, y1 = ay + (by - ay) * (k + 1) / n;
            const a1 = P2(x0 + nx, y0 + ny), a2 = P2(x0 - nx, y0 - ny), b1 = P2(x1 + nx, y1 + ny), b2 = P2(x1 - nx, y1 - ny);
            v.push(...a1, ...a2, ...b2, ...a1, ...b2, ...b1);
          }
        }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
        const mc = mat('#4b4f55'); mc.side = T.DoubleSide; const me = new T.Mesh(g, mc); me.userData.id = id; grupo.add(me);
      }
      else if (e.t === 'zona') {
        let g;
        if (plano) g = new T.ShapeGeometry(new T.Shape(e.p.map(([x, y]) => new T.Vector2(x, y)))).rotateX(-Math.PI / 2).translate(0, .04, 0);
        else g = drapear(e.p, H);
        const me = new T.Mesh(g, mat(e.c || '#888c92')); me.userData.id = id; grupo.add(me);
      }
      else if (e.t === 'filas') {
        const cs = Math.cos(rot), sn = Math.sin(rot);
        const at = (u, v) => [e.x + u * cs - v * sn, e.y + u * sn + v * cs];
        const cols = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d8a96', '#e8e8e8'];
        let n = 0; const MAX = 9000;
        if (e.tipo === 'solar') {
          for (let v = -e.d / 2 + 2; v <= e.d / 2 - 2 && n < MAX; v += 6) for (let u = -e.w / 2 + 1; u <= e.w / 2 - 1 && n < MAX; u += 2.1, n++) {
            const [x, y] = at(u, v); lote('panel', geoCaja, mat('#1f3a68')).push({ x, y, z0: .9, w: 2, h: .06, d: 2.2, rot, tilt: 25 * DEG, id });
          }
        } else if (e.tipo === 'parron') {
          for (let v = -e.d / 2 + 1.5; v <= e.d / 2 - 1.5 && n < MAX; v += 3.5, n++) { const [x, y] = at(0, v); caja('parron', '#5f8f3e', x, y, 1.8, e.w, .5, 1.8, rot, id); }
        } else if (e.tipo === 'camion') {
          for (let v = -e.d / 2 + 9; v <= e.d / 2 - 2 || v === -e.d / 2 + 9; v += 22) { for (let u = -e.w / 2 + 2; u <= e.w / 2 - 2 && n < MAX; u += 5, n++) {
            const [x, y] = at(u, v), [cx, cy] = at(u, v - 7.6);
            caja('remolque', '#e9edf2', x, y, 1.2, 2.5, 2.8, 12, rot, id);
            caja('cabina' + (n % 3), ['#c0392b', '#2471a3', '#ecf0f1'][n % 3], cx, cy, .6, 2.5, 2.8, 2.6, rot, id);
          } if (e.d < 30) break; }
        } else if (e.tipo === 'camioneta') {
          for (let v = -e.d / 2 + 3; v <= e.d / 2 - 3 && n < MAX; v += 7) for (let u = -e.w / 2 + 1.5; u <= e.w / 2 - 1.5 && n < MAX; u += 3, n++) {
            const [x, y] = at(u, v); caja('camioneta' + (n % 3), ['#f4f6f7', '#7f8c8d', '#2c3e50'][n % 3], x, y, .3, 1.9, 1.5, 5.2, rot, id);
          }
        } else if (e.tipo === 'contenedor') {
          for (let v = -e.d / 2 + 1.5; v <= e.d / 2 - 1.5 && n < MAX; v += 3.6) for (let u = -e.w / 2 + 3.2; u <= e.w / 2 - 3.2 && n < MAX; u += 7, n++) {
            const [x, y] = at(u, v); const c = cols[n % cols.length]; caja('cont' + c, c, x, y, 0, 6.1, 2.6, 2.44, rot, id);
          }
        }
      }
      else if (e.t === 'camara') {
        caja('poste', '#6d757e', e.x, e.y, 0, .15, e.h, .15, 0, id);
        caja('camHead', '#1d2733', e.x, e.y, e.h, .5, .35, .35, (90 - e.rumbo) * DEG, id);
        const th = (90 - e.rumbo) * DEG, ap = (e.a || 70) * DEG;
        const g = new T.CircleGeometry(e.d || 30, 24, th - ap / 2, ap).rotateX(-Math.PI / 2).translate(e.x, .08, -e.y);
        if (!plano) { const pa = g.attributes.position; for (let k = 0; k < pa.count; k++) pa.setY(k, H(pa.getX(k), -pa.getZ(k)) + .25); pa.needsUpdate = true; }
        const me = new T.Mesh(g, mat('#2f6bff', { op: .16, basic: true })); me.userData.id = id; me.userData.cono = true; grupo.add(me);
      }
      else if (e.t === 'torre') {
        caja('torreBase', '#7f8993', e.x, e.y, 0, 1.2, e.h, 1.2, 0, id);
        caja('torreCab', '#f2b33d', e.x, e.y, e.h, 3.2, 2.4, 3.2, 0, id);
        caja('techo', '#5d6670', e.x, e.y, e.h + 2.4, 3.8, .25, 3.8, 0, id);
      }
      else if (e.t === 'luz') {
        caja('poste', '#6d757e', e.x, e.y, 0, .16, e.h, .16, 0, id);
        caja('lamp', '#ffd86b', e.x, e.y, e.h - .1, .9, .2, .4, 0, id, { basic: true });
      }
      else if (e.t === 'porton') {
        if (e.k === 'barrera') { caja('barrera', '#e5383b', e.x, e.y, .95, e.w, .12, .12, rot, id); caja('poste', '#6d757e', e.x - e.w / 2, e.y, 0, .3, 1.1, .3, rot, id); }
        else { caja('porton', '#f2b33d', e.x, e.y, 0, e.w, 2.3, .15, rot, id); aristasCaja(e.x, e.y, 0, e.w, 2.3, .15, rot); }
      }
      else if (e.t === 'grua') {
        caja('grua', '#f2b33d', e.x, e.y, 0, 1.6, e.h, 1.6, 0, id);
        caja('grua', '#f2b33d', e.x - 12, e.y, e.h, 42, 1.3, 1.3, 0, id);
        caja('contrapeso', '#5d6670', e.x + 8, e.y, e.h - 1.4, 3, 1.4, 2, 0, id);
        caja('grua', '#f2b33d', e.x, e.y, e.h + 1.3, 1, 5, 1, 0, id);
      }
    });

    B = null;
    // Puntos de ronda y guardias en vivo (vienen de "extra")
    extra.puntos.forEach(p => { lote('qr' + p.c, geoCil, mat(p.c)).push({ x: p.x, y: p.y, z0: 0, w: .7, h: 1.4, d: .7, rot: 0, id: -1 }); });
    extra.guardias.forEach(g => { lote('guard' + g.c, geoCil, mat(g.c)).push({ x: g.x, y: g.y, z0: 0, w: 1, h: 1.9, d: 1, rot: 0, id: -1 }); });

    // Capa de rondas: dónde se escaneó cada marcación, el orden del recorrido y las marcaciones lejanas
    if (extra.rondas && extra.rondas.scans.length) {
      const geoEsf = new T.SphereGeometry(.5, 12, 8).translate(0, .5, 0);
      const sobre = (pts, alto) => {   // línea que sigue el terreno, muestreada cada ~4 m
        const out = [];
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
          for (let k = i === 1 ? 0 : 1; k <= n; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n; out.push(new T.Vector3(x, H(x, y) + alto, -y)); }
        }
        return out;
      };
      const linea = (pts, color, alto, guion) => {
        if (pts.length < 2) return;
        const ln = new T.Line(new T.BufferGeometry().setFromPoints(sobre(pts, alto)), new T.LineDashedMaterial({ color, dashSize: guion, gapSize: guion * .7, depthTest: false, transparent: true, opacity: .95 }));
        ln.computeLineDistances(); ln.renderOrder = 5; ln.userData.noExport = true; grupo.add(ln);
      };
      const sc = extra.rondas.scans, geoCono = new T.ConeGeometry(.5, 1, 12).rotateZ(-Math.PI / 2).translate(0, .5, 0);
      const flecha = Math.max(2.2, Math.min(9, R / 25));
      [...new Set(sc.map(r => r.v))].forEach(nv => {
        const vs = sc.filter(r => r.v === nv), col = SG.colorVuelta(nv);
        linea(vs.map(r => [r.x, r.y]), col, 1.6, Math.max(1.5, R / 60));
        for (let i = 1; i < vs.length; i++) {   // flecha en la mitad de cada tramo, apuntando hacia la marcación siguiente
          const a = vs[i - 1], b = vs[i], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < flecha * 2.5) continue;
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          lote('rxFlecha' + col, geoCono, mat(col, { basic: true })).push({ x: mx, y: my, z0: 1.6 - flecha * .3, w: flecha, h: flecha * .6, d: flecha * .6, rot: Math.atan2(b.y - a.y, b.x - a.x), id: -1, base: H(mx, my) });
        }
      });
      sc.forEach(r => {
        lote(r.lejos ? 'rxLejos' : 'rxScan' + r.c, geoEsf, mat(r.lejos ? '#e5383b' : r.c, { basic: true })).push({ x: r.x, y: r.y, z0: .9, w: r.lejos ? 2.2 : 1.1, h: r.lejos ? 2.2 : 1.1, d: r.lejos ? 2.2 : 1.1, rot: 0, id: -1 });
        if (r.lejos && r.px != null) linea([[r.x, r.y], [r.px, r.py]], '#e5383b', 1, 2);
      });
    }

    // Materializar los lotes como InstancedMesh (una llamada de dibujo por lote)
    const M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), Eu = new T.Euler();
    lotes.forEach(({ geo, mat: mm, items }, key) => {
      const im = new T.InstancedMesh(geo, mm, items.length);
      if (key.startsWith('rx')) im.userData.noExport = true;   // datos del día: no van en el .glb
      items.forEach((it, i) => {
        Eu.set(it.tilt || 0, it.rot, 0, 'YXZ'); Q.setFromEuler(Eu);
        const [px, pz] = P(it.x, it.y); V.set(px, it.z0 + (it.base != null ? it.base : H(it.x, it.y)), pz); S.set(it.w, it.h, it.d);
        M.compose(V, Q, S); im.setMatrixAt(i, M);
      });
      im.userData.ids = items.map(it => it.id);
      im.computeBoundingSphere();
      grupo.add(im);
    });
    if (lineas.length) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(lineas, 3));
      grupo.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#33465e' })));
    }
    // Geocerca
    const ring = []; for (let k = 0; k <= 96; k++) { const a = k / 96 * 2 * Math.PI; ring.push(new T.Vector3(Math.cos(a) * R, H(Math.cos(a) * R, Math.sin(a) * R) + .35, -Math.sin(a) * R)); }
    const gl = new T.BufferGeometry().setFromPoints(ring), ln = new T.Line(gl, new T.LineDashedMaterial({ color: '#12a150', dashSize: Math.max(2, R / 40), gapSize: Math.max(1.5, R / 60) }));
    ln.computeLineDistances(); ln.userData.noExport = true; grupo.add(ln);
    return grupo;
  }

  /* Zona sobre terreno con pendiente: grilla de celdas dentro del polígono, cada vértice a la altura del terreno */
  function drapear(poly, H) {
    const T = THREE, xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const paso = Math.max(2, Math.min(8, Math.max(x1 - x0, y1 - y0) / 24));
    const dentro = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const v = [], up = .12, V = (x, y) => v.push(x, H(x, y) + up, -y);
    for (let x = x0; x < x1 - 1e-6; x += paso) for (let y = y0; y < y1 - 1e-6; y += paso) {
      const xa = Math.min(x + paso, x1), ya = Math.min(y + paso, y1);
      if (!dentro((x + xa) / 2, (y + ya) / 2)) continue;
      V(x, y); V(xa, y); V(xa, ya); V(x, y); V(xa, ya); V(x, ya);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return g;
  }

  /* Relieve real (AWS Terrain Tiles, gratuito): devuelve la altitud en m s.n.m. para un punto local (x este, y norte) */
  function relieve(lat, lng, metros) {
    return new Promise(ok => {
      const cosL = Math.cos(lat * DEG), z = Math.max(10, Math.min(15, Math.floor(Math.log2(40075016 * cosL / (metros * .6)))));
      const n = 2 ** z, mpp = 40075016 * cosL / n / 256;
      const xf = (lng + 180) / 360 * n * 256, yf = (1 - Math.log(Math.tan(lat * DEG) + 1 / Math.cos(lat * DEG)) / Math.PI) / 2 * n * 256;
      const half = metros / 2 / mpp + 2, tx0 = Math.floor((xf - half) / 256), tx1 = Math.floor((xf + half) / 256), ty0 = Math.floor((yf - half) / 256), ty1 = Math.floor((yf + half) / 256);
      const W = (tx1 - tx0 + 1) * 256, Hh = (ty1 - ty0 + 1) * 256, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
      const g = cv.getContext('2d', { willReadFrequently: true }); let pend = 0, malos = 0;
      const listo = () => {
        if (malos) { ok(null); return; }
        let data; try { data = g.getImageData(0, 0, W, Hh).data; } catch (e) { ok(null); return; }
        const el = (px, py) => { px = Math.max(0, Math.min(W - 1, px)); py = Math.max(0, Math.min(Hh - 1, py)); const i = (py * W + px) * 4; return data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768; };
        const ox = xf - tx0 * 256, oy = yf - ty0 * 256;
        ok((x, y) => {   // interpolación bilineal
          const px = ox + x / mpp, py = oy - y / mpp, ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
          return (el(ix, iy) * (1 - fx) + el(ix + 1, iy) * fx) * (1 - fy) + (el(ix, iy + 1) * (1 - fx) + el(ix + 1, iy + 1) * fx) * fy;
        });
      };
      for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
        pend++; const im = new Image(); im.crossOrigin = 'anonymous';
        im.onload = () => { g.drawImage(im, (tx - tx0) * 256, (ty - ty0) * 256); if (!--pend) listo(); };
        im.onerror = () => { malos++; if (!--pend) listo(); };
        im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
      }
    });
  }

  const liberar = obj => obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(mm => { if (mm.map) mm.map.dispose(); mm.dispose(); }); });

  /* ---------- Campos editables por tipo de elemento ---------- */
  const NOMBRES = { caja: 'Construcción', cil: 'Estanque', poli: 'Edificio', cerco: 'Cerco', camino: 'Camino', zona: 'Zona', filas: 'Grupo', camara: 'Cámara', torre: 'Torre', luz: 'Luminaria', porton: 'Portón', grua: 'Grúa' };
  const PROPS = {
    caja: [['n', 'Nombre', 'text'], ['w', 'Ancho (m)'], ['d', 'Largo (m)'], ['h', 'Alto (m)'], ['r', 'Giro (°)'], ['c', 'Color', 'color']],
    cil: [['n', 'Nombre', 'text'], ['w', 'Diámetro (m)'], ['h', 'Alto (m)'], ['c', 'Color', 'color']],
    poli: [['n', 'Nombre', 'text'], ['h', 'Alto (m)'], ['c', 'Color', 'color']],
    cerco: [['n', 'Nombre', 'text'], ['h', 'Alto (m)'], ['k', 'Tipo', 'sel', ['cerco', 'muro', 'malla']]],
    camino: [['n', 'Nombre', 'text'], ['w', 'Ancho (m)']],
    zona: [['n', 'Nombre', 'text'], ['c', 'Color', 'color']],
    filas: [['n', 'Nombre', 'text'], ['tipo', 'Contenido', 'sel', ['solar', 'parron', 'camion', 'camioneta', 'contenedor']], ['w', 'Ancho (m)'], ['d', 'Largo (m)'], ['r', 'Giro (°)']],
    camara: [['n', 'Nombre', 'text'], ['h', 'Altura (m)'], ['rumbo', 'Dirección (° desde el norte)'], ['a', 'Apertura (°)'], ['d', 'Alcance (m)']],
    torre: [['n', 'Nombre', 'text'], ['h', 'Alto (m)']],
    luz: [['h', 'Alto (m)']],
    porton: [['n', 'Nombre', 'text'], ['w', 'Ancho (m)'], ['r', 'Giro (°)']],
    grua: [['n', 'Nombre', 'text'], ['h', 'Alto (m)']]
  };
  const NUEVOS = {
    edificio: () => ({ t: 'caja', w: 20, d: 12, h: 5, r: 0, c: '#d6dee8', n: 'Edificio' }),
    caseta: () => ({ t: 'caja', w: 4, d: 3, h: 2.8, r: 0, c: '#f2b33d', n: 'Caseta de guardia' }),
    galpon: () => ({ t: 'caja', w: 40, d: 25, h: 8, r: 0, c: '#b9c2cc', n: 'Galpón' }),
    contenedor: () => ({ t: 'caja', w: 6.1, d: 2.44, h: 2.6, r: 0, c: '#2471a3', n: 'Contenedor' }),
    estanque: () => ({ t: 'cil', w: 8, h: 7, c: '#d9dde2', n: 'Estanque' }),
    camara: () => ({ t: 'camara', h: 6, rumbo: 0, a: 70, d: 40, n: 'Cámara' }),
    torre: () => ({ t: 'torre', h: 12, n: 'Torre de vigilancia' }),
    luz: () => ({ t: 'luz', h: 8 }),
    porton: () => ({ t: 'porton', w: 8, r: 0, n: 'Portón' })
  };
  const centro = e => e.p ? [e.p.reduce((s, q) => s + q[0], 0) / e.p.length, e.p.reduce((s, q) => s + q[1], 0) / e.p.length] : [e.x, e.y];

  /* ---------- Lista de modelos ---------- */
  SG.route({
    path: 'modelos', title: 'Modelos 3D', icon: 'building', group: 'Clientes', roles: ['admin', 'supervisor'],
    render(el) {
      const insts = db.where('instalaciones', i => i.activa !== false).sort((a, b) => a.nombre.localeCompare(b.nombre));
      const con = insts.filter(i => i.lat !== '' && i.lat != null);
      con.forEach(modeloDe);
      el.innerHTML = SG.head('Modelos 3D de instalaciones', 'Modelo liviano de cada instalación: construcciones, cercos, accesos, cámaras con su cobertura, luminarias y puntos de ronda. Se genera desde una plantilla según el tipo de instalación y se puede ajustar.') +
        `<div class="grid g3">${insts.map(i => {
          const ok = i.lat !== '' && i.lat != null, m = ok ? i.modelo : null;
          const cnt = m ? m.el.reduce((a, e) => (a[e.t] = (a[e.t] || 0) + 1, a), {}) : {};
          const tipo = m ? (TIPOS.find(t => t.id === m.tipo) || {}).n : '';
          return `<div class="card card-pad">
            <div class="row" style="justify-content:space-between"><b>${esc(i.nombre)}</b>${m ? SG.chip(tipo, 'info') : ''}</div>
            <div class="muted small" style="margin:4px 0 10px">${esc(SG.nombre('clientes', i.clienteId))}</div>
            ${m ? `<div class="small muted">${(cnt.caja || 0) + (cnt.poli || 0) + (cnt.cil || 0)} construcciones · ${cnt.camara || 0} cámaras · ${cnt.luz || 0} luminarias · ${db.where('puntos', p => p.instalacionId === i.id).length} puntos QR</div>
              <div class="small muted">Datos del modelo: <b>${SG.modeloKB(m)} KB</b>${m.glb ? ' · con modelo de dron' : ''}</div>
              <a class="btn primary" style="margin-top:12px" href="#/modelo/${i.id}">${SG.icon('building')}Abrir modelo 3D</a>`
              : `<p class="small muted">Agrega latitud y longitud en <a href="#/clientes">Clientes → Instalaciones</a> para generar su modelo.</p>`}
          </div>`;
        }).join('')}</div>
        <p class="muted small mt">Los modelos son esquemáticos (medidas aproximadas). Para un modelo fiel, vuela la instalación con el dron, procésalo en WebODM (gratuito) y carga el archivo .glb dentro del modelo.</p>`;
    }
  });

  /* ---------- Visor y editor ---------- */
  let actual = null;
  SG.route({
    path: 'modelo', title: 'Modelo 3D', roles: ['admin', 'supervisor'],
    render(el, [id]) {
      if (actual) { actual.destruir(); actual = null; }
      const inst = db.get('instalaciones', id);
      if (!inst || inst.lat === '' || inst.lat == null) { el.innerHTML = '<div class="empty">Esta instalación no tiene coordenadas. <a href="#/clientes">Agrégalas aquí</a>.</div>'; return; }
      const m = modeloDe(inst), R = Number(inst.radio) || 150;
      const st = SG.keep('modelo3d', { estilo: 'solido', sat: false, etiquetas: true, relieve: true, rondas: true });
      if (st.relieve === undefined) st.relieve = true;
      if (st.rondas === undefined) st.rondas = true;
      el.innerHTML = `<div class="page-head"><div><a href="#/modelos" class="small">← Modelos 3D</a><h1>${esc(inst.nombre)}</h1><p>${esc(SG.nombre('clientes', inst.clienteId))} · plantilla ${esc((TIPOS.find(t => t.id === m.tipo) || {}).n || '')} · geocerca ${R} m</p></div></div>
        <div class="toolbar">
          <div class="seg" data-estilo>${[['solido', 'Sólido'], ['aristas', 'Sólido + aristas'], ['alambre', 'Wireframe']].map(([k, n]) => `<button class="${st.estilo === k ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>
          <label class="row small" title="Terreno con su relieve real (cerros, quebradas). Necesita internet."><input type="checkbox" data-rel ${st.relieve ? 'checked' : ''}> Relieve</label>
          <label class="row small"><input type="checkbox" data-sat ${st.sat ? 'checked' : ''}> Foto satelital</label>
          <label class="row small" title="Estado de los puntos QR, dónde se escaneó cada ronda y el orden del recorrido"><input type="checkbox" data-ron ${st.rondas ? 'checked' : ''}> Rondas</label>
          <label class="row small"><input type="checkbox" data-etq ${st.etiquetas ? 'checked' : ''}> Etiquetas</label>
          <span style="flex:1"></span>
          <button class="btn" data-vista="3d">Vista 3D</button><button class="btn" data-vista="top">Vista superior</button>
          <button class="btn icon" data-full title="Pantalla completa">${SG.icon('eye')}</button>
        </div>
        <div class="split">
          <div class="map-wrap m3d" data-wrap><div data-c3d style="height:620px"></div><div class="m3d-lbl" data-lbls></div><div class="m3d-msg" data-msg>Cargando modelo 3D…</div><div class="m3d-hint" data-hint hidden></div></div>
          <div class="stack" data-side></div>
        </div>
        <p class="muted small mt">Arrastra para girar · clic derecho para desplazar · rueda para acercar · clic en un elemento para editarlo.</p>`;

      const side = SG.$('[data-side]', el), msg = SG.$('[data-msg]', el), hint = SG.$('[data-hint]', el);
      cargarThree().then(() => {
        if (!el.isConnected) return;
        const T = THREE, cont = SG.$('[data-c3d]', el), wrap = SG.$('[data-wrap]', el), lbls = SG.$('[data-lbls]', el);
        let renderer;
        try { renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); }
        catch (e) { msg.textContent = 'Este equipo no permite gráficos 3D (WebGL).'; return; }
        msg.remove();
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
        cont.appendChild(renderer.domElement);
        const scene = new T.Scene(); scene.background = new T.Color('#dfe8f2');
        const G = Math.max(R * 2.6, 220);
        scene.fog = new T.Fog('#dfe8f2', G * 1.6, G * 4);
        scene.add(new T.HemisphereLight('#ffffff', '#8a7f6a', 1.25));
        const sol = new T.DirectionalLight('#ffffff', 1.5); sol.position.set(.6, 1, .35); scene.add(sol);
        const cam = new T.PerspectiveCamera(45, 1, .5, G * 8);
        const ctl = new T.OrbitControls(cam, renderer.domElement);
        ctl.maxPolarAngle = Math.PI / 2 - .03; ctl.minDistance = 5; ctl.maxDistance = G * 2.5; ctl.screenSpacePanning = false;

        // Suelo
        const sueloMat = new T.MeshLambertMaterial({ color: '#e7dfcd' });
        const suelo = new T.Mesh(new T.PlaneGeometry(G, G).rotateX(-Math.PI / 2), sueloMat); suelo.userData.noExport = true; scene.add(suelo);
        const grilla = new T.GridHelper(G, Math.round(G / 10), '#cfc6b2', '#d9d1bf'); grilla.position.y = .01; grilla.userData.noExport = true; scene.add(grilla);
        let satTex = null;
        const aplicarSat = () => {
          if (st.sat && !satTex) {
            hint.hidden = false; hint.textContent = 'Cargando foto satelital…';
            satelite(Number(inst.lat), Number(inst.lng), G).then(r => {
              hint.hidden = true; if (!r || !el.isConnected) { if (r === null) SG.toast('No se pudo cargar la foto satelital'); return; }
              satTex = new T.CanvasTexture(r.canvas); satTex.colorSpace = T.SRGBColorSpace;
              // la foto cubre algo más que el suelo: se recorta al centro
              const rep = Math.min(1, G / r.metros); satTex.repeat.set(rep, rep); satTex.offset.set((1 - rep) / 2, (1 - rep) / 2);
              aplicarSat();
            });
            return;
          }
          sueloMat.map = st.sat ? satTex : null; sueloMat.color.set(st.sat ? '#ffffff' : '#e7dfcd'); sueloMat.needsUpdate = true;
          grilla.visible = !st.sat && !relieveActivo(); draw();
        };

        // Relieve: se descarga una vez y se usa para el suelo y para apoyar cada elemento
        let alt = null, h0 = 0, desnivel = 0, cargandoRel = false;
        const relieveActivo = () => st.relieve && !!alt;
        const Hrel = (x, y) => relieveActivo() ? alt(x, y) - h0 : 0;
        const formaSuelo = () => {
          const seg = relieveActivo() ? 80 : 1, g = new T.PlaneGeometry(G, G, seg, seg).rotateX(-Math.PI / 2);
          if (relieveActivo()) { const pa = g.attributes.position; for (let k = 0; k < pa.count; k++) pa.setY(k, Hrel(pa.getX(k), -pa.getZ(k))); g.computeVertexNormals(); }
          suelo.geometry.dispose(); suelo.geometry = g;
          grilla.visible = !st.sat && !relieveActivo();
        };
        const aplicarRelieve = () => {
          if (st.relieve && !alt && !cargandoRel) {
            cargandoRel = true; hint.hidden = false; hint.textContent = 'Cargando relieve…';
            relieve(lat0, lng0, G).then(f => {
              cargandoRel = false; hint.hidden = true; if (!el.isConnected) return;
              if (!f) { SG.toast('No se pudo cargar el relieve; se muestra el suelo plano'); return; }
              alt = f; h0 = f(0, 0);
              let mn = Infinity, mx = -Infinity; for (let x = -G / 2; x <= G / 2; x += G / 16) for (let y = -G / 2; y <= G / 2; y += G / 16) { const v = f(x, y); mn = Math.min(mn, v); mx = Math.max(mx, v); }
              desnivel = Math.round(mx - mn);
              formaSuelo(); rebuild();
            });
            return;
          }
          formaSuelo(); rebuild();
        };

        // Datos en vivo: puntos de ronda y guardias en turno en esta instalación
        const lat0 = Number(inst.lat), lng0 = Number(inst.lng), kx = Math.cos(lat0 * DEG) * 111320;
        const loc = (lat, lng) => ({ x: (lng - lng0) * kx, y: (lat - lat0) * 111320 });
        const extra = () => {
          // Estado de las rondas del turno en curso (o del último turno) para colorear los puntos QR
          const ahoraT = new Date(), desdeT = d.addDays(d.today(), -14);
          turnosInst = db.where('turnos', t => t.instalacionId === inst.id && t.fecha >= desdeT && d.span(t)[0] <= ahoraT).sort((a, b) => (b.fecha + b.inicio).localeCompare(a.fecha + a.inicio));
          const elegido = SG.keep('modelo3d-rondas', {});
          const tt = turnosInst.find(t => t.id === elegido[inst.id]) || turnosInst[0];
          const E = tt && SG.estadoRondas(tt), porPunto = E ? Object.fromEntries(E.pts.map(x => [x.p.id, x])) : {};
          const COLQ = { ok: '#12a150', parcial: '#e0a100', omitido: '#e5383b', pendiente: '#9aa1ad' };
          const puntos = db.where('puntos', p => p.instalacionId === inst.id && p.lat !== '' && p.lat != null).map(p => { const x = porPunto[p.id]; return Object.assign(loc(Number(p.lat), Number(p.lng)), { n: p.nombre + (x ? ` · ${x.n}/${x.esp}` : ''), c: x ? COLQ[x.estado] : '#12a150', est: x ? x.estado : 'ok' }); });
          rondasInfo = E ? { turno: tt, pct: E.pct, activo: E.activo, lejos: E.lejos.length, E } : null;
          let rondas = null;
          if (E && st.rondas) {
            const scans = E.scans.map((r, k) => {
              const p = db.get('puntos', r.puntoId), pl = p && p.lat !== '' && p.lat != null ? loc(Number(p.lat), Number(p.lng)) : null;
              const gps = r.lat != null && r.lat !== '' ? loc(Number(r.lat), Number(r.lng)) : pl;
              if (!gps) return null;
              const v = E.vueltaDe[r.id];
              return { x: gps.x, y: gps.y, px: pl && pl.x, py: pl && pl.y, k: k + 1, t: d.hm(r.t), n: p ? p.nombre : '', lejos: SG.rondaLejos(r, p), dm: SG.distRonda(r, p), gps: r.lat != null && r.lat !== '', v, c: SG.colorVuelta(v) };
            }).filter(Boolean);
            const vsel = (SG.keep('modelo3d-vuelta', {})[tt.id]) || 0;
            rondas = { scans: vsel ? scans.filter(x => x.v === vsel) : scans, vsel };
          }
          if (!st.rondas) puntos.forEach(p => { p.c = '#12a150'; p.est = 'ok'; p.n = p.n.split(' · ')[0]; });
          const now = Date.now();
          const guardias = SG.turnosAhora().filter(t => t.instalacionId === inst.id).map(t => {
            const p = SG.ultimaPos('ubicaciones', 'empleadoId', t.empleadoId); if (!p || now - new Date(p.t) > RECIENTE) return null;
            const e = db.get('empleados', t.empleadoId);
            return Object.assign(loc(p.lat, p.lng), { n: (e ? e.nombre.split(' ').slice(0, 2).join(' ') : 'Guardia') + ' · ' + d.hm(p.t), c: p.dentro === false ? '#e5383b' : '#2f6bff' });
          }).filter(Boolean);
          return { puntos, guardias, rondas };
        };

        let enfocar = () => { }, rondasInfo = null, turnosInst = [], grupo = null, glbObj = null, sel = -1, selObj = null, modo = null, ex = extra();
        const rebuild = () => {
          if (grupo) { scene.remove(grupo); liberar(grupo); }
          ex = extra();
          grupo = construir(m, st.estilo, R, ex, Hrel);
          grupo.visible = !(m.glb && m.glb.ocultar);
          scene.add(grupo); marcarSel(); draw(); panel();
        };
        // Modelo real (.glb) guardado en el navegador
        const cargarGLB = () => {
          if (glbObj) { scene.remove(glbObj); liberar(glbObj); glbObj = null; }
          if (!m.glb) return Promise.resolve();
          return SG.idb.get('glb:' + inst.id).then(buf => new Promise(ok => {
            if (!buf) { ok(); return; }
            new T.GLTFLoader().parse(buf, '', g => {
              const o = g.scene, b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3());
              const inner = new T.Group(); o.position.set(-c.x, -b.min.y, -c.z); inner.add(o);
              glbObj = inner; ajustarGLB(); scene.add(glbObj); draw(); ok();
            }, err => { SG.toast('No se pudo leer el modelo .glb'); ok(); });
          }));
        };
        const ajustarGLB = () => { if (!glbObj) return; const g = m.glb; glbObj.scale.setScalar(g.escala || 1); glbObj.rotation.y = (g.rot || 0) * DEG; glbObj.position.set(g.dx || 0, g.dz || 0, -(g.dy || 0)); };

        // Selección
        const marcarSel = () => {
          if (selObj) { scene.remove(selObj); liberar(selObj); selObj = null; }
          const e = m.el[sel]; if (!e) return;
          let pts;
          if (e.p) pts = e.p.concat(e.t === 'camino' ? [] : [e.p[0]]).map(([x, y]) => new T.Vector3(x, (e.h || 0) + .4 + Hrel(x, y), -y));
          else {
            const w = (e.w || 3) + 1, dd = (e.d && e.t !== 'camara' ? e.d : e.w || 3) + 1, rot = (e.r || 0) * DEG, cs = Math.cos(rot), sn = Math.sin(rot);
            pts = [[-w / 2, -dd / 2], [w / 2, -dd / 2], [w / 2, dd / 2], [-w / 2, dd / 2], [-w / 2, -dd / 2]].map(([u, v]) => new T.Vector3(e.x + u * cs - v * sn, .3 + Hrel(e.x, e.y), -(e.y + u * sn + v * cs)));
            const top = pts.map(p => p.clone().setY((e.h || 3) + (e.t === 'torre' ? 3 : .5) + Hrel(e.x, e.y)));
            pts = pts.concat(top);
          }
          selObj = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#ff3b30', depthTest: false }));
          selObj.renderOrder = 10; scene.add(selObj);
        };

        // Dibujo bajo demanda + etiquetas HTML
        const V3 = new T.Vector3();
        let pend = false;
        function draw() { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; render(); }); }
        function render() {
          const w = cont.clientWidth, h = cont.clientHeight;
          if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
          renderer.render(scene, cam);
          const inf = renderer.info.render, set = (k, v) => { const o = side.querySelector(`[data-st="${k}"]`); if (o) o.textContent = v.toLocaleString('es-CL'); };
          set('tri', inf.triangles); set('lin', inf.lines || 0); set('calls', inf.calls);
          if (!st.etiquetas) { lbls.innerHTML = ''; return; }
          const items = [];
          ex.puntos.forEach(p => items.push([p.x, 2, p.y, '📍 ' + p.n, 'qr q-' + p.est]));
          if (ex.rondas) ex.rondas.scans.forEach(r => items.push([r.x, r.lejos ? 3.4 : 2.3, r.y, r.lejos ? `R${r.v}·${r.k} · ${r.t} · a ${SG.num(r.dm)} m` : String(r.k), r.lejos ? 'sc lejos' : 'sc', r.lejos ? null : r.c]));
          ex.guardias.forEach(g => items.push([g.x, 2.8, g.y, g.n, 'gd']));
          m.el.forEach(e => { if ((e.t === 'caja' && e.w * e.d >= 150) || e.t === 'torre' || e.t === 'grua') { const [x, y] = centro(e); items.push([x, (e.h || 5) + (e.t === 'torre' ? 3 : 1), y, e.n || '', 'el']); } });
          lbls.innerHTML = items.map(([x, y, z, t, k, bg]) => {
            V3.set(x, y + Hrel(x, z), -z).project(cam); if (V3.z > 1 || Math.abs(V3.x) > 1.05 || Math.abs(V3.y) > 1.05) return '';
            return `<span class="${k}" style="${bg ? 'background:' + bg + ';' : ''}left:${((V3.x + 1) / 2 * w).toFixed(0)}px;top:${((1 - V3.y) / 2 * h).toFixed(0)}px">${esc(t)}</span>`;
          }).join('');
        }
        ctl.addEventListener('change', draw);
        const ro = new ResizeObserver(draw); ro.observe(cont);

        // Encuadre según lo que realmente ocupa el modelo (no según la geocerca)
        const extension = () => Math.max(30, ...m.el.map(e => e.p ? Math.max(...e.p.map(([x, y]) => Math.hypot(x, y))) : Math.hypot(e.x, e.y) + (e.w || 0) / 2));
        const vista = v => {
          const E = Math.min(extension() * 1.05, R * 1.1);
          ctl.target.set(0, 0, 0);
          if (v === 'top') cam.position.set(0, E * 2.3, .01); else cam.position.set(E * .78, E * .66, E * .98);
          ctl.update(); draw();
        };
        vista('3d');

        // Clic: seleccionar, colocar o mover
        const ray = new T.Raycaster(), ptr = new T.Vector2(); let down = null;
        const pick = ev => { const r = renderer.domElement.getBoundingClientRect(); ptr.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ptr, cam); };
        renderer.domElement.addEventListener('pointerdown', ev => { down = [ev.clientX, ev.clientY]; });
        renderer.domElement.addEventListener('pointerup', ev => {
          if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5 || ev.button !== 0) return;
          pick(ev);
          if (modo) {
            const hit = ray.intersectObject(suelo)[0]; if (!hit) return;
            const x = r1(hit.point.x), y = r1(-hit.point.z);
            if (modo.tipo === 'nuevo') { const e = Object.assign(NUEVOS[modo.k](), { x, y }); m.el.push(e); sel = m.el.length - 1; }
            else if (modo.tipo === 'mover') {
              const e = m.el[sel];
              if (e.p) { const [cx, cy] = centro(e); e.p = e.p.map(([px, py]) => [r1(px + x - cx), r1(py + y - cy)]); }
              else { e.x = x; e.y = y; }
            }
            modo = null; hint.hidden = true; guardar(inst); rebuild(); return;
          }
          const hits = ray.intersectObjects(grupo.children, false);
          let id = -1;
          for (const h of hits) { const o = h.object; const v = o.userData.ids ? o.userData.ids[h.instanceId] : o.userData.id; if (v != null && v >= 0) { id = v; break; } }
          sel = id; marcarSel(); draw(); panel();
        });
        const onKey = ev => { if (ev.key === 'Escape' && (modo || sel >= 0)) { modo = null; hint.hidden = true; sel = -1; marcarSel(); draw(); panel(); } };
        document.addEventListener('keydown', onKey);

        // Panel lateral
        function panel() {
          const cnt = m.el.reduce((a, e) => (a[e.t] = (a[e.t] || 0) + 1, a), {});
          const info = renderer.info.render;
          const e = m.el[sel];
          side.innerHTML = `
            ${e ? `<div class="card card-pad" style="border-color:#ff3b30">
                <div class="row" style="justify-content:space-between"><b>${esc(NOMBRES[e.t] || e.t)}${e.n ? ': ' + esc(e.n) : ''}</b><button class="btn icon" data-x title="Cerrar">${SG.icon('x')}</button></div>
                <div class="grid g2" style="gap:8px;margin-top:10px">${(PROPS[e.t] || []).map(([k, lb, ty, op]) => `<label class="small" style="${ty === 'text' ? 'grid-column:1/-1' : ''}">${lb}<br>${ty === 'sel' ? `<select data-p="${k}" style="width:100%">${op.map(o => `<option ${e[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<input data-p="${k}" type="${ty === 'color' ? 'color' : ty === 'text' ? 'text' : 'number'}" ${ty ? '' : 'step="any"'} value="${esc(e[k] != null ? e[k] : '')}" style="width:100%">`}</label>`).join('')}</div>
                <div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn sm" data-mover>Mover</button><button class="btn sm" data-dup>Duplicar</button><button class="btn sm danger" data-del>${SG.icon('trash')}Eliminar</button></div>
              </div>` : ''}
            <div class="card card-pad">
              <b>Agregar al modelo</b><p class="small muted" style="margin:4px 0 8px">Elige un elemento y haz clic en el terreno para ubicarlo.</p>
              <div class="row" style="flex-wrap:wrap;gap:6px">${[['edificio', 'Edificio'], ['caseta', 'Caseta'], ['galpon', 'Galpón'], ['contenedor', 'Contenedor'], ['estanque', 'Estanque'], ['camara', 'Cámara'], ['torre', 'Torre'], ['luz', 'Luminaria'], ['porton', 'Portón']].map(([k, n]) => `<button class="btn sm" data-add="${k}">${n}</button>`).join('')}</div>
            </div>
            ${rondasInfo ? (() => { const RI = rondasInfo, E = RI.E, om = E.pts.filter(x => x.estado === 'omitido').length; return `<div class="card card-pad">
              <div class="row" style="justify-content:space-between"><b>Rondas</b>${RI.pct === null ? '' : SG.chip(RI.pct + '%', SG.pctCls(RI.pct))}</div>
              <select data-rturno style="width:100%;margin:8px 0">${turnosInst.map(x => { const c = SG.cumplimiento([x]); return `<option value="${x.id}" ${x.id === RI.turno.id ? 'selected' : ''}>${d.span(x)[1] > new Date() ? '● EN CURSO · ' : ''}${d.dayName(x.fecha)} ${d.fmt(x.fecha)} ${x.inicio} · ${esc(SG.nombre('empleados', x.empleadoId).split(' ').slice(0, 2).join(' '))} · ${c.pct === null ? '—' : c.pct + '%'}</option>`; }).join('')}</select>
              <div class="grid g2 small" style="gap:4px 10px">
                <span class="muted">Marcaciones</span><b>${E.hechas} de ${E.esperadas}</b>
                <span class="muted">Puntos omitidos</span><b style="${om ? 'color:var(--bad)' : ''}">${om} de ${E.pts.length}</b>
                <span class="muted">Marcadas lejos</span><b style="${RI.lejos ? 'color:var(--bad)' : ''}">${RI.lejos}</b>
              </div>
              <div class="list" style="margin-top:8px">${E.pts.map(x => `<div class="li" ${x.p.lat !== '' && x.p.lat != null ? `data-fp="${x.p.id}" style="cursor:pointer;padding:6px 0"` : 'style="padding:6px 0"'}><span class="dot" style="background:${{ ok: '#12a150', parcial: '#e0a100', omitido: '#e5383b', pendiente: '#9aa1ad' }[x.estado]}"></span><div class="grow"><div class="t small">${esc(x.p.nombre)}</div><div class="s">${x.scans.length ? x.scans.map(r => d.hm(r.t)).join(', ') : 'sin marcar'}</div></div><b class="small">${x.n}/${x.esp}</b></div>`).join('')}</div>
              ${E.vueltas.length ? `<div class="small" style="margin-top:10px;font-weight:600">Rondas ${ex.rondas && ex.rondas.vsel ? '<a href="javascript:void 0" data-vall class="small" style="font-weight:400">· ver todas</a>' : ''}</div>
              <div class="list">${E.vueltas.map(v => `
                ${v.esperaAntes != null ? `<div class="small muted" style="padding:2px 0 2px 34px">⏱ ${SG.durMin(v.esperaAntes)} entre rondas</div>` : ''}
                <div class="li ${ex.rondas && ex.rondas.vsel && ex.rondas.vsel !== v.n ? 'apagada' : ''}" data-vn="${v.n}" style="cursor:pointer;padding:6px 0;${ex.rondas && ex.rondas.vsel && ex.rondas.vsel !== v.n ? 'opacity:.45' : ''}"><span class="pin-mini" style="background:${SG.colorVuelta(v.n)};color:#fff;font-weight:700;font-size:11px;width:26px;height:26px">R${v.n}</span>
                  <div class="grow"><div class="t small">${d.hm(v.inicio)}–${d.hm(v.fin)} · ${SG.durMin(v.min)} · ${v.puntos}/${E.pts.length} ${v.completa ? '✓' : '<b style="color:var(--bad)">incompleta</b>'}</div>
                  <div class="s">${esc(SG.nombre('puntos', v.scans[0].puntoId))}${v.tramos.map(t => ` → <span style="${t.pausa ? 'color:var(--bad);font-weight:700' : ''}">${esc(SG.nombre('puntos', t.a.puntoId))} <b>+${t.min}′</b>${t.pausa ? ' (pausa)' : ''}</span>`).join('')}</div></div></div>`).join('')}</div>` : ''}
              <p class="small muted" style="margin:8px 0">${st.rondas ? 'En el modelo cada ronda tiene su color; las flechas indican la dirección y los números el orden. Tramos en rojo: pausas de ' + SG.PAUSA_MIN + ' min o más. Clic en una ronda para verla sola.' : 'Activa "Rondas" arriba para ver las marcaciones en el modelo.'}</p>
              <a class="btn sm" href="#/mapa/rondas/${RI.turno.id}">${SG.icon('pin')}Ver en el mapa 2D</a>
            </div>`; })() : ''}
            <div class="card card-pad">
              <b>Este modelo</b>
              <div class="grid g2 small" style="gap:6px;margin-top:8px">
                <span class="muted">Construcciones</span><b>${(cnt.caja || 0) + (cnt.poli || 0) + (cnt.cil || 0)}</b>
                <span class="muted">Cámaras / luminarias</span><b>${cnt.camara || 0} / ${cnt.luz || 0}</b>
                <span class="muted">Altitud</span><b>${alt ? SG.num(Math.round(h0)) + ' m s.n.m.' : '—'}</b>
                <span class="muted">Desnivel del área</span><b>${relieveActivo() ? desnivel + ' m' : st.relieve ? 'cargando…' : 'suelo plano'}</b>
                <span class="muted">Datos guardados</span><b>${SG.modeloKB(m)} KB</b>
                <span class="muted">Triángulos dibujados</span><b data-st="tri">${info.triangles.toLocaleString('es-CL')}</b>
                <span class="muted">Líneas dibujadas</span><b data-st="lin">${(info.lines || 0).toLocaleString('es-CL')}</b>
                <span class="muted">Llamadas de dibujo</span><b data-st="calls">${info.calls}</b>
              </div>
              <div class="row" style="margin-top:12px;flex-wrap:wrap;gap:6px">
                <button class="btn sm" data-osm title="Agrega los edificios registrados en OpenStreetMap dentro de la geocerca">Importar edificios OSM</button>
                <button class="btn sm" data-glbdl>${SG.icon('download')}Descargar .glb</button>
                <button class="btn sm danger" data-regen>Regenerar plantilla</button>
              </div>
            </div>
            <div class="card card-pad">
              <b>Modelo real del dron (.glb)</b>
              ${m.glb ? `<p class="small muted" style="margin:4px 0 8px">${esc(m.glb.nombre)} · ${SG.num(m.glb.kb / 1024)} MB</p>
                <div class="grid g2" style="gap:8px">${[['escala', 'Escala'], ['rot', 'Giro (°)'], ['dx', 'Mover este (m)'], ['dy', 'Mover norte (m)'], ['dz', 'Subir (m)']].map(([k, lb]) => `<label class="small">${lb}<br><input type="number" step="any" data-g="${k}" value="${m.glb[k] != null ? m.glb[k] : k === 'escala' ? 1 : 0}" style="width:100%"></label>`).join('')}</div>
                <label class="row small" style="margin-top:8px"><input type="checkbox" data-ocultar ${m.glb.ocultar ? 'checked' : ''}> Ocultar el modelo esquemático</label>
                <button class="btn sm danger" style="margin-top:8px" data-glbdel>Quitar modelo real</button>`
                : `<p class="small muted" style="margin:4px 0 8px">Vuela la instalación con el dron, procesa las fotos en WebODM (gratuito) y exporta el modelo texturizado en formato .glb. También sirve un escaneo de Polycam. Se guarda en este navegador.</p>`}
              <label class="btn sm" style="margin-top:8px">${SG.icon('upload')}${m.glb ? 'Reemplazar' : 'Cargar'} archivo .glb<input type="file" accept=".glb,model/gltf-binary" data-glbup hidden></label>
            </div>`;
          const q = s => SG.$(s, side);
          const rt = q('[data-rturno]'); if (rt) rt.onchange = () => { SG.keep('modelo3d-rondas', {})[inst.id] = rt.value; rebuild(); };
          SG.$$('[data-vn]', side).forEach(li => li.onclick = () => { if (!rondasInfo) return; const k = SG.keep('modelo3d-vuelta', {}), n = Number(li.dataset.vn), id = rondasInfo.turno.id; k[id] = k[id] === n ? 0 : n; rebuild(); });
          const va = q('[data-vall]'); if (va) va.onclick = () => { SG.keep('modelo3d-vuelta', {})[rondasInfo.turno.id] = 0; rebuild(); };
          SG.$$('[data-fp]', side).forEach(li => li.onclick = () => { const p = db.get('puntos', li.dataset.fp); if (p) { const l = loc(Number(p.lat), Number(p.lng)); enfocar(l.x, l.y); } });
          if (e) {
            q('[data-x]').onclick = () => { sel = -1; marcarSel(); draw(); panel(); };
            SG.$$('[data-p]', side).forEach(inp => inp.onchange = () => {
              const k = inp.dataset.p, num = inp.type === 'number';
              e[k] = num ? (inp.value === '' ? 0 : Math.max(k === 'r' || k === 'rumbo' ? -360 : 0, Number(inp.value))) : inp.value;
              if (k === 'rumbo') e[k] = ((e[k] % 360) + 360) % 360;
              guardar(inst); rebuild();
            });
            q('[data-mover]').onclick = () => { modo = { tipo: 'mover' }; hint.hidden = false; hint.textContent = 'Haz clic en el terreno donde quieres ubicarlo (Esc para cancelar).'; };
            q('[data-dup]').onclick = () => {
              const c = JSON.parse(JSON.stringify(e));
              if (c.p) c.p = c.p.map(([x, y]) => [x + 6, y - 6]); else { c.x += 6; c.y -= 6; }
              m.el.push(c); sel = m.el.length - 1; guardar(inst); rebuild();
            };
            q('[data-del]').onclick = () => { m.el.splice(sel, 1); sel = -1; guardar(inst); rebuild(); };
          }
          SG.$$('[data-add]', side).forEach(b => b.onclick = () => { modo = { tipo: 'nuevo', k: b.dataset.add }; hint.hidden = false; hint.textContent = 'Haz clic en el terreno para ubicar: ' + b.textContent + ' (Esc para cancelar).'; });
          q('[data-regen]').onclick = async () => {
            if (!await SG.confirm('Se reemplazará el modelo por la plantilla inicial y se perderán los cambios hechos a mano. ¿Continuar?', { ok: 'Regenerar' })) return;
            const glb = m.glb; Object.assign(m, generar(inst)); if (glb) m.glb = glb; sel = -1; guardar(inst); rebuild();
          };
          q('[data-osm]').onclick = async ev => {
            const b = ev.currentTarget; b.disabled = true; b.textContent = 'Buscando edificios…';
            try {
              const nuevos = await edificiosOSM(inst, R);
              // los vecinos ficticios de la plantilla se reemplazan por los edificios reales
              m.el = m.el.filter(x => x.k !== 'osm' && !(nuevos.length && x.k === 'vecino')).concat(nuevos);
              guardar(inst); sel = -1; rebuild();
              SG.toast(nuevos.length ? `${nuevos.length} edificios agregados desde OpenStreetMap` : 'OpenStreetMap no tiene edificios registrados en esta zona');
            } catch (err) { SG.toast('No se pudo consultar OpenStreetMap. Revisa la conexión.'); panel(); }
          };
          q('[data-glbdl]').onclick = () => {
            const exp = new T.GLTFExporter(), g = grupo.clone(); g.children = g.children.filter(o => !o.userData.noExport);
            exp.parse(g, buf => SG.download('modelo-' + inst.nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-') + '.glb', buf, 'model/gltf-binary'), err => SG.toast('No se pudo exportar'), { binary: true });
          };
          const up = q('[data-glbup]');
          up.onchange = async () => {
            const f = up.files[0]; if (!f) return;
            if (f.size > 300 * 1024 * 1024) { alert('El archivo pesa más de 300 MB. Exporta el modelo con menos detalle desde WebODM.'); return; }
            try {
              await SG.idb.put('glb:' + inst.id, await f.arrayBuffer());
              m.glb = { nombre: f.name, kb: Math.round(f.size / 1024), escala: 1, rot: 0, dx: 0, dy: 0, dz: 0, ocultar: false };
              guardar(inst); await cargarGLB(); panel(); SG.toast('Modelo real cargado');
            } catch (err) { alert('No se pudo guardar el archivo en el navegador (¿falta espacio?).'); }
          };
          if (m.glb) {
            SG.$$('[data-g]', side).forEach(inp => inp.onchange = () => { m.glb[inp.dataset.g] = Number(inp.value) || 0; if (inp.dataset.g === 'escala' && !m.glb.escala) m.glb.escala = 1; guardar(inst); ajustarGLB(); draw(); });
            q('[data-ocultar]').onchange = ev => { m.glb.ocultar = ev.target.checked; guardar(inst); grupo.visible = !m.glb.ocultar; draw(); };
            q('[data-glbdel]').onclick = async () => { await SG.idb.del('glb:' + inst.id); delete m.glb; guardar(inst); cargarGLB(); grupo.visible = true; draw(); panel(); };
          }
        }

        // Barra de herramientas
        SG.$$('[data-estilo] button', el).forEach(b => b.onclick = () => { st.estilo = b.dataset.v; SG.$$('[data-estilo] button', el).forEach(x => x.classList.toggle('on', x === b)); rebuild(); });
        SG.$('[data-sat]', el).onchange = ev => { st.sat = ev.target.checked; aplicarSat(); };
        SG.$('[data-rel]', el).onchange = ev => { st.relieve = ev.target.checked; aplicarRelieve(); };
        SG.$('[data-etq]', el).onchange = ev => { st.etiquetas = ev.target.checked; draw(); };
        SG.$('[data-ron]', el).onchange = ev => { st.rondas = ev.target.checked; rebuild(); };
        // Acerca la cámara a un punto del modelo
        enfocar = (x, y) => { const z = Hrel(x, y); ctl.target.set(x, z, -y); cam.position.set(x + 28, z + 24, -y + 34); ctl.update(); draw(); };
        SG.$$('[data-vista]', el).forEach(b => b.onclick = () => vista(b.dataset.vista));
        SG.$('[data-full]', el).onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else wrap.requestFullscreen && wrap.requestFullscreen(); };

        formaSuelo(); rebuild(); cargarGLB(); if (st.sat) aplicarSat(); if (st.relieve) aplicarRelieve();
        setTimeout(panel, 60);  // las cifras de triángulos se conocen después del primer dibujo

        const vigila = setInterval(() => { if (!cont.isConnected && actual) { actual.destruir(); actual = null; } }, 2000);
        actual = {
          destruir() {
            clearInterval(vigila); ro.disconnect(); document.removeEventListener('keydown', onKey); ctl.dispose();
            scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(mm => { if (mm.map) mm.map.dispose(); mm.dispose(); }); });
            renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss();
          },
          /* Mide el costo de dibujo de cada estilo (para la evaluación de liviandad) */
          bench(n = 30) {
            const out = {}, prev = st.estilo, gl = renderer.getContext(), px = new Uint8Array(4);
            ['solido', 'aristas', 'alambre'].forEach(s => {
              st.estilo = s; rebuild(); renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
              const t0 = performance.now();
              for (let k = 0; k < n; k++) { renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
              const i = renderer.info.render;
              let mem = 0; grupo.traverse(o => { if (o.geometry) { Object.values(o.geometry.attributes).forEach(a => mem += a.array.byteLength); if (o.geometry.index) mem += o.geometry.index.array.byteLength; } if (o.isInstancedMesh) mem += o.instanceMatrix.array.byteLength; });
              out[s] = { msPorCuadro: +((performance.now() - t0) / n).toFixed(2), triangulos: i.triangles, lineas: i.lines, llamadas: i.calls, memoriaGeometriaKB: Math.round(mem / 1024) };
            });
            st.estilo = prev; rebuild();
            return out;
          },
          exportarKB: () => new Promise(ok => { const g = grupo.clone(); g.children = g.children.filter(o => !o.userData.noExport); new T.GLTFExporter().parse(g, b => ok(Math.round(b.byteLength / 1024)), () => ok(null), { binary: true }); })
        };
        SG._m3d = actual;
      }).catch(err => { msg.textContent = err.message + '.'; });
    }
  });
})(window.SG);
