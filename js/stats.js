/* =========================================================
   stats.js — Métricas, rankings y gráficos interactivos
   ========================================================= */
const Stats = {
  charts: [],

  destroyCharts() {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
  },

  render(container) {
    this.destroyCharts();
    const matches = App.getFilteredMatches();

    if (!matches.length) {
      container.innerHTML = '<div class="card"><div class="empty-state">Registra al menos un partido para ver tus estadísticas y gráficos.</div></div>';
      return;
    }

    const total = matches.length;
    const stadiumCount = matches.filter(m => m.modo_vision === 'estadio').length;
    const tvCount = matches.filter(m => m.modo_vision !== 'estadio').length;
    const totalGoals = matches.reduce((s, m) => s + Number(m.goles_local || 0) + Number(m.goles_visitante || 0), 0);

    // Ranking goleadores
    const scorerCounts = {};
    matches.forEach(m => {
      (m.goleadores || '').split('|').filter(Boolean).forEach(entry => {
        const name = entry.replace(/\s*\(.*?\)\s*/, '').trim();
        if (name) scorerCounts[name] = (scorerCounts[name] || 0) + 1;
      });
    });
    const topScorers = Object.entries(scorerCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

    // Ranking mejores partidos por nota
    const topMatches = [...matches].sort((a, b) => Number(b.nota || 0) - Number(a.nota || 0)).slice(0, 3);

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Partidos</div>
          <div class="kpi-value">${total}</div>
          <div class="kpi-sub">${totalGoals} goles vistos</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Estadio vs TV/Otros</div>
          <div class="kpi-value">${stadiumCount} / ${tvCount}</div>
          <div class="kpi-sub">${Math.round((stadiumCount / total) * 100)}% presencial</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px;">Partidos por mes</div>
        <div class="chart-box"><canvas id="chartByMonth"></canvas></div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px;">Por competición</div>
        <div class="chart-box"><canvas id="chartByComp"></canvas></div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px;">⚽ Top goleadores vistos</div>
        ${topScorers.length
          ? topScorers.map(([name, goals], i) => `
              <div class="db-row">
                <div class="db-row-title">${i + 1}. ${name}</div>
                <span class="badge-season">${goals} ${goals === 1 ? 'gol' : 'goles'}</span>
              </div>
            `).join('')
          : '<div class="empty-state" style="padding:12px;">Sin goleadores registrados aún.</div>'
        }
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px;">⭐ Mejores partidos (por nota)</div>
        ${topMatches.map(m => App.renderMatchCard(m)).join('')}
      </div>
    `;

    App.bindMatchCardClicks(container);
    this.buildCharts(matches);
  },

  buildCharts(matches) {
    if (typeof Chart === 'undefined') return;
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim() || '#ccc';
    const accent = App.settings.accent || '#007aff';

    // Por mes
    const months = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    const byMonth = Array(12).fill(0);
    matches.forEach(m => {
      if (m.fecha) {
        const idx = parseInt(m.fecha.split('-')[1], 10) - 1;
        if (idx >= 0 && idx < 12) byMonth[idx]++;
      }
    });

    const c1 = new Chart(document.getElementById('chartByMonth'), {
      type: 'bar',
      data: {
        labels: months,
        datasets: [{
          label: 'Partidos',
          data: byMonth,
          backgroundColor: accent,
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { ticks: { color: textColor, stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.08)' } }
        }
      }
    });
    this.charts.push(c1);

    // Por competición
    const compCounts = {};
    matches.forEach(m => {
      const name = App.getById('competiciones', m.competicion_id)?.nombre || 'Otra';
      compCounts[name] = (compCounts[name] || 0) + 1;
    });

    const c2 = new Chart(document.getElementById('chartByComp'), {
      type: 'doughnut',
      data: {
        labels: Object.keys(compCounts),
        datasets: [{
          data: Object.values(compCounts),
          backgroundColor: ['#007aff', '#34c759', '#ff9500', '#af52de', '#ff3b30', '#5ac8fa'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: textColor } } }
      }
    });
    this.charts.push(c2);
  }
};
