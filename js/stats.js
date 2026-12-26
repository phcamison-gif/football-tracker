/* =========================================================
   stats.js — Métricas, rankings, balance y gráficos
   ========================================================= */
const Stats = {
  charts: [],

  render(container) {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
    const matches = App.played();
    if (!matches.length) {
      container.innerHTML = '<div class="card"><div class="empty-state">Registra al menos un partido jugado para ver tus estadísticas.</div></div>';
      return;
    }
    const total = matches.length;
    const stadium = matches.filter(m => m.modo_vision === 'estadio').length;
    const goals = matches.reduce((s, m) => s + Core.goals(m), 0);
    const minutes = Core.minutes(matches);
    const scorers = Core.scorerRanking(matches, App.db.jugadores).slice(0, 10);
    const best = [...matches].filter(m => String(m.nota) !== '').sort((a, b) => Core.num(b.nota) - Core.num(a.nota)).slice(0, 3);
    const team = App.getById('equipos', App.settings.myTeam);
    const rec = team && Core.record(matches, team.id);

    const table = (title, groups, label) => `
      <div class="card"><div class="card-title spaced">${title}</div>
        ${groups.slice(0, 8).map(g => `<div class="db-row"><div class="db-row-title">${esc(label(g.key))}</div>
          <span class="badge-season">${g.count} PJ • ${Icons.get('estrella')} ${g.avg === null ? '—' : g.avg.toFixed(1)}</span></div>`).join('')}
      </div>`;

    container.innerHTML = `
      <div class="kpi-grid">
        ${Home.kpi('Total partidos', total, `${goals} goles vistos`)}
        ${Home.kpi('Estadio vs TV/Otros', `${stadium} / ${total - stadium}`, `${Math.round(stadium / total * 100)}% presencial`)}
        ${Home.kpi('Minutos vistos', minutes, `${(minutes / 60).toFixed(1)} horas`)}
        ${Home.kpi('Nota media', Core.average(matches)?.toFixed(1) ?? '—', 'sobre 10')}
      </div>
      ${team ? `<div class="card"><div class="card-title spaced">Balance de ${esc(team.nombre)} cuando lo ves</div>
        <div class="balance"><div><b>${rec.w}</b>Victorias</div><div><b>${rec.d}</b>Empates</div><div><b>${rec.l}</b>Derrotas</div><div><b>${rec.gf}-${rec.gc}</b>Goles</div></div></div>`
        : '<div class="card"><div class="empty-state">Elige tu equipo en Ajustes para ver su balance.</div></div>'}
      <div class="card"><div class="card-title spaced">Partidos por mes</div><div class="chart-box"><canvas id="chartByMonth" role="img" aria-label="Partidos por mes"></canvas></div></div>
      <div class="card"><div class="card-title spaced">Por competición</div><div class="chart-box"><canvas id="chartByComp" role="img" aria-label="Partidos por competición"></canvas></div></div>
      <div class="card"><div class="card-title spaced">${Icons.get('balon')} Top goleadores vistos</div>
        ${scorers.length ? scorers.map((s, i) => `
          <div class="db-row" ${s.playerId ? `role="button" tabindex="0" data-sheet="jugadores" data-id="${esc(s.playerId)}"` : ''}>
            <div class="db-row-title">${i + 1}. ${esc(s.name)}</div>
            <span class="badge-season">${s.goals} ${s.goals === 1 ? 'gol' : 'goles'}</span>
          </div>`).join('') : '<div class="empty-state">Sin goleadores registrados.</div>'}
      </div>
      ${table('Nota media por competición', Core.groupAverage(matches, m => m.competicion_id), id => App.getById('competiciones', id)?.nombre || 'Otra')}
      ${table('Nota media por equipo', Core.groupAverage(matches, m => [m.local_id, m.visitante_id]), id => App.getById('equipos', id)?.nombre || 'Otro')}
      ${table('Nota media por modo', Core.groupAverage(matches, m => m.modo_vision || 'tv'), k => Core.MODES[k] || k)}
      <div class="card"><div class="card-title spaced">${Icons.get('estrella')} Mejores partidos</div>${best.map(m => App.renderMatchCard(m)).join('')}</div>
      <button class="btn btn-primary btn-block" id="btnShare">${Icons.get('camara')} Crear resumen como imagen</button>`;

    document.getElementById('btnShare').addEventListener('click', () => this.shareImage(matches));
    this.buildCharts(matches);
  },

  buildCharts(matches) {
    if (typeof Chart === 'undefined') return;
    const style = getComputedStyle(document.documentElement);
    const text = style.getPropertyValue('--text-secondary').trim();
    const grid = style.getPropertyValue('--grid').trim();
    const accent = style.getPropertyValue('--accent').trim();

    // Orden de temporada: agosto → julio
    const order = [7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6];
    const byMonth = Array(12).fill(0);
    matches.forEach(m => { const i = parseInt(String(m.fecha).split('-')[1], 10) - 1; if (i >= 0 && i < 12) byMonth[i]++; });

    this.charts.push(new Chart(document.getElementById('chartByMonth'), {
      type: 'bar',
      data: { labels: order.map(i => Core.MONTHS[i].slice(0, 3)), datasets: [{ data: order.map(i => byMonth[i]), backgroundColor: accent, borderRadius: 8 }] },
      options: {
        responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { x: { ticks: { color: text }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: text, precision: 0 }, grid: { color: grid } } }
      }
    }));

    const comps = Core.groupAverage(matches, m => m.competicion_id || 'otra');
    const colors = ['#007aff','#34c759','#ff9500','#af52de','#ff3b30','#5ac8fa','#ffcc00','#ff2d55','#5e5ce6','#00c7be'];
    this.charts.push(new Chart(document.getElementById('chartByComp'), {
      type: 'doughnut',
      data: {
        labels: comps.map(c => App.getById('competiciones', c.key)?.nombre || 'Otra'),
        datasets: [{ data: comps.map(c => c.count), backgroundColor: comps.map((_, i) => colors[i % colors.length]), borderWidth: 0 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: text } } } }
    }));
  },

  /* Resumen anual: se dibuja en un canvas y se comparte o descarga */
  drawSummary(matches) {
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1080, 1350);
    g.addColorStop(0, '#0b1020'); g.addColorStop(1, App.settings.accent);
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    const write = (t, px, py, size, color = '#fff', weight = 700) => {
      x.fillStyle = color; x.font = `${weight} ${size}px system-ui, sans-serif`; x.fillText(t, px, py, 1080 - px - 70);
    };
    const season = App.seasonFilter === 'ALL' ? 'Todas las temporadas' : `Temporada ${App.seasonFilter}`;
    write('FutbolLog', 80, 130, 64);
    write(season, 80, 190, 36, '#cbd5ff', 400);
    const avg = Core.average(matches);
    [['Partidos', matches.length], ['Goles', matches.reduce((s, m) => s + Core.goals(m), 0)],
     ['En el estadio', matches.filter(m => m.modo_vision === 'estadio').length], ['Nota media', avg === null ? '—' : avg.toFixed(1)]]
      .forEach(([label, value], i) => {
        const px = 80 + (i % 2) * 480, py = 340 + Math.floor(i / 2) * 210;
        write(String(value), px, py, 110);
        write(label, px, py + 55, 34, '#cbd5ff', 400);
      });
    const teamName = id => App.getById('equipos', id)?.nombre || '—';
    const top = Core.groupAverage(matches, m => [m.local_id, m.visitante_id])[0];
    const scorer = Core.scorerRanking(matches, App.db.jugadores)[0];
    const best = [...matches].sort((a, b) => Core.num(b.nota) - Core.num(a.nota))[0];
    [['Equipo más visto', top ? `${teamName(top.key)} (${top.count})` : '—'],
     ['Máximo goleador visto', scorer ? `${scorer.name} (${scorer.goals})` : '—'],
     ['Mejor partido', best ? `${teamName(best.local_id)} ${best.goles_local}-${best.goles_visitante} ${teamName(best.visitante_id)}` : '—']]
      .forEach(([label, value], i) => {
        write(label, 80, 820 + i * 150, 32, '#cbd5ff', 400);
        write(value, 80, 875 + i * 150, 48);
      });
    return c;
  },

  shareImage(matches) {
    this.drawSummary(matches).toBlob(async blob => {
      const name = `futbollog-${App.seasonFilter.replace('/', '-')}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
      Sync.download(name, blob);
    });
  }
};
