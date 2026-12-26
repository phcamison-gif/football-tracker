/* =========================================================
   home.js — Resumen principal y últimos partidos
   ========================================================= */
const Home = {
  render(container) {
    const matches = App.getFilteredMatches()
      .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));

    const total = matches.length;
    const totalGoals = matches.reduce((s, m) => s + Number(m.goles_local || 0) + Number(m.goles_visitante || 0), 0);
    const avgGoals = total ? (totalGoals / total).toFixed(2) : '0.00';
    const avgRating = total
      ? (matches.reduce((s, m) => s + Number(m.nota || 0), 0) / total).toFixed(1)
      : '—';

    // Club más visto
    const teamCounts = {};
    matches.forEach(m => {
      if (m.local_id) teamCounts[m.local_id] = (teamCounts[m.local_id] || 0) + 1;
      if (m.visitante_id) teamCounts[m.visitante_id] = (teamCounts[m.visitante_id] || 0) + 1;
    });
    const topTeamEntry = Object.entries(teamCounts).sort((a, b) => b[1] - a[1])[0];
    const topTeam = topTeamEntry ? App.getById('equipos', topTeamEntry[0]) : null;

    const latest3 = matches.slice(0, 3);

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Partidos vistos</div>
          <div class="kpi-value">${total}</div>
          <div class="kpi-sub">${matches.filter(m => m.modo_vision === 'estadio').length} en estadio</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Club más visto</div>
          <div class="kpi-value" style="font-size:1.1rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${topTeam ? topTeam.nombre : '—'}
          </div>
          <div class="kpi-sub">${topTeamEntry ? `${topTeamEntry[1]} partidos` : 'Sin datos'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Goles totales</div>
          <div class="kpi-value">${totalGoals}</div>
          <div class="kpi-sub">${avgGoals} / partido</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Nota media</div>
          <div class="kpi-value">${avgRating}</div>
          <div class="kpi-sub">sobre 10.0</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Últimos partidos registrados</h3>
          <button class="btn btn-primary btn-sm" id="homeAddBtn">+ Añadir</button>
        </div>
        <div id="homeLatestList">
          ${latest3.length
            ? latest3.map(m => App.renderMatchCard(m)).join('')
            : '<div class="empty-state">Todavía no has registrado partidos en esta temporada. Pulsa el botón <strong>+</strong> para añadir el primero.</div>'
          }
        </div>
      </div>

      ${matches.length > 3 ? `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Todos los partidos (${matches.length})</h3>
        </div>
        <input type="text" id="homeSearchInput" class="glass-input" placeholder="Buscar equipo, competición o estadio..." style="margin-bottom:10px;" />
        <div id="homeAllList">
          ${matches.map(m => App.renderMatchCard(m)).join('')}
        </div>
      </div>` : ''}
    `;

    document.getElementById('homeAddBtn')?.addEventListener('click', () => Matches.openForm());

    const searchInput = document.getElementById('homeSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', e => {
        const q = e.target.value.toLowerCase();
        const filtered = matches.filter(m => {
          const home = App.getById('equipos', m.local_id)?.nombre || '';
          const away = App.getById('equipos', m.visitante_id)?.nombre || '';
          const comp = App.getById('competiciones', m.competicion_id)?.nombre || '';
          const stad = App.getById('estadios', m.estadio_id)?.nombre || '';
          return `${home} ${away} ${comp} ${stad} ${m.ronda}`.toLowerCase().includes(q);
        });
        document.getElementById('homeAllList').innerHTML = filtered.length
          ? filtered.map(m => App.renderMatchCard(m)).join('')
          : '<div class="empty-state">Sin resultados</div>';
        App.bindMatchCardClicks(document.getElementById('homeAllList'));
      });
    }

    App.bindMatchCardClicks(container);
  }
};
