/* =========================================================
   calendar.js — Calendario mensual y vista agenda
   ========================================================= */
const Calendar = {
  mode: 'month',
  month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  selectedDate: Core.localISO(),

  render(container) {
    const matches = App.getFilteredMatches();
    container.innerHTML = `
      <div class="segmented">
        <button class="seg-btn ${this.mode === 'month' ? 'active' : ''}" data-mode="month">Mes</button>
        <button class="seg-btn ${this.mode === 'agenda' ? 'active' : ''}" data-mode="agenda">Agenda</button>
      </div>
      <div id="calendarBody"></div>`;
    container.querySelectorAll('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
      this.mode = btn.dataset.mode;
      this.render(container);
    }));
    const body = document.getElementById('calendarBody');
    if (this.mode === 'agenda') {
      body.innerHTML = matches.length
        ? App.sortByDate(matches).map(m => App.renderMatchCard(m)).join('')
        : '<div class="card"><div class="empty-state">No hay partidos registrados.</div></div>';
      return;
    }
    this.renderMonth(container, body, matches);
  },

  renderMonth(container, body, matches) {
    const y = this.month.getFullYear(), m = this.month.getMonth();
    const start = (new Date(y, m, 1).getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const byDate = {};
    matches.forEach(p => (byDate[p.fecha] ||= []).push(p));
    const today = Core.localISO();

    let cells = ['L','M','X','J','V','S','D'].map(d => `<div class="cal-weekday">${d}</div>`).join('') + '<div></div>'.repeat(start);
    for (let d = 1; d <= days; d++) {
      const iso = Core.localISO(new Date(y, m, d));
      const n = byDate[iso]?.length || 0;
      cells += `
        <button type="button" class="cal-day ${n ? 'has-match' : ''} ${this.selectedDate === iso ? 'selected' : ''} ${iso === today ? 'today' : ''}"
          data-date="${iso}" aria-label="${Core.formatDate(iso, true)}${n ? `, ${n} partidos` : ''}">
          <span>${d}</span>${n ? `<span class="cal-dots">${'<i></i>'.repeat(Math.min(n, 3))}</span>` : ''}
        </button>`;
    }
    const list = byDate[this.selectedDate] || [];

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <button class="icon-btn" data-move="-1" aria-label="Mes anterior">${Icons.get('izquierda')}</button>
          <h3 class="card-title">${Core.MONTHS[m]} ${y} <button class="btn btn-sm" id="calToday">Hoy</button></h3>
          <button class="icon-btn" data-move="1" aria-label="Mes siguiente">${Icons.get('derecha')}</button>
        </div>
        <div class="cal-grid">${cells}</div>
      </div>
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${this.selectedDate ? Core.formatDate(this.selectedDate, true) : 'Selecciona un día'}</h3>
          ${this.selectedDate ? '<button class="btn btn-sm" id="calAdd">+ Partido</button>' : ''}
        </div>
        ${list.length ? list.map(p => App.renderMatchCard(p)).join('') : '<div class="empty-state">No hay partidos.</div>'}
      </div>`;

    body.querySelectorAll('[data-move]').forEach(btn => btn.addEventListener('click', () => {
      this.month = new Date(y, m + Number(btn.dataset.move), 1);
      this.selectedDate = null;
      this.render(container);
    }));
    document.getElementById('calToday').addEventListener('click', () => {
      this.month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      this.selectedDate = today;
      this.render(container);
    });
    document.getElementById('calAdd')?.addEventListener('click', () =>
      Matches.openForm(null, { fecha: this.selectedDate, pending: this.selectedDate > today }));
    body.querySelectorAll('[data-date]').forEach(el => el.addEventListener('click', () => {
      this.selectedDate = el.dataset.date;
      this.render(container);
    }));
  }
};
