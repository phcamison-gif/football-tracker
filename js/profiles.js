/* =========================================================
   profiles.js — Fichas de equipo, jugador y estadio, y mapa
   ========================================================= */
const Profiles = {
  leaflet: null,

  show(title, html) {
    if (this.leaflet) { this.leaflet.remove(); this.leaflet = null; }
    document.getElementById('profileModalTitle').textContent = title;
    document.getElementById('profileModalBody').innerHTML = html;
    App.openModal('profileModal');
  },

  matchList(matches) {
    return matches.length
      ? App.sortByDate(matches).slice(0, 15).map(m => App.renderMatchCard(m)).join('')
      : '<div class="empty-state">Sin partidos registrados.</div>';
  },

  open(table, id) {
    const item = App.getById(table, id);
    if (!item) return;
    const all = App.db.partidos;
    let matches = [], head = '', extra = '';
    const avg = list => Core.average(list.filter(m => !Core.isPending(m)))?.toFixed(1) ?? '—';

    if (table === 'equipos') {
      matches = all.filter(m => m.local_id === id || m.visitante_id === id);
      const r = Core.record(matches, id);
      head = `${App.crest(item, 'escudo_url', 88)}<div>${esc([item.ciudad, item.pais].filter(Boolean).join(', '))}</div>`;
      const squad = App.db.jugadores.filter(j => j.equipo_id === id);
      extra = `<div class="balance"><div><b>${r.w}</b>V</div><div><b>${r.d}</b>E</div><div><b>${r.l}</b>D</div><div><b>${r.gf}-${r.gc}</b>Goles</div></div>
        ${squad.length ? `<div class="chips">${squad.map(j => `<button class="btn btn-sm" data-sheet="jugadores" data-id="${esc(j.id)}">${esc(j.apodo || j.nombre)}</button>`).join('')}</div>` : ''}`;
    } else if (table === 'jugadores') {
      const scored = all.filter(m => Core.parseScorers(m.goleadores).some(s => s.type !== 'pp' && (s.playerId === id || (!s.playerId && Core.findPlayer([item], s.name)))));
      matches = scored;
      const goals = Core.scorerRanking(scored, App.db.jugadores).find(s => s.playerId === id)?.goals || 0;
      const team = App.getById('equipos', item.equipo_id);
      head = `<div>${esc([item.posicion, item.dorsal ? '#' + item.dorsal : '', item.nacionalidad].filter(Boolean).join(' • '))}</div>
        <div>${esc(team?.nombre || 'Sin equipo')}</div>`;
      extra = `<div class="chips"><span class="badge-season">${goals} goles vistos</span></div><div class="card-title spaced">Partidos en los que le viste marcar</div>`;
    } else if (table === 'estadios') {
      matches = all.filter(m => m.estadio_id === id);
      const inPerson = matches.filter(m => m.modo_vision === 'estadio' && !Core.isPending(m)).length;
      head = `<div>${esc([item.ciudad, item.pais].filter(Boolean).join(', '))}</div><div>${item.capacidad ? esc(item.capacidad) + ' espectadores' : ''}</div>`;
      extra = `<div class="chips"><span class="badge-season">${item.visitado === 'si' ? `${Icons.get('check')} Visitado` : 'Sin visitar'}</span><span class="badge-season">${inPerson} partidos en persona</span></div>`;
    } else return;

    this.show(item.nombre, `<div class="detail-head">${head}<div class="chips"><span class="badge-season">${matches.length} partidos • ${Icons.get('estrella')} ${avg(matches)}</span></div></div>${extra}${this.matchList(matches)}`);
  },

  map() {
    const located = App.db.estadios.filter(s => Core.num(s.lat, null) !== null && Core.num(s.lon, null) !== null);
    this.show('Mapa de estadios', `
      <div id="stadiumMap"></div>
      <p class="hint">Verde: visitado. Gris: sin visitar. El mapa base necesita conexión.
      ${located.length < App.db.estadios.length ? `${App.db.estadios.length - located.length} estadio(s) sin coordenadas: añádelas al editarlos.` : ''}</p>`);
    if (typeof L === 'undefined') return;
    this.leaflet = L.map('stadiumMap').setView([40.2, -3.7], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(this.leaflet);
    const points = located.map(s => {
      const point = [Core.num(s.lat), Core.num(s.lon)];
      L.circleMarker(point, { radius: 9, weight: 2, color: '#fff', fillOpacity: 1, fillColor: s.visitado === 'si' ? '#248a3d' : '#6b7280' })
        .bindPopup(esc(s.nombre)).addTo(this.leaflet);
      return point;
    });
    setTimeout(() => {
      if (!this.leaflet) return;
      this.leaflet.invalidateSize();
      if (points.length) this.leaflet.fitBounds(points, { padding: [30, 30], maxZoom: 12 });
    }, 300);
  }
};
