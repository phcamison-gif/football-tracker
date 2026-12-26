/* =========================================================
   settings.js — Tema claro/oscuro, acento, blur, 40 fuentes y Sync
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

    container.innerHTML = `
      <div class="card">
        <div class="card-title" style="margin-bottom:12px;">Apariencia Glassmorphism</div>

        <div class="form-group">
          <label>Tema</label>
          <div class="segmented" style="margin-bottom:0;">
            <button class="seg-btn ${s.theme === 'dark' ? 'active' : ''}" data-theme-set="dark">Oscuro</button>
            <button class="seg-btn ${s.theme === 'light' ? 'active' : ''}" data-theme-set="light">Claro</button>
          </div>
        </div>

        <div class="form-group" style="margin-top:12px;">
          <label>Color de acento</label>
          <div class="swatch-row">
            ${this.SWATCHES.map(hex =>
              `<button class="swatch ${s.accent === hex ? 'active' : ''}" style="background:${hex}" data-color="${hex}" aria-label="${hex}"></button>`
            ).join('')}
            <input type="color" id="customAccentColor" value="${s.accent}" style="width:32px;height:32px;border:none;background:none;cursor:pointer;" />
          </div>
        </div>

        <div class="form-group">
          <label>Intensidad del desenfoque (Blur): <strong id="blurVal">${s.blur}px</strong></label>
          <input type="range" min="4" max="36" step="1" id="blurSlider" value="${s.blur}" style="width:100%;" />
        </div>

        <div class="form-group">
          <label>Tipografía (40 fuentes disponibles)</label>
          <select id="fontSelect" class="glass-select">
            ${this.FONTS.map(f => `<option value="${f}" ${s.font === f ? 'selected' : ''} style="font-family:'${f}'">${f}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:12px;">Sincronización con Google Sheets</div>
        <div class="form-group">
          <label>URL de Google Apps Script</label>
          <input type="url" id="scriptUrlInput" class="glass-input" placeholder="https://script.google.com/macros/s/.../exec" value="${s.scriptUrl || ''}" />
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-primary" style="flex:1;" id="btnSaveScriptUrl">Guardar URL</button>
          <button class="btn" id="btnPullSheets">Traer datos</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:12px;">Copia de seguridad</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-sm" id="btnExportAllCsv">Exportar partidos.csv</button>
          <button class="btn btn-danger btn-sm" id="btnResetLocal">Restaurar desde CSV iniciales</button>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-theme-set]').forEach(btn => {
      btn.addEventListener('click', () => {
        s.theme = btn.dataset.themeSet;
        this.saveAndApply();
        this.render(container);
      });
    });

    container.querySelectorAll('[data-color]').forEach(sw => {
      sw.addEventListener('click', () => {
        s.accent = sw.dataset.color;
        this.saveAndApply();
        this.render(container);
      });
    });

    document.getElementById('customAccentColor').addEventListener('input', e => {
      s.accent = e.target.value;
      this.saveAndApply();
    });

    document.getElementById('blurSlider').addEventListener('input', e => {
      s.blur = Number(e.target.value);
      document.getElementById('blurVal').textContent = `${s.blur}px`;
      this.saveAndApply();
    });

    document.getElementById('fontSelect').addEventListener('change', e => {
      s.font = e.target.value;
      this.saveAndApply();
    });

    document.getElementById('btnSaveScriptUrl').addEventListener('click', () => {
      s.scriptUrl = document.getElementById('scriptUrlInput').value.trim();
      Sync.saveSettings(s);
      App.toast('URL de sincronización guardada');
    });

    document.getElementById('btnPullSheets').addEventListener('click', () => Sync.pullFromSheets());

    document.getElementById('btnExportAllCsv').addEventListener('click', () => {
      Sync.downloadCSV('partidos', App.db.partidos);
    });

    document.getElementById('btnResetLocal').addEventListener('click', async () => {
      if (!confirm('Se recargarán los datos desde los archivos CSV iniciales del repositorio. ¿Continuar?')) return;
      localStorage.removeItem(Sync.STORAGE_KEY);
      App.db = await Sync.loadInitialData();
      App.toast('Datos restaurados desde CSV');
      App.renderCurrentTab();
    });
  },

  saveAndApply() {
    Sync.saveSettings(App.settings);
    App.applySettings();
  }
};
