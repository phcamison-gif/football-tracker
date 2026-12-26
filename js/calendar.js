/* =========================================================
   calendar.js — Calendario mensual y vista agenda
   ========================================================= */
const Calendar = {
  mode: 'month', // 'month' | 'agenda'
  currentYear: 2027,
  currentMonth: 0, // Enero
  selectedDate: null,

  render(container) {
    const matches = App.getFilteredMatches();
    const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

    container.innerHTML = `
      <div class="segmented">
        <button class="seg-btn ${this.mode === 'month' ? 'active' : ''}" data-mode="month">Mes</button>
        <button class="seg-btn ${this.mode === 'agenda' ? 'active' : ''}" data-mode="agenda">Agenda</button>
      </div>
      <div id="calendarBody"></div>
    `;

    container.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.mode;
        this.render(container);
      });
    });

    const body = document.getElementById('calendarBody');
    if (this.mode === 'month') {
      this.renderMonthView(body, matches, monthNames);
    } else {
      this.renderAgendaView(body, matches);
    }
  },

  renderMonthView(body, matches, monthNames) {
    const y = this.currentYear;
    const m = this.currentMonth;
    const firstDay = new Date(y, m, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Lunes = 0
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    const byDate = {};
    matches.forEach(p => {
      if (!byDate[p.fecha]) byDate[p.fecha] = [];
      byDate[p.fecha].push(p);
    });

    let cells = ['L','M','X','J','V','S','D'].map(d => `<div class="cal-weekday">${d}</div>`).join('');
    for (let i = 0; i < startWeekday; i++) cells += `<div></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasMatch = !!byDate[iso];
      const isSelected = this.selectedDate === iso;
      cells += `
        <div class="cal-day ${hasMatch ? 'has-match' : ''} ${isSelected ? 'selected' : ''}" data-date="${iso}">
          <span>${d}</span>
          ${hasMatch ? '<span class="cal-dot"></span>' : ''}
        </div>
      `;
    }

    const dayMatches = this.selectedDate ? (byDate[this.selectedDate] || []) : [];

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <button class="icon-btn" id="calPrev">‹</button>
          <h3 class="card-title">${monthNames[m]} ${y}</h3>
          <button class="icon-btn" id="calNext">›</button>
        </div>
        <div class="cal-grid">${cells}</div>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:10px;">
          ${this.selectedDate ? `Partidos del ${this.selectedDate}` : 'Pulsa un día con punto para ver los partidos'}
        </div>
        <div id="calDayMatches">
          ${this.selectedDate
            ? (dayMatches.length ? dayMatches.map(p => App.renderMatchCard(p)).join('') : '<div class="empty-state">No hay partidos este día.</div>')
            : '<div class="empty-state">Selecciona un día del calendario.</div>'
          }
        </div>
      </div>
    `;

    document.getElementById('calPrev').addEventListener('click', () => {
      this.currentMonth--;
      if (this.currentMonth < 0) { this.currentMonth = 11; this.currentYear--; }
      this.selectedDate = null;
      this.render(document.getElementById('tab-calendar'));
    });
    document.getElementById('calNext').addEventListener('click', () => {
      this.currentMonth++;
      if (this.currentMonth > 11) { this.currentMonth = 0; this.currentYear++; }
      this.selectedDate = null;
      this.render(document.getElementById('tab-calendar'));
    });
    body.querySelectorAll('.cal-day[data-date]').forEach(el => {
      el.addEventListener('click', () => {
        this.selectedDate = el.dataset.date;
        this.render(document.getElementById('tab-calendar'));
      });
    });

    App.bindMatchCardClicks(body);
  },

  renderAgendaView(body, matches) {
    const sorted = [...matches].sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
    body.innerHTML = sorted.length
      ? sorted.map(m => App.renderMatchCard(m)).join('')
      : '<div class="card"><div class="empty-state">No hay partidos registrados.</div></div>';
    App.bindMatchCardClicks(body);
  }
};
