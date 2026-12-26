/* =========================================================
   database.js — CRUD de Equipos, Jugadores, Competiciones y Estadios
   ========================================================= */
const Database = {
  activeTable: 'equipos',
  query: '',

  SCHEMAS: {
    equipos: {
      label: 'Equipos', singular: 'equipo', prefix: 'eq',
      fields: [
        { key: 'nombre', label: 'Nombre', required: true },
        { key: 'abreviatura', label: 'Abreviatura (3 letras)' },
        { key: 'pais', label: 'País' },
        { key: 'ciudad', label: 'Ciudad' },
        { key: 'tipo', label: 'Tipo', type: 'select', options: ['Club', 'Seleccion'] },
        { key: 'color_primario', label: 'Color primario', type: 'color', default: '#007aff' },
        { key: 'color_secundario', label: 'Color secundario', type: 'color', default: '#ffffff' },
        { key: 'escudo_url', label: 'URL del escudo (PNG/SVG)' },
        { key: 'estadio_id', label: 'Estadio habitual', type: 'ref', table: 'estadios' },
        { key: 'competiciones', label: 'Competiciones (separadas por |)' }
      ]
    },
    jugadores: {
      label: 'Jugadores', singular: 'jugador', prefix: 'jug',
      fields: [
        { key: 'nombre', label: 'Nombre completo', required: true },
        { key: 'apodo', label: 'Nombre deportivo' },
        { key: 'nacionalidad', label: 'Nacionalidad' },
        { key: 'posicion', label: 'Posición', type: 'select', options: ['POR', 'DEF', 'MED', 'DEL'] },
        { key: 'dorsal', label: 'Dorsal', type: 'number' },
        { key: 'equipo_id', label: 'Equipo actual', type: 'ref', table: 'equipos' },
        { key: 'fecha_nac', label: 'Fecha de nacimiento', type: 'date' }
      ]
    },
    competiciones: {
      label: 'Competiciones', singular: 'competición', prefix: 'comp',
      fields: [
        { key: 'nombre', label: 'Nombre', required: true },
        { key: 'region', label: 'País / Región' },
        { key: 'tipo', label: 'Tipo', type: 'select', options: ['Liga', 'Copa', 'Torneo'] },
        { key: 'logo_url', label: 'URL del logo (PNG/SVG)' }
      ]
    },
    estadios: {
      label: 'Estadios', singular: 'estadio', prefix: 'est',
      fields: [
        { key: 'nombre', label: 'Nombre', required: true },
        { key: 'ciudad', label: 'Ciudad' },
        { key: 'pais', label: 'País' },
        { key: 'capacidad', label: 'Capacidad', type: 'number' },
        { key: 'visitado', label: '¿Visitado en persona?', type: 'select', options: ['no', 'si'] },
        { key: 'lat', label: 'Latitud (para el mapa)', type: 'number', step: 'any' },
        { key: 'lon', label: 'Longitud (para el mapa)', type: 'number', step: 'any' }
      ]
    }
  },

  render(container) {
    const schema = this.SCHEMAS[this.activeTable];
    const items = App.db[this.activeTable];
    container.innerHTML = `
      <div class="segmented">
        ${Object.entries(this.SCHEMAS).map(([key, s]) =>
          `<button class="seg-btn ${this.activeTable === key ? 'active' : ''}" data-table="${key}">${s.label}</button>`).join('')}
      </div>
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${schema.label} (${items.length})</h3>
          <div class="btn-row tight">
            ${this.activeTable === 'estadios' ? '<button class="btn btn-sm" id="dbMap">Mapa</button>' : ''}
            <button class="btn btn-sm" id="dbExportCsv">CSV</button>
            <button class="btn btn-primary btn-sm" id="dbAddItem">+ Añadir</button>
          </div>
        </div>
        <input type="search" id="dbSearch" class="glass-input spaced" placeholder="Buscar..." aria-label="Buscar" value="${esc(this.query)}">
        <div id="dbList"></div>
      </div>`;

    const list = () => {
      const q = Core.normalize(this.query);
      const found = items.filter(x => Core.normalize(`${x.nombre} ${x.apodo || ''}`).includes(q))
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      document.getElementById('dbList').innerHTML = found.length
        ? found.map(x => this.renderRow(this.activeTable, x)).join('')
        : '<div class="empty-state">No hay registros.</div>';
    };
    list();

    container.querySelectorAll('[data-table]').forEach(btn => btn.addEventListener('click', () => {
      this.activeTable = btn.dataset.table;
      this.query = '';
      this.render(container);
    }));
    document.getElementById('dbSearch').addEventListener('input', e => { this.query = e.target.value; list(); });
    document.getElementById('dbAddItem').addEventListener('click', () => this.openForm(this.activeTable));
    document.getElementById('dbExportCsv').addEventListener('click', () => Sync.downloadCSV(this.activeTable, items));
    document.getElementById('dbMap')?.addEventListener('click', () => Profiles.map());
    document.getElementById('dbList').addEventListener('click', e => {
      const edit = e.target.closest('[data-edit-id]');
      if (edit) return this.openForm(this.activeTable, edit.dataset.editId);
      const del = e.target.closest('[data-del-id]');
      if (!del) return;
      const uses = Core.usage(App.db, this.activeTable, del.dataset.delId);
      if (uses) return App.toast(`No se puede eliminar: lo usan ${uses} registro(s)`);
      App.remove(this.activeTable, del.dataset.delId, 'Registro eliminado');
    });
  },

  renderRow(table, item) {
    let thumb = '', sub = [];
    if (table === 'equipos') {
      thumb = App.crest(item, 'escudo_url', 44);
      sub = [item.pais, item.tipo || 'Club', String(item.competiciones || '').replace(/\|/g, ', ')];
    } else if (table === 'jugadores') {
      sub = [`${item.posicion || ''} #${item.dorsal || '-'}`, App.getById('equipos', item.equipo_id)?.nombre || 'Sin equipo'];
    } else if (table === 'competiciones') {
      thumb = App.crest(item, 'logo_url', 42);
      sub = [item.region, item.tipo];
    } else {
      sub = [[item.ciudad, item.pais].filter(Boolean).join(', '), item.capacidad ? `${item.capacidad} esp.` : '', item.visitado === 'si' ? 'Visitado' : ''];
    }
    const open = table === 'competiciones' ? '' : `role="button" tabindex="0" data-sheet="${table}" data-id="${esc(item.id)}"`;
    return `
      <div class="db-row">
        <div class="db-row-main" ${open}>
          ${thumb}
          <div class="db-row-info">
            <div class="db-row-title">${esc(item.nombre || item.id)}</div>
            <div class="db-row-sub">${esc(sub.filter(Boolean).join(' • '))}</div>
          </div>
        </div>
        <div class="db-row-actions">
          <button class="btn btn-sm" data-edit-id="${esc(item.id)}">Editar</button>
          <button class="btn btn-danger btn-sm" data-del-id="${esc(item.id)}" aria-label="Eliminar">${Icons.get('cerrar')}</button>
        </div>
      </div>`;
  },

  openForm(table, existingId = null, onSave = null) {
    const schema = this.SCHEMAS[table];
    const item = existingId ? App.getById(table, existingId) : null;
    document.getElementById('dbModalTitle').textContent = item ? `Editar ${schema.singular}` : `Nuevo en ${schema.label}`;

    const fields = schema.fields.map(f => {
      const val = item ? (item[f.key] ?? '') : (f.default ?? '');
      const id = `db_${f.key}`;
      let control;
      if (f.type === 'select') {
        control = `<select id="${id}" name="${f.key}" class="glass-select">${App.options(f.options.map(o => [o, o]), val)}</select>`;
      } else if (f.type === 'ref') {
        control = `<select id="${id}" name="${f.key}" class="glass-select"><option value="">— Ninguno —</option>${App.options(App.db[f.table].map(x => [x.id, x.nombre]), val)}</select>`;
      } else {
        control = `<input id="${id}" type="${f.type || 'text'}" ${f.step ? `step="${f.step}"` : ''} name="${f.key}" class="glass-input" value="${esc(val)}" ${f.required ? 'required' : ''}>`;
      }
      return `<div class="form-group"><label for="${id}">${f.label}</label>${control}</div>`;
    }).join('');

    document.getElementById('dbModalBody').innerHTML = `
      <form id="dbItemForm">${fields}
        <button type="submit" class="btn btn-primary btn-block">${item ? 'Guardar cambios' : 'Añadir'}</button>
      </form>`;

    document.getElementById('dbItemForm').addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const record = { ...(item || {}), id: item?.id || Core.uid(schema.prefix) };
      schema.fields.forEach(f => { record[f.key] = String(fd.get(f.key) || '').trim(); });
      if (!record.nombre) return App.toast('El nombre es obligatorio');
      App.upsert(table, record);
      App.closeModal('dbModal');
      App.toast(item ? 'Registro actualizado' : 'Registro añadido');
      if (onSave) onSave(record);
      App.refresh();
    });
    App.openModal('dbModal');
  }
};
