/* =========================================================
   settings.js — Apariencia, preferencias, sincronización y copias
   ========================================================= */
const Settings = {
  FONTS: [
    'Inter', 'Roboto', 'Open Sans', 'Montserrat', 'Poppins', 'Lato', 'DM Sans', 'Plus Jakarta Sans',
    'Outfit', 'Manrope', 'Space Grotesk', 'Sora', 'Urbanist', 'Rubik', 'Nunito', 'Quicksand',
    'Work Sans', 'Figtree', 'IBM Plex Sans', 'Fira Sans', 'Archivo', 'Barlow', 'Cabin', 'Cairo',
    'Dosis', 'Exo 2', 'Hind', 'Josefin Sans', 'Kanit', 'Karla', 'Libre Franklin', 'Mulish',
    'Oswald', 'Rajdhani', 'Raleway', 'Bebas Neue', 'Bitter', 'Lora', 'Merriweather', 'Playfair Display'
  ],
  SWATCHES: ['#007aff', '#5e5ce6', '#af52de', '#ff2d55', '#ff3b30', '#ff9500', '#34c759', '#00c7be'],

  render(container) {
    const s = App.settings;
    const input = (id, label, type, value, extra = '') => `
      <div class="form-group"><label for="${id}">${label}</label><input type="${type}" id="${id}" class="glass-input" value="${esc(value)}" ${extra}></div>`;
    const pending = Sync.queue().length;

    container.innerHTML = `
      <div class="card">
        <div class="card-title spaced">Apariencia</div>
        <div class="form-group"><label>Tema</label>
          <div class="segmented">
            <button class="seg-btn ${s.theme === 'dark' ? 'active' : ''}" data-theme-set="dark">Oscuro</button>
            <button class="seg-btn ${s.theme === 'light' ? 'active' : ''}" data-theme-set="light">Claro</button>
          </div></div>
        <div class="form-group"><label>Color de acento</label>
          <div class="swatch-row">
            ${this.SWATCHES.map(hex => `<button class="swatch ${s.accent === hex ? 'active' : ''}" style="background:${hex}" data-color="${hex}" aria-label="Color ${hex}"></button>`).join('')}
            <input type="color" id="customAccentColor" value="${esc(s.accent)}" aria-label="Color personalizado">
          </div></div>
        <div class="form-group"><label for="blurSlider">Desenfoque: <strong id="blurVal">${esc(s.blur)}px</strong></label>
          <input type="range" min="4" max="36" id="blurSlider" value="${esc(s.blur)}"></div>
        <div class="form-group"><label for="fontSelect">Tipografía</label>
          <select id="fontSelect" class="glass-select">${App.options(this.FONTS.map(f => [f, f]), s.font)}</select></div>
        <div class="form-group"><label for="myTeam">Mi equipo (para el balance)</label>
          <select id="myTeam" class="glass-select"><option value="">— Ninguno —</option>${App.options(App.db.equipos.map(e => [e.id, e.nombre]), s.myTeam)}</select></div>
      </div>

      <div class="card">
        <div class="card-title spaced">Google Sheets</div>
        ${input('scriptUrl', 'URL de Google Apps Script', 'url', s.scriptUrl, 'placeholder="https://script.google.com/macros/s/.../exec"')}
        ${input('token', 'Token (el mismo que TOKEN en el script)', 'password', s.token, 'autocomplete="off"')}
        <p class="hint">${s.scriptUrl ? `Cambios pendientes de enviar: ${pending}` : 'Usa el script de apps-script/Code.gs.'}</p>
        <div class="btn-row">
          <button class="btn btn-primary grow" id="btnSaveSync">Guardar</button>
          <button class="btn" id="btnPull">Sincronizar</button>
          <button class="btn" id="btnPushAll">Subir todo</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title spaced">Importar partidos (API-Football)</div>
        ${input('apiKey', 'Clave de api-sports.io', 'password', s.footballApiKey, 'autocomplete="off"')}
        <p class="hint">La clave se guarda solo en este navegador.</p>
        <div class="btn-row"><button class="btn btn-primary grow" id="btnSaveKey">Guardar</button><button class="btn" id="btnImportApi">Importar</button></div>
      </div>

      <div class="card">
        <div class="card-title spaced">Copia de seguridad</div>
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" id="btnBackup">Exportar todo (JSON)</button>
          <button class="btn btn-sm" id="btnRestore">Importar JSON</button>
          <input type="file" id="backupFile" accept="application/json,.json" hidden>
          <button class="btn btn-sm" id="btnCsv">partidos.csv</button>
          <button class="btn btn-danger btn-sm" id="btnReset">Restaurar datos iniciales</button>
        </div>
      </div>`;

    const on = (id, event, fn) => document.getElementById(id).addEventListener(event, fn);
    const value = id => document.getElementById(id).value.trim();
    const apply = () => { Sync.saveSettings(s); App.applySettings(); };

    container.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => { s.theme = b.dataset.themeSet; apply(); this.render(container); }));
    container.querySelectorAll('[data-color]').forEach(b => b.addEventListener('click', () => { s.accent = b.dataset.color; apply(); this.render(container); }));
    on('customAccentColor', 'input', e => { s.accent = e.target.value; apply(); });
    on('blurSlider', 'input', e => { s.blur = Number(e.target.value); document.getElementById('blurVal').textContent = `${s.blur}px`; apply(); });
    on('fontSelect', 'change', e => { s.font = e.target.value; apply(); });
    on('myTeam', 'change', e => { s.myTeam = e.target.value; apply(); });

    on('btnSaveSync', 'click', () => {
      const url = value('scriptUrl');
      if (url && !/^https:\/\//i.test(url)) return App.toast('La URL debe empezar por https://');
      if (url !== s.scriptUrl) localStorage.removeItem(Sync.SEEN_KEY); // otra hoja: no borrar nada por ausencia
      s.scriptUrl = url;
      s.token = value('token');
      Sync.saveSettings(s);
      Sync.updateBadge();
      App.toast('Sincronización guardada');
      this.render(container);
    });
    on('btnPull', 'click', () => Sync.pullFromSheets());
    on('btnPushAll', 'click', async () => {
      if (!s.scriptUrl) return App.toast('Guarda primero la URL');
      if (!confirm('Se enviarán todos los registros locales a Sheets, sobrescribiendo los que tengan el mismo id. ¿Continuar?')) return;
      this.queueAll();
      App.toast(await Sync.flush() ? 'Todo enviado' : 'No se pudo enviar; se reintentará');
      this.render(container);
    });
    on('btnSaveKey', 'click', () => { s.footballApiKey = value('apiKey'); Sync.saveSettings(s); App.toast('Clave guardada'); });
    on('btnImportApi', 'click', () => FootballApi.open());
    on('btnBackup', 'click', () => Sync.exportBackup());
    on('btnRestore', 'click', () => document.getElementById('backupFile').click());
    on('backupFile', 'change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const db = Sync.parseBackup(await file.text());
        if (!confirm(`La copia tiene ${db.partidos.length} partidos. ¿Sustituir los datos actuales?`)) return;
        this.replaceData(db);
        this.queueAll();
        Sync.flush();
        App.toast('Copia restaurada');
      } catch (err) { App.toast(err.message); }
      e.target.value = '';
    });
    on('btnCsv', 'click', () => Sync.downloadCSV('partidos', App.db.partidos));
    on('btnReset', 'click', async () => {
      if (!confirm('Se sustituirán tus datos por los CSV iniciales. Se descargará antes una copia. ¿Continuar?')) return;
      try {
        const seed = await Sync.loadCSVs();
        Sync.exportBackup();
        localStorage.removeItem(Sync.QUEUE_KEY);
        this.replaceData(seed);
        App.toast('Datos iniciales restaurados');
      } catch (err) { App.toast(err.message); }
    });
  },

  replaceData(db) {
    App.db = Sync.migrate(db);
    Sync.saveLocal(App.db);
    localStorage.removeItem(Sync.SEEN_KEY);
    App.refresh();
  },

  queueAll() {
    Core.TABLES.forEach(t => App.db[t].forEach(item => Sync.enqueue(t, 'upsert', item)));
  }
};
