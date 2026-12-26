/* =========================================================
   matches.js — Crear, editar, ver y borrar partidos
   ========================================================= */
const Matches = {
  tempScorers: [],
  editing: null,

  SELECTS: {
    competicion_id: 'competiciones', estadio_id: 'estadios', local_id: 'equipos', visitante_id: 'equipos'
  },

  fill(name, selected) {
    const table = this.SELECTS[name];
    const empty = name === 'estadio_id' ? '— Sin especificar —' : '— Elige —';
    const list = [...App.db[table]].sort((a, b) => a.nombre.localeCompare(b.nombre));
    const sel = document.querySelector(`#matchForm [name="${name}"]`);
    sel.innerHTML = `<option value="">${empty}</option>` + App.options(list.map(x => [x.id, x.nombre]), selected);
  },

  /* Estadio habitual del local: el de su ficha o el último usado */
  homeStadium(teamId) {
    const team = App.getById('equipos', teamId);
    if (team?.estadio_id) return team.estadio_id;
    return App.sortByDate(App.db.partidos).find(m => m.local_id === teamId && m.estadio_id)?.estadio_id || '';
  },

  openForm(existingId = null, preset = {}) {
    const match = existingId ? App.getById('partidos', existingId) : null;
    this.editing = match;
    const last = App.settings.last || {};
    const v = {
      fecha: Core.localISO(), hora: '21:00', competicion_id: last.competicion_id, modo_vision: last.modo_vision || 'tv',
      porcentaje_visto: 100, nota: 7, goles_local: 0, goles_visitante: 0, ...preset, ...(match || {})
    };
    const pending = match ? Core.isPending(match) : !!preset.pending;
    this.tempScorers = Core.parseScorers(v.goleadores);
    const nota = Core.num(v.nota, 7);

    document.getElementById('matchModalTitle').textContent = match ? 'Editar Partido' : 'Nuevo Partido';
    const input = (name, label, type, extra = '') => `
      <div class="form-group"><label for="f_${name}">${label}</label>
        <input id="f_${name}" type="${type}" name="${name}" class="glass-input" value="${esc(v[name])}" ${extra}></div>`;
    const picker = (name, label, table, extra = '') => `
      <div class="form-group"><label for="f_${name}">${label}</label>
        <div class="input-with-btn">
          <select id="f_${name}" name="${name}" class="glass-select" ${extra}></select>
          <button type="button" class="icon-btn" data-quick="${table}" data-for="${name}" aria-label="Crear: ${label}">+</button>
        </div></div>`;

    document.getElementById('matchModalBody').innerHTML = `
      <form id="matchForm">
        ${input('fecha', 'Fecha', 'date', 'required')}
        <div class="form-row">
          ${input('hora', 'Hora', 'time')}
          ${input('ronda', 'Ronda / Jornada', 'text', 'placeholder="J19, Final..."')}
        </div>
        ${picker('competicion_id', 'Competición', 'competiciones', 'required')}
        ${picker('local_id', 'Local', 'equipos', 'required')}
        ${picker('visitante_id', 'Visitante', 'equipos', 'required')}
        ${picker('estadio_id', 'Estadio', 'estadios')}
        <label class="check"><input type="checkbox" name="pending" ${pending ? 'checked' : ''}> ${Icons.get('pendiente')} Partido pendiente (sin jugar o sin ver)</label>
        <div id="playedFields">
          <div class="form-row">
            ${input('goles_local', 'Goles local', 'number', 'min="0" step="1"')}
            ${input('goles_visitante', 'Goles visitante', 'number', 'min="0" step="1"')}
          </div>
          <div class="form-row">
            <div class="form-group"><label for="f_modo">¿Dónde lo viste?</label>
              <select id="f_modo" name="modo_vision" class="glass-select">${App.options(Object.entries(Core.MODES), v.modo_vision)}</select></div>
            ${input('porcentaje_visto', '% visto', 'number', 'min="0" max="100"')}
          </div>
          <div class="form-group"><label>Goleadores</label>
            <div id="scorersList"></div>
            <div id="scorerWarnings" class="warning" role="status"></div>
            <button type="button" class="btn btn-sm" id="btnAddScorer">+ Añadir gol</button>
          </div>
          <div class="form-group"><label for="ratingSlider">Valoración (0 – 10)</label>
            <div class="rating-slider-wrap">
              <input type="range" min="0" max="10" step="0.1" name="nota" id="ratingSlider" class="rating-slider" value="${nota}">
              <span id="ratingDisplay" class="rating-display" style="background:${App.getRatingColor(nota)}">${nota.toFixed(1)}</span>
            </div>
          </div>
        </div>
        ${input('arbitro', 'Árbitro', 'text')}
        <div class="form-group"><label for="f_com">Comentarios</label>
          <textarea id="f_com" name="comentarios" rows="3" class="glass-input" placeholder="¿Con quién lo viste? ¿Qué te pareció?">${esc(v.comentarios)}</textarea></div>
        <button type="submit" class="btn btn-primary btn-block">${match ? 'Guardar cambios' : 'Guardar partido'}</button>
      </form>`;

    const form = document.getElementById('matchForm');
    Object.keys(this.SELECTS).forEach(name => this.fill(name, v[name]));
    this.renderScorersEditor();

    const togglePending = () => { document.getElementById('playedFields').hidden = form.pending.checked; };
    form.pending.addEventListener('change', togglePending);
    togglePending();

    form.local_id.addEventListener('change', () => {
      const stadium = this.homeStadium(form.local_id.value);
      if (stadium) form.estadio_id.value = stadium;
    });
    ['goles_local', 'goles_visitante'].forEach(n => form[n].addEventListener('input', () => this.checkScorers()));

    const slider = document.getElementById('ratingSlider');
    slider.addEventListener('input', () => {
      const display = document.getElementById('ratingDisplay');
      display.textContent = Number(slider.value).toFixed(1);
      display.style.background = App.getRatingColor(Number(slider.value));
    });
    document.getElementById('btnAddScorer').addEventListener('click', () => {
      this.tempScorers.push({ name: '', min: '', side: '', type: '', playerId: '' });
      this.renderScorersEditor();
    });
    // Alta rápida: el nuevo registro queda seleccionado
    form.querySelectorAll('[data-quick]').forEach(btn => btn.addEventListener('click', () => {
      Database.openForm(btn.dataset.quick, null, record => {
        Object.entries(this.SELECTS).filter(([, t]) => t === btn.dataset.quick).forEach(([name]) =>
          this.fill(name, name === btn.dataset.for ? record.id : form[name].value));
      });
    }));
    form.addEventListener('submit', e => { e.preventDefault(); this.save(form); });
    App.openModal('matchModal');
  },

  save(form) {
    const fd = new FormData(form);
    const get = n => String(fd.get(n) ?? '').trim();
    const pending = form.pending.checked;
    if (get('local_id') === get('visitante_id')) return App.toast('El local y el visitante no pueden ser el mismo equipo');
    if (!pending && (get('goles_local') === '' || get('goles_visitante') === '')) return App.toast('Indica el marcador o márcalo como pendiente');

    this.tempScorers.forEach(s => { s.playerId = Core.findPlayer(App.db.jugadores, s.name)?.id || ''; });
    const match = this.editing;
    const record = {
      ...(match || {}),
      id: match?.id || Core.uid('par'),
      temporada: Core.seasonOf(get('fecha')),
      goles_local: pending ? '' : get('goles_local'),
      goles_visitante: pending ? '' : get('goles_visitante'),
      modo_vision: get('modo_vision'),
      porcentaje_visto: pending ? '' : String(Core.pct({ porcentaje_visto: get('porcentaje_visto') })),
      nota: pending ? '' : Core.num(get('nota')).toFixed(1),
      goleadores: pending ? '' : Core.formatScorers(this.tempScorers)
    };
    ['fecha','hora','competicion_id','ronda','estadio_id','local_id','visitante_id','arbitro','comentarios']
      .forEach(k => { record[k] = get(k); });
    App.upsert('partidos', record);

    // Efectos sobre la base de datos
    const comp = App.getById('competiciones', record.competicion_id)?.nombre;
    [record.local_id, record.visitante_id].forEach(id => {
      const team = App.getById('equipos', id);
      const list = String(team?.competiciones || '').split('|').filter(Boolean);
      if (team && comp && !list.includes(comp)) App.upsert('equipos', { ...team, competiciones: [...list, comp].join('|') });
    });
    const stadium = App.getById('estadios', record.estadio_id);
    if (!pending && record.modo_vision === 'estadio' && stadium && stadium.visitado !== 'si') {
      App.upsert('estadios', { ...stadium, visitado: 'si' });
    }

    App.settings.last = { competicion_id: record.competicion_id, modo_vision: record.modo_vision };
    Sync.saveSettings(App.settings);
    App.closeModal('matchModal');
    App.toast(match ? 'Partido actualizado' : 'Partido guardado');
    App.refresh();
  },

  renderScorersEditor() {
    const wrap = document.getElementById('scorersList');
    if (!wrap) return;
    wrap.innerHTML = this.tempScorers.map((s, i) => `
      <div class="scorer-row" data-idx="${i}">
        <input class="glass-input scorer-name" placeholder="Jugador" aria-label="Jugador" value="${esc(s.name)}" data-field="name" list="playersDatalist">
        <input class="glass-input" placeholder="Min" aria-label="Minuto" value="${esc(s.min)}" data-field="min">
        <select class="glass-select" aria-label="Equipo" data-field="side">${App.options([['', 'Equipo'], ['L', 'Local'], ['V', 'Visit.']], s.side)}</select>
        <select class="glass-select" aria-label="Tipo de gol" data-field="type">${App.options([['', 'Gol'], ['pen', 'Penalti'], ['pp', 'En propia']], s.type)}</select>
        <button type="button" class="icon-btn" data-remove="${i}" aria-label="Quitar gol">${Icons.get('cerrar')}</button>
      </div>`).join('') +
      `<datalist id="playersDatalist">${App.db.jugadores.map(j => `<option value="${esc(j.apodo || j.nombre)}">`).join('')}</datalist>`;

    wrap.querySelectorAll('[data-field]').forEach(el => el.addEventListener('input', () => {
      this.tempScorers[el.closest('[data-idx]').dataset.idx][el.dataset.field] = el.value;
      this.checkScorers();
    }));
    wrap.querySelectorAll('[data-remove]').forEach(btn => btn.addEventListener('click', () => {
      this.tempScorers.splice(Number(btn.dataset.remove), 1);
      this.renderScorersEditor();
    }));
    this.checkScorers();
  },

  checkScorers() {
    const form = document.getElementById('matchForm');
    document.getElementById('scorerWarnings').textContent =
      Core.scorerWarnings(this.tempScorers, Core.num(form.goles_local.value), Core.num(form.goles_visitante.value)).join(' ');
  },

  openDetail(matchId) {
    const m = App.getById('partidos', matchId);
    if (!m) return;
    const home = App.getById('equipos', m.local_id);
    const away = App.getById('equipos', m.visitante_id);
    const comp = App.getById('competiciones', m.competicion_id);
    const stad = App.getById('estadios', m.estadio_id);
    const pending = Core.isPending(m);
    const side = (team, label) => `
      <button type="button" class="team-side link-btn column" ${team ? `data-sheet="equipos" data-id="${esc(team.id)}"` : ''}>
        ${App.crest(team, 'escudo_url', 64)}<span>${esc(team?.nombre || label)}</span></button>`;
    const scorers = Core.parseScorers(m.goleadores).map(s => {
      const tags = [s.side === 'L' ? home?.abreviatura : s.side === 'V' ? away?.abreviatura : '', { pen: 'penalti', pp: 'en propia' }[s.type]].filter(Boolean).join(', ');
      const name = s.playerId && App.getById('jugadores', s.playerId)
        ? `<button type="button" class="link-btn" data-sheet="jugadores" data-id="${esc(s.playerId)}">${esc(s.name)}</button>` : esc(s.name);
      return `<div class="line">• ${name}${s.min ? ' ' + esc(s.min) : ''}${tags ? ` <small>(${esc(tags)})</small>` : ''}</div>`;
    });
    const card = (title, html) => `<div class="card"><div class="card-title spaced">${title}</div>${html}</div>`;

    document.getElementById('detailModalTitle').textContent = `${comp?.nombre || 'Partido'} ${m.ronda ? '• ' + m.ronda : ''}`;
    document.getElementById('detailModalBody').innerHTML = `
      <div class="detail-head">
        <div class="detail-date">${esc(Core.formatDate(m.fecha, true))} ${m.hora ? '• ' + esc(m.hora) : ''}
          ${stad ? `• <button type="button" class="link-btn" data-sheet="estadios" data-id="${esc(stad.id)}">${esc(stad.nombre)}</button>` : ''}</div>
        <div class="match-teams">${side(home, 'Local')}<div class="match-score big">${pending ? 'vs' : App.score(m)}</div>${side(away, 'Visitante')}</div>
        <div class="chips">
          ${pending ? `<span class="badge-season">${Icons.get('pendiente')} Pendiente</span>`
            : `<span class="badge-season">${App.mode(m)} (${Core.pct(m)}%)</span>${App.ratingPill(m, 'Nota: ')}`}
        </div>
      </div>
      ${scorers.length ? card(`${Icons.get('balon')} Goleadores`, scorers.join('')) : ''}
      ${m.arbitro ? card(`${Icons.get('tarjeta')} Árbitro`, `<div class="line">${esc(m.arbitro)}</div>`) : ''}
      ${m.comentarios ? card(`${Icons.get('nota')} Notas`, `<div class="line pre">${esc(m.comentarios)}</div>`) : ''}
      <div class="btn-row">
        <button class="btn btn-primary grow" id="btnEditMatch">${pending ? 'Completar / editar' : 'Editar'}</button>
        <button class="btn btn-danger" id="btnDeleteMatch">Eliminar</button>
      </div>`;

    document.getElementById('btnEditMatch').addEventListener('click', () => {
      App.closeModal('detailModal');
      this.openForm(m.id);
    });
    document.getElementById('btnDeleteMatch').addEventListener('click', () => {
      App.closeModal('detailModal');
      App.remove('partidos', m.id, 'Partido eliminado');
    });
    App.openModal('detailModal');
  }
};
