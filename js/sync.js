/* =========================================================
   sync.js — Carga CSV, persistencia local y Google Sheets
   ========================================================= */
const Sync = {
  STORAGE_KEY: 'futbollog_2027_db',
  SETTINGS_KEY: 'futbollog_2027_settings',
  TABLES: ['equipos', 'jugadores', 'competiciones', 'estadios', 'partidos'],

  parseCSV(text) {
    const lines = text.replace(/\r/g, '').trim().split('\n');
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(h => h.trim());
    return lines.slice(1).filter(l => l.trim() !== '').map(line => {
      const values = line.split(',');
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = (values[i] !== undefined ? values[i].trim() : '');
      });
      return obj;
    });
  },

  toCSV(rows) {
    if (!rows || rows.length === 0) return '';
    const headers = Object.keys(rows[0]);
    const escape = v => String(v ?? '').replace(/,/g, ';').replace(/\n/g, ' ');
    return [
      headers.join(','),
      ...rows.map(r => headers.map(h => escape(r[h])).join(','))
    ].join('\n');
  },

  downloadCSV(tableName, rows) {
    const csv = this.toCSV(rows);
    if (!csv) {
      App.toast('No hay datos para exportar');
      return;
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tableName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  async loadInitialData() {
    const saved = localStorage.getItem(this.STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.warn('Error leyendo localStorage, cargando CSVs...', e);
      }
    }

    const db = {};
    for (const table of this.TABLES) {
      try {
        const res = await fetch(`./data/${table}.csv?v=${Date.now()}`);
        if (res.ok) {
          const text = await res.text();
          db[table] = this.parseCSV(text);
        } else {
          db[table] = [];
        }
      } catch (err) {
        console.warn(`No se pudo cargar ./data/${table}.csv`, err);
        db[table] = [];
      }
    }
    this.saveLocal(db);
    return db;
  },

  saveLocal(db) {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(db));
  },

  loadSettings() {
    const defaults = {
      theme: 'dark',
      accent: '#007aff',
      blur: 20,
      font: 'Inter',
      scriptUrl: '',
      footballApiKey: ''
    };
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(this.SETTINGS_KEY) || '{}') };
    } catch {
      return defaults;
    }
  },

  saveSettings(settings) {
    localStorage.setItem(this.SETTINGS_KEY, JSON.stringify(settings));
  },

  async pullFromSheets() {
    const url = App.settings.scriptUrl;
    if (!url) {
      App.toast('Configura la URL de Google Apps Script en Ajustes');
      return false;
    }
    const btn = document.getElementById('btnSyncNow');
    btn?.classList.add('spinning');
    try {
      const res = await fetch(`${url}?t=${Date.now()}`);
      if (!res.ok) throw new Error('Respuesta no válida');
      const remote = await res.json();
      let updated = false;
      this.TABLES.forEach(t => {
        if (Array.isArray(remote[t]) && remote[t].length > 0) {
          App.db[t] = remote[t];
          updated = true;
        }
      });
      if (updated) {
        this.saveLocal(App.db);
        App.renderCurrentTab();
      }
      App.toast('Sincronizado con Google Sheets');
      return true;
    } catch (e) {
      console.error(e);
      App.toast('Error al sincronizar con Sheets');
      return false;
    } finally {
      btn?.classList.remove('spinning');
    }
  },

  async pushRecord(sheet, action, itemOrId) {
    const url = App.settings.scriptUrl;
    if (!url) return; // Funciona 100% en local si no hay URL
    try {
      const body = action === 'delete'
        ? { sheet, action: 'delete', id: itemOrId }
        : { sheet, action: 'upsert', item: itemOrId };

      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (e) {
      console.warn('No se pudo enviar cambio a Sheets:', e);
    }
  }
};
