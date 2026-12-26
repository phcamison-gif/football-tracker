/* =========================================================
   app.js — Core, navegación, utilidades y Service Worker
   ========================================================= */
const App = {
  db: { equipos: [], jugadores: [], competiciones: [], estadios: [], partidos: [] },
  settings: {},
  currentTab: 'home',
  seasonFilter: '2026/27',

  TAB_TITLES: {
    home: 'Inicio',
    calendar: 'Calendario',
    stats: 'Estadísticas',
    database: 'Base de Datos',
    settings: 'Ajustes'
  },

  async init() {
    this.settings = Sync.loadSettings();
    this.applySettings();

    this.db = await Sync.loadInitialData();

    // Navegación inferior
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    // Botón flotante (+)
    document.getElementById('fabAddMatch').addEventListener('click', () => Matches.openForm());

    // Filtro global de temporada
    document.getElementById('seasonFilterGlobal').addEventListener('change', e => {
      this.seasonFilter = e.target.value;
      document.getElementById('activeSeasonBadge').textContent = this.seasonFilter === 'ALL' ? 'Todas' : this.seasonFilter;
      this.renderCurrentTab();
    });

    // Botón sincronizar cabecera
    document.getElementById('btnSyncNow').addEventListener('click', () => Sync.pullFromSheets());

    // Cerrar modales
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => this.closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach(bg => {
      bg.addEventListener('click', e => {
        if (e.target === bg) this.closeModal(bg.id);
      });
    });

    // Registrar Service Worker (PWA)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    this.renderCurrentTab();
  },

  applySettings() {
    const root = document.documentElement;
    root.setAttribute('data-theme', this.settings.theme);
    root.style.setProperty('--accent', this.settings.accent);
    root.style.setProperty('--accent-rgb', this.hexToRgb(this.settings.accent));
    root.style.setProperty('--glass-blur', `${this.settings.blur}px`);
    root.style.setProperty('--font-family', `'${this.settings.font}', -apple-system, BlinkMacSystemFont, sans-serif`);
    const meta = document.getElementById('metaThemeColor');
    if (meta) meta.setAttribute('content', this.settings.accent);
  },

  hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  },

  switchTab(tab) {
    this.currentTab = tab;
    document.getElementById('pageTitle').textContent = this.TAB_TITLES[tab] || 'FutbolLog';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-view').forEach(v => v.classList.toggle('active', v.id === `tab-${tab}`));
    this.renderCurrentTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  renderCurrentTab() {
    const container = document.getElementById(`tab-${this.currentTab}`);
    if (!container) return;
    if (this.currentTab === 'home') Home.render(container);
    if (this.currentTab === 'calendar') Calendar.render(container);
    if (this.currentTab === 'stats') Stats.render(container);
    if (this.currentTab === 'database') Database.render(container);
    if (this.currentTab === 'settings') Settings.render(container);
  },

  getFilteredMatches() {
    if (this.seasonFilter === 'ALL') return [...this.db.partidos];
    return this.db.partidos.filter(m => m.temporada === this.seasonFilter);
  },

  getById(table, id) {
    return (this.db[table] || []).find(item => item.id === id) || null;
  },

  generateId(prefix, list) {
    let max = 0;
    list.forEach(item => {
      const m = String(item.id || '').match(/(\d+)$/);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return `${prefix}_${String(max + 1).padStart(3, '0')}`;
  },

  getRatingColor(val) {
    if (val < 3) return '#ff3b30';
    if (val < 5) return '#ff9500';
    if (val < 7) return '#eab308';
    if (val < 8.5) return '#34c759';
    return '#007aff';
  },

  renderMatchCard(m) {
    const home = this.getById('equipos', m.local_id);
    const away = this.getById('equipos', m.visitante_id);
    const comp = this.getById('competiciones', m.competicion_id);
    const ratingColor = this.getRatingColor(Number(m.nota || 0));

    return `
      <div class="match-card" data-match-id="${m.id}">
        <div class="match-meta">
          <span>${comp?.nombre || 'Partido'}${m.ronda ? ' • ' + m.ronda : ''}</span>
          <span>${m.fecha}</span>
        </div>
        <div class="match-teams">
          <div class="team-side">
            ${home?.escudo_url ? `<img src="${home.escudo_url}" class="team-crest" alt="">` : ''}
            <span>${home?.abreviatura || home?.nombre || 'LOC'}</span>
          </div>
          <div class="match-score">${m.goles_local} - ${m.goles_visitante}</div>
          <div class="team-side away">
            <span>${away?.abreviatura || away?.nombre || 'VIS'}</span>
            ${away?.escudo_url ? `<img src="${away.escudo_url}" class="team-crest" alt="">` : ''}
          </div>
        </div>
        <div class="match-footer">
          <span>${m.modo_vision === 'estadio' ? '🏟️ Estadio' : m.modo_vision === 'multi' ? '🔀 Multi' : '📺 TV'} • ${m.porcentaje_visto || 100}%</span>
          <span class="rating-pill" style="background:${ratingColor}">${m.nota || '—'}</span>
        </div>
      </div>
    `;
  },

  bindMatchCardClicks(root) {
    root.querySelectorAll('.match-card[data-match-id]').forEach(card => {
      card.addEventListener('click', () => Matches.openDetail(card.dataset.matchId));
    });
  },

  openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
  },

  closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  },

  toast(msg) {
    const wrap = document.getElementById('toastContainer');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
