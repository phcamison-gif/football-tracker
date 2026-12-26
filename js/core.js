/* =========================================================
   core.js — Lógica pura (sin DOM): texto, fechas, CSV,
   goleadores, temporadas, estadísticas y fusión de datos
   ========================================================= */
const Core = {
  TABLES: ['equipos', 'jugadores', 'competiciones', 'estadios', 'partidos'],
  COLUMNS: {
    equipos: ['id','nombre','abreviatura','pais','ciudad','tipo','color_primario','color_secundario','escudo_url','competiciones','estadio_id','updated_at'],
    jugadores: ['id','nombre','apodo','nacionalidad','posicion','dorsal','equipo_id','fecha_nac','updated_at'],
    competiciones: ['id','nombre','region','tipo','logo_url','updated_at'],
    estadios: ['id','nombre','ciudad','pais','capacidad','visitado','lat','lon','updated_at'],
    partidos: ['id','temporada','fecha','hora','competicion_id','ronda','estadio_id','local_id','visitante_id','goles_local','goles_visitante','modo_vision','porcentaje_visto','nota','comentarios','goleadores','arbitro','updated_at']
  },
  MODES: {
    estadio: 'Estadio', tv: 'TV', multi: 'Multi', diferido: 'Diferido', resumen: 'Resumen'
  },
  MONTHS: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],

  esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  },

  /* Solo se admiten imágenes http(s), data:image o rutas relativas */
  safeUrl(u) {
    const s = String(u ?? '').trim();
    if (!s) return '';
    if (/^(https?:\/\/|data:image\/|\.{0,2}\/)/i.test(s)) return s;
    return /^[a-z][a-z0-9+.-]*:/i.test(s) ? '' : s;
  },

  normalize(s) {
    return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  },

  /* Clave para reconocer el mismo nombre escrito de formas distintas */
  nameKey(s) {
    const words = this.normalize(s).split(/[^a-z0-9]+/).filter(Boolean);
    const useful = words.filter(w => !['fc', 'cf', 'cd', 'ud', 'uefa', 'estadio', 'stadium'].includes(w));
    return (useful.length ? useful : words).join('');
  },

  num(v, fallback = 0) {
    if (v === '' || v === null || v === undefined) return fallback;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  },

  uid(prefix) {
    const rnd = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return `${prefix}_${rnd}`;
  },

  /* ---------- Fechas ---------- */
  localISO(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  formatDate(iso, withYear = false) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '');
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    const txt = `${['dom','lun','mar','mié','jue','vie','sáb'][d.getDay()]} ${d.getDate()} ${this.MONTHS[d.getMonth()].slice(0, 3).toLowerCase()}`;
    return withYear ? `${txt} ${m[1]}` : txt;
  },

  /* La temporada empieza en julio */
  seasonOf(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})/);
    if (!m) return '';
    const start = +m[2] >= 7 ? +m[1] : +m[1] - 1;
    return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
  },

  seasons(matches, today = this.localISO()) {
    const current = this.seasonOf(today);
    const next = this.seasonOf(`${+current.slice(0, 4) + 1}-08-01`);
    return [...new Set([current, next, ...matches.map(m => m.temporada).filter(Boolean)])].sort();
  },

  /* ---------- CSV (RFC 4180) ---------- */
  parseCSV(text) {
    const src = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) {
        if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    if (rows.length < 2) return [];
    const headers = rows[0].map(h => h.trim());
    return rows.slice(1)
      .filter(r => r.some(v => v !== ''))
      .map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
  },

  toCSV(rows, columns) {
    if (!rows?.length) return '';
    const headers = columns || [...new Set(rows.flatMap(r => Object.keys(r)))];
    const cell = v => {
      const s = String(v ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [headers.join(','), ...rows.map(r => headers.map(h => cell(r[h])).join(','))].join('\r\n');
  },

  /* ---------- Goleadores ----------
     Formato: "Nombre (45') {L,pen,jug_001}" separados por |
     El bloque {} es opcional (compatible con datos antiguos) */
  parseScorers(str) {
    return String(str || '').split('|').map(e => e.trim()).filter(Boolean).map(entry => {
      const s = { name: entry, min: '', side: '', type: '', playerId: '' };
      const extra = s.name.match(/\s*\{([^{}]*)\}$/);
      if (extra) {
        [s.side, s.type, s.playerId] = extra[1].split(',').map(x => x || '').concat('', '', '');
        s.name = s.name.slice(0, extra.index);
      }
      const min = s.name.match(/^(.*?)\s*\(([^()]*\d[^()]*)\)$/);
      if (min) { s.name = min[1]; s.min = min[2].trim(); }
      s.name = s.name.trim();
      return s;
    });
  },

  formatScorers(list) {
    const clean = v => String(v || '').replace(/[|{}]/g, '').trim();
    return list.filter(s => clean(s.name)).map(s => {
      let out = clean(s.name);
      if (clean(s.min)) out += ` (${clean(s.min).replace(/[()]/g, '')})`;
      if (s.side || s.type || s.playerId) out += ` {${s.side || ''},${s.type || ''},${s.playerId || ''}}`;
      return out;
    }).join('|');
  },

  findPlayer(players, name) {
    const q = this.normalize(name);
    return players.find(p => this.normalize(p.apodo) === q || this.normalize(p.nombre) === q) || null;
  },

  scorerRanking(matches, players) {
    const map = new Map();
    matches.forEach(m => this.parseScorers(m.goleadores).forEach(s => {
      if (s.type === 'pp') return; // los goles en propia no puntúan
      const p = players.find(x => x.id === s.playerId) || this.findPlayer(players, s.name);
      const key = p ? p.id : this.normalize(s.name);
      const cur = map.get(key) || { name: p ? (p.apodo || p.nombre) : s.name, playerId: p?.id || '', goals: 0 };
      cur.goals++;
      map.set(key, cur);
    }));
    return [...map.values()].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name));
  },

  /* Avisos si los goleadores no cuadran con el marcador */
  scorerWarnings(list, golesLocal, golesVisitante) {
    const out = [];
    const l = list.filter(s => s.name && s.side === 'L').length;
    const v = list.filter(s => s.name && s.side === 'V').length;
    const all = list.filter(s => s.name).length;
    if (l > golesLocal) out.push(`Goles locales anotados: ${l}; en el marcador: ${golesLocal}.`);
    if (v > golesVisitante) out.push(`Goles visitantes anotados: ${v}; en el marcador: ${golesVisitante}.`);
    if (all > golesLocal + golesVisitante) out.push(`Goleadores anotados: ${all}; goles en el marcador: ${golesLocal + golesVisitante}.`);
    return out;
  },

  /* ---------- Partidos y estadísticas ---------- */
  isPending(m) {
    return String(m.goles_local ?? '') === '' || String(m.goles_visitante ?? '') === '';
  },

  pct(m) { return Math.min(100, Math.max(0, this.num(m.porcentaje_visto, 100))); },
  goals(m) { return this.num(m.goles_local) + this.num(m.goles_visitante); },
  minutes(matches) { return Math.round(matches.reduce((s, m) => s + 90 * this.pct(m) / 100, 0)); },

  average(matches) {
    const rated = matches.filter(m => String(m.nota ?? '') !== '');
    return rated.length ? rated.reduce((s, m) => s + this.num(m.nota), 0) / rated.length : null;
  },

  groupAverage(matches, keysOf) {
    const g = new Map();
    matches.forEach(m => [].concat(keysOf(m)).filter(Boolean).forEach(k => {
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(m);
    }));
    return [...g].map(([key, list]) => ({ key, count: list.length, avg: this.average(list) }))
      .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0));
  },

  record(matches, teamId) {
    const r = { w: 0, d: 0, l: 0, gf: 0, gc: 0 };
    matches.filter(m => !this.isPending(m) && (m.local_id === teamId || m.visitante_id === teamId)).forEach(m => {
      const home = m.local_id === teamId;
      const gf = this.num(home ? m.goles_local : m.goles_visitante);
      const gc = this.num(home ? m.goles_visitante : m.goles_local);
      r.gf += gf; r.gc += gc;
      r[gf > gc ? 'w' : gf < gc ? 'l' : 'd']++;
    });
    return r;
  },

  /* ---------- Fusión local / remoto ----------
     local, remote: tablas · seen: ids vistos en Sheets en la última sincronización
     pending: cola de cambios sin enviar · deleted: lápidas remotas [{tabla,id,deleted_at}] */
  merge(local, remote, { seen = {}, pending = [], deleted = [] } = {}) {
    const db = {}, nextSeen = {}, summary = { added: 0, updated: 0, removed: 0 };
    this.TABLES.forEach(t => {
      const mine = local[t] || [];
      if (!Array.isArray(remote[t])) { db[t] = mine; nextSeen[t] = seen[t] || []; return; }
      const theirs = new Map(remote[t].filter(r => r.id).map(r => [String(r.id), r]));
      const queued = new Set(pending.filter(p => p.table === t).map(p => p.id));
      const tomb = new Map(deleted.filter(d => d.tabla === t).map(d => [String(d.id), d.deleted_at || '']));
      const wasSeen = new Set(seen[t] || []);
      const out = [];
      mine.forEach(item => {
        const r = theirs.get(item.id);
        theirs.delete(item.id);
        if (queued.has(item.id)) { out.push(item); return; }
        if (r) {
          const localNewer = item.updated_at && r.updated_at && item.updated_at > r.updated_at;
          const next = localNewer ? item : { ...item, ...r };
          const keys = this.COLUMNS[t].filter(k => k !== 'updated_at');
          if (keys.some(k => String(next[k] ?? '') !== String(item[k] ?? ''))) summary.updated++;
          out.push(next);
          return;
        }
        const tombNewer = tomb.has(item.id) && tomb.get(item.id) >= (item.updated_at || '');
        if (wasSeen.has(item.id) || tombNewer) { summary.removed++; return; }
        out.push(item);
      });
      theirs.forEach((r, id) => {
        if (queued.has(id)) return; // borrado local pendiente de enviar
        out.push({ ...r, id });
        summary.added++;
      });
      db[t] = out;
      nextSeen[t] = remote[t].map(r => String(r.id));
    });
    return { db, seen: nextSeen, summary };
  },

  /* Devuelve cuántos registros usan uno dado (para no dejar referencias rotas) */
  usage(db, table, id) {
    const count = (t, f) => (db[t] || []).filter(f).length;
    if (table === 'equipos') return count('partidos', m => m.local_id === id || m.visitante_id === id) + count('jugadores', j => j.equipo_id === id);
    if (table === 'competiciones') return count('partidos', m => m.competicion_id === id);
    if (table === 'estadios') return count('partidos', m => m.estadio_id === id) + count('equipos', e => e.estadio_id === id);
    if (table === 'jugadores') return count('partidos', m => this.parseScorers(m.goleadores).some(s => s.playerId === id));
    return 0;
  }
};
if (typeof module !== 'undefined') module.exports = Core;
