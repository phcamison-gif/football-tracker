/* =========================================================
   home.js — Resumen, pendientes, buscador y filtros
   ========================================================= */
const Home = {
  PAGE: 20,
  limit: 20,
  filters: { q: '', team: '', comp: '', mode: '', min: '' },

  apply(matches) {
    const f = this.filters;
    const q = Core.normalize(f.q);
    return matches.filter(m => {
      if (f.team && m.local_id !== f.team && m.visitante_id !== f.team) return false;
      if (f.comp && m.competicion_id !== f.comp) return false;
      if (f.mode && (Core.isPending(m) || m.modo_vision !== f.mode)) return false;
      if (f.min && (String(m.nota ?? '') === '' || Core.num(m.nota) < Number(f.min))) return false;
      if (!q) return true;
      const names = [['equipos', m.local_id], ['equipos', m.visitante_id], ['competiciones', m.competicion_id], ['estadios', m.estadio_id]]
        .map(([t, id]) => App.getById(t, id)?.nombre || '');
      return Core.normalize([...names, m.ronda, m.arbitro, m.comentarios].join(' ')).includes(q);
    });
  },

  kpi(label, value, sub, cls = '') {
    return `<div class="kpi-card"><div class="kpi-label">${label}</div><div class="kpi-value ${cls}">${value}</div><div class="kpi-sub">${sub}</div></div>`;
  },

  render(container) {
    const all = App.sortByDate(App.getFilteredMatches());
    const played = all.filter(m => !Core.isPending(m));
    const pending = App.sortByDate(all.filter(m => Core.isPending(m)), 1);
    const total = played.length;
    const goals = played.reduce((s, m) => s + Core.goals(m), 0);
    const avg = Core.average(played);
    const counts = Core.groupAverage(played, m => [m.local_id, m.visitante_id]);
    const top = counts[0] ? App.getById('equipos', counts[0].key) : null;
    const opts = (table, sel, label) => `<option value="">${label}</option>` +
      App.options(App.db[table].map(x => [x.id, x.nombre]), sel);
    const f = this.filters;

    container.innerHTML = `
      <div class="kpi-grid">
        ${this.kpi('Partidos vistos', total, `${played.filter(m => m.modo_vision === 'estadio').length} en estadio`)}
        ${this.kpi('Club más visto', esc(top?.nombre || '—'), top ? `${counts[0].count} partidos` : 'Sin datos', 'small')}
        ${this.kpi('Goles totales', goals, `${total ? (goals / total).toFixed(2) : '0.00'} / partido`)}
        ${this.kpi('Nota media', avg === null ? '—' : avg.toFixed(1), 'sobre 10')}
      </div>

      ${pending.length ? `<div class="card"><h3 class="card-title spaced">${Icons.get('pendiente')} Pendientes (${pending.length})</h3>${pending.map(m => App.renderMatchCard(m)).join('')}</div>` : ''}

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Partidos</h3>
          <button class="btn btn-primary btn-sm" id="homeAddBtn">+ Añadir</button>
        </div>
        <input type="search" id="homeSearch" class="glass-input" placeholder="Buscar equipo, estadio, nota..." aria-label="Buscar" value="${esc(f.q)}">
        <details class="filters" ${f.team || f.comp || f.mode || f.min ? 'open' : ''}>
          <summary>Filtros</summary>
          <div class="form-row">
            <select class="glass-select" data-filter="team" aria-label="Equipo">${opts('equipos', f.team, 'Todos los equipos')}</select>
            <select class="glass-select" data-filter="comp" aria-label="Competición">${opts('competiciones', f.comp, 'Todas las competiciones')}</select>
            <select class="glass-select" data-filter="mode" aria-label="Modo"><option value="">Cualquier modo</option>${App.options(Object.entries(Core.MODES), f.mode)}</select>
            <select class="glass-select" data-filter="min" aria-label="Nota mínima"><option value="">Cualquier nota</option>${App.options([5, 6, 7, 8, 9].map(n => [n, `Nota ≥ ${n}`]), f.min)}</select>
          </div>
        </details>
        <div id="homeList"></div>
      </div>`;

    const list = () => {
      const filtering = Object.values(f).some(Boolean);
      const found = this.apply(filtering ? all : played);
      document.getElementById('homeList').innerHTML = found.length
        ? found.slice(0, this.limit).map(m => App.renderMatchCard(m)).join('') +
          (found.length > this.limit ? `<button class="btn btn-block" id="homeMore">Mostrar más (${found.length - this.limit})</button>` : '')
        : `<div class="empty-state">${filtering ? 'Sin resultados' : 'Todavía no hay partidos en esta temporada. Pulsa <strong>+</strong> para añadir el primero.'}</div>`;
      document.getElementById('homeMore')?.addEventListener('click', () => { this.limit += this.PAGE; list(); });
    };
    list();

    document.getElementById('homeAddBtn').addEventListener('click', () => Matches.openForm());
    const update = (key, value) => { f[key] = value; this.limit = this.PAGE; list(); };
    document.getElementById('homeSearch').addEventListener('input', e => update('q', e.target.value));
    container.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('change', () => update(el.dataset.filter, el.value)));
  }
};
