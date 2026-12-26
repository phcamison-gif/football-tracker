/* =========================================================
   app.js — Núcleo, navegación, modales, avisos y Service Worker
   ========================================================= */
const esc = v => Core.esc(v);

const App = {
  db: { equipos: [], jugadores: [], competiciones: [], estadios: [], partidos: [] },
  settings: {},
  currentTab: 'home',
  seasonFilter: '',
  index: new WeakMap(),
  modalStack: [],

  TAB_TITLES: { home: 'Inicio', calendar: 'Calendario', stats: 'Estadísticas', database: 'Base de Datos', settings: 'Ajustes' },

  async init() {
    this.settings = Sync.loadSettings();
    this.applySettings();
    this.db = await Sync.loadInitialData();
    this.seasonFilter = this.settings.season || Core.seasonOf(Core.localISO());
    this.renderSeasonSelect();

    document.querySelectorAll('.tab-btn').forEach(btn =>
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab)));
    document.getElementById('fabAddMatch').addEventListener('click', () => Matches.openForm());
    document.getElementById('seasonFilterGlobal').addEventListener('change', e => {
      this.seasonFilter = this.settings.season = e.target.value;
      Sync.saveSettings(this.settings);
      this.refresh();
    });
    document.getElementById('btnSyncNow').addEventListener('click', () => Sync.pullFromSheets());

    document.querySelectorAll('[data-close-modal]').forEach(btn =>
      btn.addEventListener('click', () => this.closeModal(btn.dataset.closeModal)));
    document.querySelectorAll('.modal-backdrop').forEach(bg =>
      bg.addEventListener('click', e => { if (e.target === bg) this.closeModal(bg.id); }));
    document.addEventListener('keydown', e => this.onKey(e));

    // Tarjetas y fichas: un único manejador para toda la app
    document.addEventListener('click', e => {
      const card = e.target.closest('[data-match-id]');
      if (card) return Matches.openDetail(card.dataset.matchId);
      const sheet = e.target.closest('[data-sheet]');
      if (sheet) Profiles.open(sheet.dataset.sheet, sheet.dataset.id);
    });
    // Imágenes rotas
    document.addEventListener('error', e => {
      if (e.target.classList?.contains('team-crest')) e.target.style.visibility = 'hidden';
    }, true);
    window.addEventListener('online', () => Sync.flush());

    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

    this.refresh();
    Sync.updateBadge();
    Sync.flush();
  },

  applySettings() {
    const root = document.documentElement;
    const s = this.settings;
    const accent = /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : '#007aff';
    root.setAttribute('data-theme', s.theme);
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-rgb', this.hexToRgb(accent));
    root.style.setProperty('--glass-blur', `${Core.num(s.blur, 20)}px`);
    root.style.setProperty('--font-family', `'${s.font}', -apple-system, BlinkMacSystemFont, sans-serif`);
    document.getElementById('metaThemeColor')?.setAttribute('content', accent);
    // Solo se descarga la tipografía elegida
    let link = document.getElementById('fontLink');
    if (!link) {
      link = Object.assign(document.createElement('link'), { id: 'fontLink', rel: 'stylesheet' });
      document.head.appendChild(link);
    }
    const weights = s.font === 'Bebas Neue' ? '' : ':wght@400;700';
    const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(s.font).replace(/%20/g, '+')}${weights}&display=swap`;
    if (link.href !== href) link.href = href;
  },

  hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  },

  renderSeasonSelect() {
    const list = Core.seasons(this.db.partidos);
    if (this.seasonFilter !== 'ALL' && !list.includes(this.seasonFilter)) list.push(this.seasonFilter);
    document.getElementById('seasonFilterGlobal').innerHTML =
      `<option value="ALL">Todas</option>` + this.options(list.sort().map(s => [s, s]), this.seasonFilter);
    document.getElementById('seasonFilterGlobal').value = this.seasonFilter;
    document.getElementById('activeSeasonBadge').textContent = this.seasonFilter === 'ALL' ? 'Todas' : this.seasonFilter;
  },

  options(pairs, selected) {
    return pairs.map(([v, label]) =>
      `<option value="${esc(v)}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`).join('');
  },

  switchTab(tab) {
    this.currentTab = tab;
    document.getElementById('pageTitle').textContent = this.TAB_TITLES[tab] || 'FutbolLog';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-view').forEach(v => v.classList.toggle('active', v.id === `tab-${tab}`));
    this.refresh();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  refresh() {
    this.renderSeasonSelect();
    const view = { home: Home, calendar: Calendar, stats: Stats, database: Database, settings: Settings }[this.currentTab];
    view.render(document.getElementById(`tab-${this.currentTab}`));
  },

  getFilteredMatches() {
    return this.db.partidos.filter(m => this.seasonFilter === 'ALL' || m.temporada === this.seasonFilter);
  },

  played() { return this.getFilteredMatches().filter(m => !Core.isPending(m)); },

  getById(table, id) {
    const list = this.db[table];
    let cache = this.index.get(list);
    if (!cache || cache.size !== list.length || cache.map.get(id) !== list[cache.pos.get(id)]) {
      cache = { size: list.length, map: new Map(), pos: new Map() };
      list.forEach((x, i) => { cache.map.set(x.id, x); cache.pos.set(x.id, i); });
      this.index.set(list, cache);
    }
    return cache.map.get(id) || null;
  },

  sortByDate(list, dir = -1) {
    return [...list].sort((a, b) => dir * `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`));
  },

  /* Guardar y borrar pasan siempre por aquí */
  upsert(table, record) {
    record.updated_at = new Date().toISOString();
    const i = this.db[table].findIndex(x => x.id === record.id);
    if (i >= 0) this.db[table][i] = record; else this.db[table].push(record);
    Sync.saveLocal(this.db);
    Sync.push(table, 'upsert', record);
  },

  remove(table, id, message) {
    const item = this.getById(table, id);
    if (!item) return;
    this.db[table] = this.db[table].filter(x => x.id !== id);
    Sync.saveLocal(this.db);
    Sync.push(table, 'delete', id);
    this.refresh();
    this.toast(message, { label: 'Deshacer', run: () => { this.upsert(table, item); this.refresh(); } });
  },

  getRatingColor(val) {
    if (val < 3) return '#ff3b30';
    if (val < 5) return '#ff9500';
    if (val < 7) return '#a16207';
    if (val < 8.5) return '#248a3d';
    return '#0066d6';
  },

  crest(item, key = 'escudo_url', size = 36) {
    const url = Core.safeUrl(item?.[key]);
    return url ? `<img src="${esc(url)}" class="team-crest" style="width:${size}px;height:${size}px" alt="" loading="lazy">` : '';
  },

  mode(m) {
    const key = Core.MODES[m.modo_vision] ? m.modo_vision : 'tv';
    return `${Icons.get(key)} ${Core.MODES[key]}`;
  },

  ratingPill(m, extra = '') {
    const has = String(m.nota ?? '') !== '';
    return `<span class="rating-pill" style="background:${has ? this.getRatingColor(Core.num(m.nota)) : '#6b7280'}">${extra}${has ? esc(m.nota) : '—'}</span>`;
  },

  score(m) {
    return Core.isPending(m) ? esc(m.hora || 'vs') : `${esc(m.goles_local)} - ${esc(m.goles_visitante)}`;
  },

  renderMatchCard(m) {
    const home = this.getById('equipos', m.local_id);
    const away = this.getById('equipos', m.visitante_id);
    const comp = this.getById('competiciones', m.competicion_id);
    return `
      <div class="match-card" data-match-id="${esc(m.id)}" role="button" tabindex="0">
        <div class="match-meta">
          <span>${esc(comp?.nombre || 'Partido')}${m.ronda ? ' • ' + esc(m.ronda) : ''}</span>
          <span>${esc(Core.formatDate(m.fecha, this.seasonFilter === 'ALL'))}</span>
        </div>
        <div class="match-teams">
          <div class="team-side">${this.crest(home)}<span>${esc(home?.abreviatura || home?.nombre || 'LOC')}</span></div>
          <div class="match-score">${this.score(m)}</div>
          <div class="team-side away"><span>${esc(away?.abreviatura || away?.nombre || 'VIS')}</span>${this.crest(away)}</div>
        </div>
        <div class="match-footer">
          ${Core.isPending(m)
            ? `<span>${Icons.get('pendiente')} Pendiente</span>`
            : `<span>${this.mode(m)} • ${Core.pct(m)}%</span>${this.ratingPill(m)}`}
        </div>
      </div>`;
  },

  openModal(id) {
    const el = document.getElementById(id);
    if (el.classList.contains('hidden')) this.modalStack.push({ id, focus: document.activeElement });
    el.style.zIndex = 50 + this.modalStack.length;
    el.classList.remove('hidden');
    el.querySelector('.modal-body').scrollTop = 0;
    el.querySelector('[data-close-modal]').focus();
  },

  closeModal(id) {
    const el = document.getElementById(id);
    if (!el || el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    const i = this.modalStack.findIndex(m => m.id === id);
    if (i >= 0) this.modalStack.splice(i, 1)[0].focus?.focus?.();
  },

  onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][tabindex]')) {
      e.preventDefault();
      return e.target.click();
    }
    const top = this.modalStack.at(-1);
    if (!top) return;
    if (e.key === 'Escape') return this.closeModal(top.id);
    if (e.key === 'Tab') {
      const modal = document.getElementById(top.id);
      const items = [...modal.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter(x => !x.disabled && x.offsetParent);
      const first = items[0], last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  },

  toast(msg, action = null) {
    const wrap = document.getElementById('toastContainer');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    if (action) {
      const btn = document.createElement('button');
      btn.className = 'toast-action';
      btn.textContent = action.label;
      btn.addEventListener('click', () => { el.remove(); action.run(); });
      el.appendChild(btn);
    }
    wrap.appendChild(el);
    while (wrap.children.length > 2) wrap.firstChild.remove();
    setTimeout(() => el.remove(), action ? 7000 : 3000);
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
