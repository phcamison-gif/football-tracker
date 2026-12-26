/* =========================================================
   database.js — CRUD completo de Equipos, Jugadores, Competiciones y Estadios
   ========================================================= */
const Database = {
  activeTable: 'equipos',

  SCHEMAS: {
    equipos: {
      label: 'Equipos',
      prefix: 'eq',
      fields: [
        { key: 'nombre', label: 'Nombre', required: true },
        { key: 'abreviatura', label: 'Abreviatura (3 letras)' },
        { key: 'pais', label: 'País' },
        { key: 'ciudad', label: 'Ciudad' },
        { key: 'tipo', label: 'Tipo', type: 'select', options: ['Club', 'Seleccion'] },
        { key: 'color_primario', label: 'Color primario', type: 'color', default: '#007aff' },
        { key: 'color_secundario', label: 'Color secundario', type: 'color', default: '#ffffff' },
        { key: 'escudo_url', label: 'URL del escudo (PNG/SVG)' },
        { key: 'competiciones', label: 'Competiciones (separadas por |)' }
      ]
    },
    jugadores: {
      label: 'Jugadores',
      prefix: 'jug',
      fields: [
        { key: 'nombre', label: 'Nombre completo', required: true },
        { key: 'apodo', label: 'Apodo / Nombre deportivo' },
        { key: 'nacionalidad', label: 'Nacionalidad' },
        { key: 'posicion', label: 'Posición', type: 'select', options: ['POR', 'DEF', 'MED', 'DEL'] },
        { key: 'dorsal', label: 'Dorsal', type: 'number' },
        { key: 'equipo_id', label: 'Equipo actual', type: 'team_select' },
        { key: 'fecha_nac', label: 'Fecha de nacimiento', type: 'date' }
      ]
    },
    competiciones: {
      label: 'Competiciones',
      prefix: 'comp',
      fields: [
        { key: 'nombre', label: 'Nombre', required: true },
        { key: 'region', label: 'País / Región' },
        { key: 'tipo', label: 'Tipo', type: 'select', options: ['Liga', 'Copa', 'Torneo'] },
        { key: 'logo_url', label: 'URL del logo (PNG/SVG)' }
      ]
    },
    estadios: {
      label: 'Estadios',
      prefix: 'est',
      fields: [
        { key: 'nombre', label: 'Nombre', required: true },
        { key: 'ciudad', label: 'Ciudad' },
        { key: 'pais', label: 'País' },
        { key: 'capacidad', label: 'Capacidad', type: 'number' },
        { key: 'visitado', label: '¿Visitado en persona?', type: 'select', options: ['si', 'no'] }
      ]
    }
  },

  render(container) {
    const schema = this.SCHEMAS[this.activeTable];
    const items = App.db[this.activeTable] || [];

    container.innerHTML = `
      <div class="segmented">
        ${Object.entries(this.SCHEMAS).map(([key, s]) =>
          `<button class="seg-btn ${this.activeTable === key ? 'active' : ''}" data-table="${key}">${s.label}</button>`
        ).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${schema.label} (${items.length})</h3>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" id="dbExportCsv" title="Descargar CSV">CSV</button>
            <button class="btn btn-primary btn-sm" id="dbAddItem">+ Añadir</button>
          </div>
        </div>
        <div id="dbList">
          ${items.length ? items.map(item => this.renderRow(this.activeTable, item)).join('') : '<div class="empty-state">No hay registros todavía.</div>'}
        </div>
      </div>
    `;

    container.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTable = btn.dataset.table;
        this.render(container);
      });
    });

    document.getElementById('dbAddItem').addEventListener('click', () => this.openForm(this.activeTable));
    document.getElementById('dbExportCsv').addEventListener('click', () => Sync.downloadCSV(this.activeTable, items));

    container.querySelectorAll('[data-edit-id]').forEach(btn => {
      btn.addEventListener('click', () => this.openForm(this.activeTable, btn.dataset.editId));
    });
    container.querySelectorAll('[data-del-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!confirm('¿Eliminar este registro de la base de datos?')) return;
        const id = btn.dataset.delId;
        App.db[this.activeTable] = App.db[this.activeTable].filter(x => x.id !== id);
        Sync.saveLocal(App.db);
        Sync.pushRecord(this.activeTable, 'delete', id);
        App.toast('Registro eliminado');
        this.render(container);
      });
    });
  },

  renderRow(table, item) {
    let thumb = '';
    let sub = '';

    if (table === 'equipos') {
      thumb = item.escudo_url ? `<img src="${item.escudo_url}" class="team-crest" style="width:30px;height:30px;" alt="">` : '';
      sub = `${item.pais || ''} • ${item.tipo || 'Club'}${item.competiciones ? ' • ' + item.competiciones.replace(/\|/g, ', ') : ''}`;
    } else if (table === 'jugadores') {
      const team = App.getById('equipos', item.equipo_id);
      sub = `${item.posicion || ''} #${item.dorsal || '-'} • ${team?.nombre || 'Sin equipo'}`;
    } else if (table === 'competiciones') {
      thumb = item.logo_url ? `<img src="${item.logo_url}" class="team-crest" style="width:28px;height:28px;" alt="">` : '';
      sub = `${item.region || ''} • ${item.tipo || ''}`;
    } else if (table === 'estadios') {
      sub = `${item.ciudad || ''}, ${item.pais || ''} • ${item.capacidad ? item.capacidad + ' esp.' : ''} ${item.visitado === 'si' ? '• ✅ Visitado' : ''}`;
    }

    return `
      <div class="db-row">
        <div class="db-row-main">
          ${thumb}
          <div class="db-row-info">
            <div class="db-row-title">${item.nombre || item.id}</div>
            <div class="db-row-sub">${sub}</div>
          </div>
        </div>
        <div class="db-row-actions">
          <button class="btn btn-sm" data-edit-id="${item.id}">Editar</button>
          <button class="btn btn-danger btn-sm" data-del-id="${item.id}">✕</button>
        </div>
      </div>
    `;
  },

  openForm(table, existingId = null) {
    const schema = this.SCHEMAS[table];
    const item = existingId ? App.getById(table, existingId) : null;

    document.getElementById('dbModalTitle').textContent = item ? `Editar ${schema.label.slice(0, -1)}` : `Nuevo en ${schema.label}`;

    const fieldsHtml = schema.fields.map(f => {
      const val = item ? (item[f.key] ?? '') : (f.default ?? '');
      if (f.type === 'select') {
        return `
          <div class="form-group">
            <label>${f.label}</label>
            <select name="${f.key}" class="glass-select">
              ${f.options.map(o => `<option value="${o}" ${val === o ? 'selected' : ''}>${o}</option>`).join('')}
            </select>
          </div>`;
      }
      if (f.type === 'team_select') {
        return `
          <div class="form-group">
            <label>${f.label}</label>
            <select name="${f.key}" class="glass-select">
              <option value="">— Ninguno —</option>
              ${App.db.equipos.map(e => `<option value="${e.id}" ${val === e.id ? 'selected' : ''}>${e.nombre}</option>`).join('')}
            </select>
          </div>`;
      }
      return `
        <div class="form-group">
          <label>${f.label}</label>
          <input type="${f.type || 'text'}" name="${f.key}" class="glass-input" value="${val}" ${f.required ? 'required' : ''} />
        </div>`;
    }).join('');

    document.getElementById('dbModalBody').innerHTML = `
      <form id="dbItemForm">
        ${fieldsHtml}
        <button type="submit" class="btn btn-primary btn-block" style="margin-top:8px;">
          ${item ? 'Guardar cambios' : 'Añadir a la base de datos'}
        </button>
      </form>
    `;

    document.getElementById('dbItemForm').addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const record = { id: item ? item.id : App.generateId(schema.prefix, App.db[table]) };
      schema.fields.forEach(f => {
        record[f.key] = (fd.get(f.key) || '').toString().trim();
      });

      if (item) {
        const idx = App.db[table].findIndex(x => x.id === item.id);
        if (idx >= 0) App.db[table][idx] = record;
      } else {
        App.db[table].push(record);
      }

      Sync.saveLocal(App.db);
      Sync.pushRecord(table, 'upsert', record);
      App.closeModal('dbModal');
      App.toast(item ? 'Registro actualizado' : 'Registro añadido');
      App.renderCurrentTab();
    });

    App.openModal('dbModal');
  }
};
