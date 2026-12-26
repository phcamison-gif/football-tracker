/* =========================================================
   sync.js — Persistencia local, copias de seguridad y Google Sheets
   ========================================================= */
const Sync = {
  STORAGE_KEY: 'futbollog_2027_db',
  SETTINGS_KEY: 'futbollog_2027_settings',
  QUEUE_KEY: 'futbollog_queue',
  SEEN_KEY: 'futbollog_seen',
  flushing: null,

  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },

  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) {
      console.error(e);
      App.toast('⚠️ No se pudo guardar en el navegador. Exporta una copia.');
      return false;
    }
  },

  saveLocal(db) { return this.write(this.STORAGE_KEY, db); },

  loadSettings() {
    return {
      theme: 'dark', accent: '#007aff', blur: 20, font: 'Inter',
      scriptUrl: '', token: '', footballApiKey: '', myTeam: '', season: '', last: {},
      ...this.read(this.SETTINGS_KEY, {})
    };
  },

  saveSettings(settings) { this.write(this.SETTINGS_KEY, settings); },

  async loadCSVs() {
    const db = {};
    for (const table of Core.TABLES) {
      const res = await fetch(`./data/${table}.csv`);
      if (!res.ok) throw new Error(`No se pudo cargar ${table}.csv`);
      db[table] = Core.parseCSV(await res.text());
    }
    return db;
  },

  /* Completa datos guardados por versiones anteriores */
  migrate(db, seed = {}) {
    Core.TABLES.forEach(t => { if (!Array.isArray(db[t])) db[t] = []; });
    ['estadios', 'equipos'].forEach(t => db[t].forEach(item => {
      const s = (seed[t] || []).find(x => x.id === item.id && x.nombre === item.nombre);
      if (!s) return;
      ['lat', 'lon', 'estadio_id'].forEach(k => { if (item[k] === undefined && s[k]) item[k] = s[k]; });
    }));
    return db;
  },

  async loadInitialData() {
    const saved = this.read(this.STORAGE_KEY, null);
    let seed = {};
    try { seed = await this.loadCSVs(); }
    catch (e) { console.warn(e); if (!saved) { App.toast('No se pudieron cargar los datos iniciales'); return this.migrate({}); } }
    const db = this.migrate(saved || seed, seed);
    this.saveLocal(db);
    return db;
  },

  /* ---------- Cola de cambios ---------- */
  queue() { return this.read(this.QUEUE_KEY, []); },

  enqueue(table, action, itemOrId) {
    if (!App.settings.scriptUrl) return;
    const id = action === 'delete' ? itemOrId : itemOrId.id;
    const queue = this.queue().filter(q => !(q.table === table && q.id === id));
    queue.push({
      key: Core.uid('op'), table, action, id,
      item: action === 'delete' ? null : itemOrId,
      at: new Date().toISOString()
    });
    this.write(this.QUEUE_KEY, queue);
    this.updateBadge();
  },

  push(table, action, itemOrId) {
    this.enqueue(table, action, itemOrId);
    return this.flush();
  },

  flush() {
    if (!this.flushing) this.flushing = this._flush().finally(() => { this.flushing = null; this.updateBadge(); });
    return this.flushing;
  },

  async _flush() {
    const { scriptUrl, token } = App.settings;
    if (!scriptUrl) return true;
    let queue = this.queue();
    while (queue.length) {
      const batch = queue.slice(0, 50);
      try {
        // text/plain evita el preflight CORS y permite leer la respuesta
        const res = await fetch(scriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ token, ops: batch })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'El script rechazó los cambios');
      } catch (e) {
        console.warn('Cambios pendientes de enviar:', e);
        return false;
      }
      const sent = new Set(batch.map(b => b.key));
      queue = this.queue().filter(q => !sent.has(q.key));
      this.write(this.QUEUE_KEY, queue);
    }
    return true;
  },

  updateBadge() {
    const badge = document.getElementById('pendingBadge');
    if (!badge) return;
    const n = App.settings.scriptUrl ? this.queue().length : 0;
    badge.textContent = n;
    badge.hidden = !n;
  },

  async pullFromSheets() {
    const { scriptUrl, token } = App.settings;
    if (!scriptUrl) { App.toast('Configura la URL de Google Apps Script en Ajustes'); return false; }
    const btn = document.getElementById('btnSyncNow');
    btn?.classList.add('spinning');
    try {
      const sent = await this.flush();
      const url = new URL(scriptUrl);
      url.searchParams.set('token', token || '');
      url.searchParams.set('t', Date.now());
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const remote = await res.json();
      if (remote.ok === false) throw new Error(remote.error);
      const { db, seen, summary } = Core.merge(App.db, remote, {
        seen: this.read(this.SEEN_KEY, {}), pending: this.queue(), deleted: remote._borrados || []
      });
      if ((summary.updated || summary.removed) && !confirm(
        `Cambios desde Sheets:\n• ${summary.added} nuevos\n• ${summary.updated} modificados\n• ${summary.removed} eliminados\n\n¿Aplicar?`)) return false;
      const before = JSON.parse(JSON.stringify(App.db));
      const beforeSeen = this.read(this.SEEN_KEY, {});
      App.db = this.migrate(db);
      this.saveLocal(App.db);
      this.write(this.SEEN_KEY, seen);
      App.refresh();
      const changes = summary.added + summary.updated + summary.removed;
      App.toast(sent ? 'Sincronizado con Google Sheets' : 'Datos recibidos; quedan cambios por enviar',
        changes ? { label: 'Deshacer', run: () => {
          App.db = before; this.saveLocal(before); this.write(this.SEEN_KEY, beforeSeen); App.refresh();
        } } : null);
      return true;
    } catch (e) {
      console.error(e);
      App.toast(`Error al sincronizar: ${e.message}`);
      return false;
    } finally {
      btn?.classList.remove('spinning');
    }
  },

  /* ---------- Archivos ---------- */
  download(name, content, type) {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  downloadCSV(table, rows) {
    if (!rows.length) return App.toast('No hay datos para exportar');
    this.download(`${table}.csv`, '\uFEFF' + Core.toCSV(rows, Core.COLUMNS[table]), 'text/csv;charset=utf-8');
  },

  exportBackup() {
    this.download(`futbollog-copia-${Core.localISO()}.json`,
      JSON.stringify({ app: 'futbollog', version: 2, db: App.db }, null, 2), 'application/json');
  },

  parseBackup(text) {
    const data = JSON.parse(text);
    const db = data?.db;
    const valid = db && Core.TABLES.every(t => Array.isArray(db[t]) &&
      db[t].every(r => r && typeof r === 'object' && typeof r.id === 'string' && /^[\w-]+$/.test(r.id)));
    if (!valid) throw new Error('No es una copia válida de FutbolLog');
    return db;
  }
};
