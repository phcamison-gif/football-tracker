/* =========================================================
   matches.js — Crear, editar, ver y borrar partidos
   ========================================================= */
const Matches = {
  tempScorers: [],

  openForm(existingId = null) {
    const match = existingId ? App.getById('partidos', existingId) : null;
    document.getElementById('matchModalTitle').textContent = match ? 'Editar Partido' : 'Nuevo Partido';

    // Parsear goleadores guardados ("Mbappé (12')|Isco (60')")
    this.tempScorers = [];
    if (match && match.goleadores) {
      match.goleadores.split('|').filter(Boolean).forEach(entry => {
        const m = entry.match(/^(.*?)\s*\((\d+.*?)\)$/);
        if (m) this.tempScorers.push({ name: m[1].trim(), min: m[2].trim() });
        else this.tempScorers.push({ name: entry.trim(), min: '' });
      });
    }

    const today = new Date().toISOString().split('T')[0];
    const teamOpts = sel => App.db.equipos
      .map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${e.nombre}</option>`).join('');
    const compOpts = sel => App.db.competiciones
      .map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.nombre}</option>`).join('');
    const stadOpts = sel => App.db.estadios
      .map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${s.nombre}</option>`).join('');

    const nota = match ? Number(match.nota || 5) : 7.0;

    const body = document.getElementById('matchModalBody');
    body.innerHTML = `
      <form id="matchForm">
        <div class="form-row">
          <div class="form-group">
            <label>Temporada</label>
            <select name="temporada" class="glass-select">
              <option value="2026/27" ${(match?.temporada || '2026/27') === '2026/27' ? 'selected' : ''}>2026/27</option>
              <option value="2027/28" ${match?.temporada === '2027/28' ? 'selected' : ''}>2027/28</option>
            </select>
          </div>
          <div class="form-group">
            <label>Fecha</label>
            <input type="date" name="fecha" class="glass-input" required value="${match?.fecha || today}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Hora</label>
            <input type="time" name="hora" class="glass-input" value="${match?.hora || '21:00'}" />
          </div>
          <div class="form-group">
            <label>Ronda / Jornada</label>
            <input type="text" name="ronda" class="glass-input" placeholder="J19, Fase de Liga, Final..." value="${match?.ronda || ''}" />
          </div>
        </div>

        <div class="form-group">
          <label>Competición</label>
          <div class="input-with-btn">
            <select name="competicion_id" class="glass-select" required>${compOpts(match?.competicion_id)}</select>
            <button type="button" class="icon-btn" id="quickAddComp" title="Nueva competición">+</button>
          </div>
        </div>

        <div class="form-group">
          <label>Estadio</label>
          <div class="input-with-btn">
            <select name="estadio_id" class="glass-select">${stadOpts(match?.estadio_id)}</select>
            <button type="button" class="icon-btn" id="quickAddStad" title="Nuevo estadio">+</button>
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label>Local</label>
            <div class="input-with-btn">
              <select name="local_id" class="glass-select" required>${teamOpts(match?.local_id)}</select>
              <button type="button" class="icon-btn" id="quickAddTeamL" title="Nuevo equipo">+</button>
            </div>
          </div>
          <div style="text-align:center; padding-bottom:16px; font-weight:700; color:var(--text-muted);">VS</div>
          <div class="form-group">
            <label>Visitante</label>
            <div class="input-with-btn">
              <select name="visitante_id" class="glass-select" required>${teamOpts(match?.visitante_id)}</select>
              <button type="button" class="icon-btn" id="quickAddTeamV" title="Nuevo equipo">+</button>
            </div>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>Goles Local</label>
            <input type="number" min="0" name="goles_local" class="glass-input" required value="${match?.goles_local ?? 0}" />
          </div>
          <div class="form-group">
            <label>Goles Visitante</label>
            <input type="number" min="0" name="goles_visitante" class="glass-input" required value="${match?.goles_visitante ?? 0}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>¿Dónde lo viste?</label>
            <select name="modo_vision" class="glass-select">
              <option value="estadio" ${match?.modo_vision === 'estadio' ? 'selected' : ''}>🏟️ En el estadio</option>
              <option value="tv" ${(match?.modo_vision || 'tv') === 'tv' ? 'selected' : ''}>📺 En TV</option>
              <option value="multi" ${match?.modo_vision === 'multi' ? 'selected' : ''}>🔀 Multichampions / Multi</option>
              <option value="diferido" ${match?.modo_vision === 'diferido' ? 'selected' : ''}>⏪ Diferido</option>
              <option value="resumen" ${match?.modo_vision === 'resumen' ? 'selected' : ''}>🎞️ Resumen</option>
            </select>
          </div>
          <div class="form-group">
            <label>% Visto</label>
            <input type="number" min="0" max="100" name="porcentaje_visto" class="glass-input" value="${match?.porcentaje_visto ?? 100}" />
          </div>
        </div>

        <div class="form-group">
          <label>Goleadores</label>
          <div id="scorersList"></div>
          <button type="button" class="btn btn-sm" id="btnAddScorer">+ Añadir goleador</button>
        </div>

        <div class="form-group">
          <label>Valoración personal (0.0 – 10.0)</label>
          <div class="rating-slider-wrap">
            <input type="range" min="0" max="10" step="0.1" name="nota" id="ratingSlider" class="rating-slider" value="${nota}" />
            <span id="ratingDisplay" class="rating-display" style="background:${App.getRatingColor(nota)}">${nota.toFixed(1)}</span>
          </div>
        </div>

        <div class="form-group">
          <label>Comentarios / Notas</label>
          <textarea name="comentarios" rows="2" class="glass-input" placeholder="¿Con quién lo viste? ¿Qué te pareció?">${match?.comentarios || ''}</textarea>
        </div>

        <div style="display:flex; gap:10px; margin-top:14px;">
          <button type="submit" class="btn btn-primary btn-block">${match ? 'Guardar cambios' : 'Guardar partido'}</button>
        </div>
      </form>
    `;

    this.renderScorersEditor();

    const slider = document.getElementById('ratingSlider');
    const display = document.getElementById('ratingDisplay');
    slider.addEventListener('input', () => {
      const val = Number(slider.value);
      display.textContent = val.toFixed(1);
      display.style.background = App.getRatingColor(val);
    });

    document.getElementById('btnAddScorer').addEventListener('click', () => {
      this.tempScorers.push({ name: '', min: '' });
      this.renderScorersEditor();
    });

    document.getElementById('quickAddComp').addEventListener('click', () => Database.openForm('competiciones'));
    document.getElementById('quickAddStad').addEventListener('click', () => Database.openForm('estadios'));
    document.getElementById('quickAddTeamL').addEventListener('click', () => Database.openForm('equipos'));
    document.getElementById('quickAddTeamV').addEventListener('click', () => Database.openForm('equipos'));

    document.getElementById('matchForm').addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const scorersStr = this.tempScorers
        .filter(s => s.name.trim())
        .map(s => s.min.trim() ? `${s.name.trim()} (${s.min.trim()})` : s.name.trim())
        .join('|');

      const record = {
        id: match ? match.id : App.generateId('par', App.db.partidos),
        temporada: fd.get('temporada'),
        fecha: fd.get('fecha'),
        hora: fd.get('hora'),
        competicion_id: fd.get('competicion_id'),
        ronda: fd.get('ronda').trim(),
        estadio_id: fd.get('estadio_id'),
        local_id: fd.get('local_id'),
        visitante_id: fd.get('visitante_id'),
        goles_local: fd.get('goles_local'),
        goles_visitante: fd.get('goles_visitante'),
        modo_vision: fd.get('modo_vision'),
        porcentaje_visto: fd.get('porcentaje_visto'),
        nota: Number(fd.get('nota')).toFixed(1),
        comentarios: fd.get('comentarios').trim(),
        goleadores: scorersStr,
        arbitro: match?.arbitro || ''
      };

      if (match) {
        const idx = App.db.partidos.findIndex(p => p.id === match.id);
        if (idx >= 0) App.db.partidos[idx] = record;
      } else {
        App.db.partidos.push(record);
      }

      // Actualizar competiciones jugadas por ambos clubes automáticamente
      const compName = App.getById('competiciones', record.competicion_id)?.nombre;
      if (compName) {
        [record.local_id, record.visitante_id].forEach(tid => {
          const team = App.getById('equipos', tid);
          if (team) {
            const list = (team.competiciones || '').split('|').filter(Boolean);
            if (!list.includes(compName)) {
              list.push(compName);
              team.competiciones = list.join('|');
              Sync.pushRecord('equipos', 'upsert', team);
            }
          }
        });
      }

      Sync.saveLocal(App.db);
      Sync.pushRecord('partidos', 'upsert', record);
      App.closeModal('matchModal');
      App.toast(match ? 'Partido actualizado' : 'Partido guardado');
      App.renderCurrentTab();
    });

    App.openModal('matchModal');
  },

  renderScorersEditor() {
    const wrap = document.getElementById('scorersList');
    if (!wrap) return;
    wrap.innerHTML = this.tempScorers.map((s, i) => `
      <div class="scorer-row">
        <input type="text" class="glass-input" placeholder="Nombre del jugador" value="${s.name}" data-idx="${i}" data-field="name" list="playersDatalist" />
        <input type="text" class="glass-input" placeholder="Min (45')" value="${s.min}" data-idx="${i}" data-field="min" />
        <span style="font-size:0.75rem; color:var(--text-muted);">⚽ Gol</span>
        <button type="button" class="icon-btn" data-remove="${i}" title="Quitar">✕</button>
      </div>
    `).join('') + `
      <datalist id="playersDatalist">
        ${App.db.jugadores.map(j => `<option value="${j.apodo || j.nombre}">`).join('')}
      </datalist>
    `;

    wrap.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('input', e => {
        const idx = Number(e.target.dataset.idx);
        this.tempScorers[idx][e.target.dataset.field] = e.target.value;
      });
    });
    wrap.querySelectorAll('button[data-remove]').forEach(btn => {
      btn.addEventListener('click', e => {
        this.tempScorers.splice(Number(e.currentTarget.dataset.remove), 1);
        this.renderScorersEditor();
      });
    });
  },

  openDetail(matchId) {
    const m = App.getById('partidos', matchId);
    if (!m) return;
    const home = App.getById('equipos', m.local_id);
    const away = App.getById('equipos', m.visitante_id);
    const comp = App.getById('competiciones', m.competicion_id);
    const stad = App.getById('estadios', m.estadio_id);

    const scorers = (m.goleadores || '').split('|').filter(Boolean);
    const ratingColor = App.getRatingColor(Number(m.nota || 0));

    document.getElementById('detailModalTitle').textContent = `${comp?.nombre || 'Partido'} ${m.ronda ? '• ' + m.ronda : ''}`;
    document.getElementById('detailModalBody').innerHTML = `
      <div style="text-align:center; padding:8px 0 14px;">
        <div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:10px;">
          ${m.fecha} ${m.hora ? '• ' + m.hora : ''} ${stad ? '• ' + stad.nombre : ''}
        </div>
        <div class="match-teams" style="margin-bottom:12px;">
          <div class="team-side" style="flex-direction:column; gap:6px;">
            ${home?.escudo_url ? `<img src="${home.escudo_url}" class="team-crest" style="width:44px;height:44px;" alt="">` : ''}
            <span>${home?.nombre || 'Local'}</span>
          </div>
          <div class="match-score" style="font-size:1.7rem; padding:8px 16px;">${m.goles_local} - ${m.goles_visitante}</div>
          <div class="team-side away" style="flex-direction:column; gap:6px;">
            ${away?.escudo_url ? `<img src="${away.escudo_url}" class="team-crest" style="width:44px;height:44px;" alt="">` : ''}
            <span>${away?.nombre || 'Visitante'}</span>
          </div>
        </div>
        <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
          <span class="badge-season">${m.modo_vision.toUpperCase()} (${m.porcentaje_visto || 100}%)</span>
          <span class="rating-pill" style="background:${ratingColor}; font-size:0.85rem; padding:4px 12px;">Nota: ${m.nota}</span>
        </div>
      </div>

      ${scorers.length ? `
      <div class="card" style="margin-bottom:12px;">
        <div class="card-title" style="margin-bottom:8px;">⚽ Goleadores</div>
        ${scorers.map(g => `<div style="font-size:0.88rem; padding:3px 0;">• ${g}</div>`).join('')}
      </div>` : ''}

      ${m.comentarios ? `
      <div class="card" style="margin-bottom:12px;">
        <div class="card-title" style="margin-bottom:6px;">📝 Notas</div>
        <div style="font-size:0.88rem; color:var(--text-secondary);">${m.comentarios}</div>
      </div>` : ''}

      <div style="display:flex; gap:10px; margin-top:12px;">
        <button class="btn btn-primary" style="flex:1;" id="btnEditMatch">Editar</button>
        <button class="btn btn-danger" id="btnDeleteMatch">Eliminar</button>
      </div>
    `;

    document.getElementById('btnEditMatch').addEventListener('click', () => {
      App.closeModal('detailModal');
      this.openForm(m.id);
    });
    document.getElementById('btnDeleteMatch').addEventListener('click', () => {
      if (!confirm('¿Seguro que quieres eliminar este partido?')) return;
      App.db.partidos = App.db.partidos.filter(p => p.id !== m.id);
      Sync.saveLocal(App.db);
      Sync.pushRecord('partidos', 'delete', m.id);
      App.closeModal('detailModal');
      App.toast('Partido eliminado');
      App.renderCurrentTab();
    });

    App.openModal('detailModal');
  }
};
