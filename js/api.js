/* =========================================================
   api.js — Importar partidos desde API-Football (api-sports.io)
   ========================================================= */
const FootballApi = {
  BASE: 'https://v3.football.api-sports.io',
  results: [],

  async get(path) {
    const res = await fetch(this.BASE + path, { headers: { 'x-apisports-key': App.settings.footballApiKey } });
    const data = await res.json();
    const errors = Object.values(data.errors || {});
    if (!res.ok || errors.length) throw new Error(errors.join(' ') || `HTTP ${res.status}`);
    return data.response;
  },

  open() {
    if (!App.settings.footballApiKey) return App.toast('Guarda primero tu clave de API-Football');
    Profiles.show('Importar partidos', `
      <div class="form-group"><label for="apiDate">Fecha</label><input type="date" id="apiDate" class="glass-input" value="${Core.localISO()}"></div>
      <div class="form-group"><label for="apiQuery">Filtrar por equipo o liga</label><input type="search" id="apiQuery" class="glass-input" placeholder="Real Madrid, La Liga..."></div>
      <button class="btn btn-primary btn-block" id="apiSearch">Buscar</button>
      <p class="hint">El plan gratuito suele permitir solo ayer, hoy y mañana.</p>
      <div id="apiList"></div>`);
    const list = () => {
      const q = Core.normalize(document.getElementById('apiQuery').value);
      const found = this.results.filter(f => Core.normalize(`${f.teams.home.name} ${f.teams.away.name} ${f.league.name}`).includes(q));
      document.getElementById('apiList').innerHTML = found.slice(0, 40).map(f => `
        <div class="db-row"><div class="db-row-info"><div class="db-row-title">${esc(f.teams.home.name)} - ${esc(f.teams.away.name)}</div>
          <div class="db-row-sub">${esc(f.league.name)} • ${f.goals.home === null ? 'sin jugar' : `${esc(f.goals.home)}-${esc(f.goals.away)}`}</div></div>
          <button class="btn btn-sm" data-import="${esc(f.fixture.id)}">Importar</button></div>`).join('') || '<div class="empty-state">Sin resultados</div>';
    };
    document.getElementById('apiQuery').addEventListener('input', list);
    document.getElementById('apiSearch').addEventListener('click', async () => {
      try {
        this.results = await this.get(`/fixtures?date=${document.getElementById('apiDate').value}&timezone=Europe/Madrid`);
        list();
      } catch (e) { App.toast(`API: ${e.message}`); }
    });
    document.getElementById('apiList').addEventListener('click', async e => {
      const btn = e.target.closest('[data-import]');
      if (!btn) return;
      btn.disabled = true;
      try {
        const fixture = this.results.find(f => String(f.fixture.id) === btn.dataset.import);
        let events = [], missing = false;
        if (this.finished(fixture)) {
          try { events = await this.get(`/fixtures/events?fixture=${encodeURIComponent(btn.dataset.import)}`); }
          catch (err) { console.warn(err); missing = true; }
        }
        this.import({ ...fixture, events });
        if (missing) App.toast('Importado sin goleadores: la API no los ha devuelto');
        btn.innerHTML = Icons.get('check');
      } catch (err) { btn.disabled = false; App.toast(`API: ${err.message}`); }
    });
  },

  finished(f) { return ['FT', 'AET', 'PEN'].includes(f.fixture.status.short); },

  /* Busca por nombre y, si no existe, crea el registro */
  ensure(table, prefix, name, extra = {}) {
    if (!name) return '';
    const found = App.db[table].find(x => Core.nameKey(x.nombre) === Core.nameKey(name));
    if (found) return found.id;
    const record = { id: Core.uid(prefix), nombre: name, ...extra };
    App.upsert(table, record);
    return record.id;
  },

  import(f) {
    const { fixture, league, teams, goals } = f;
    const fecha = fixture.date.slice(0, 10);
    const local_id = this.ensure('equipos', 'eq', teams.home.name, { tipo: 'Club', escudo_url: teams.home.logo });
    const visitante_id = this.ensure('equipos', 'eq', teams.away.name, { tipo: 'Club', escudo_url: teams.away.logo });
    if (App.db.partidos.some(m => m.fecha === fecha && m.local_id === local_id && m.visitante_id === visitante_id)) {
      return App.toast('Ese partido ya está registrado');
    }
    const finished = this.finished(f);
    const scorers = (f.events || []).filter(ev => ev.type === 'Goal' && ev.detail !== 'Missed Penalty' && ev.comments !== 'Penalty Shootout')
      .map(ev => ({
        name: ev.player?.name || '?',
        min: `${ev.time.elapsed}${ev.time.extra ? '+' + ev.time.extra : ''}'`,
        side: ev.team.id === teams.home.id ? 'L' : 'V',
        type: ev.detail === 'Own Goal' ? 'pp' : ev.detail === 'Penalty' ? 'pen' : '',
        playerId: Core.findPlayer(App.db.jugadores, ev.player?.name)?.id || ''
      }));
    App.upsert('partidos', {
      id: Core.uid('par'), temporada: Core.seasonOf(fecha), fecha, hora: fixture.date.slice(11, 16),
      competicion_id: this.ensure('competiciones', 'comp', league.name, { region: league.country, tipo: 'Torneo', logo_url: league.logo }),
      ronda: league.round || '',
      estadio_id: this.ensure('estadios', 'est', fixture.venue?.name, { ciudad: fixture.venue?.city || '', visitado: 'no' }),
      local_id, visitante_id,
      goles_local: finished ? String(goals.home) : '', goles_visitante: finished ? String(goals.away) : '',
      modo_vision: 'tv', porcentaje_visto: finished ? '100' : '', nota: '', comentarios: '',
      goleadores: finished ? Core.formatScorers(scorers) : '', arbitro: fixture.referee || ''
    });
    App.toast('Partido importado');
    App.refresh();
  }
};
