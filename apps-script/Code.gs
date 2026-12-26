/**
 * FutbolLog — API sobre Google Sheets.
 * 1. En la hoja: Extensiones > Apps Script y pega este archivo.
 * 2. Configuración del proyecto > Propiedades del script: añade TOKEN = una clave larga.
 * 3. Implementar > Aplicación web. Ejecutar como: tú. Acceso: cualquier usuario.
 * 4. Copia la URL /exec y la misma clave en Ajustes de la app.
 * Cada tabla es una pestaña (equipos, jugadores, ...) con cabecera en la fila 1.
 */
var TABLES = ['equipos', 'jugadores', 'competiciones', 'estadios', 'partidos'];

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function authorized_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty('TOKEN');
  return !!expected && token === expected;
}

function sheet_(name, columns) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var width = sh.getLastColumn();
  var headers = width ? sh.getRange(1, 1, 1, width).getValues()[0].map(String) : [];
  var missing = columns.filter(function (c) { return headers.indexOf(c) === -1; });
  if (missing.length) {
    sh.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]);
    headers = headers.concat(missing);
  }
  return { sheet: sh, headers: headers };
}

function cell_(value, header) {
  if (Object.prototype.toString.call(value) !== '[object Date]') return String(value);
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var format = header === 'hora' ? 'HH:mm' : header.indexOf('_at') > -1 ? "yyyy-MM-dd'T'HH:mm:ss" : 'yyyy-MM-dd';
  return Utilities.formatDate(value, tz, format);
}

function rows_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh || sh.getLastColumn() === 0) return null; // la app conserva su copia
  var values = sh.getDataRange().getValues();
  var headers = values.shift().map(String);
  return values
    .map(function (row) {
      var o = {};
      headers.forEach(function (h, i) { o[h] = cell_(row[i], h); });
      return o;
    })
    .filter(function (o) { return o.id; });
}

function doGet(e) {
  if (!authorized_(e.parameter.token)) return json_({ ok: false, error: 'Token incorrecto' });
  var out = { ok: true, _borrados: rows_('_borrados') || [] };
  TABLES.forEach(function (t) {
    var rows = rows_(t);
    if (rows) out[t] = rows;
  });
  return json_(out);
}

function findRow_(table, id) {
  var col = table.headers.indexOf('id') + 1;
  var last = table.sheet.getLastRow();
  if (last < 2) return 0;
  var ids = table.sheet.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  return 0;
}

function write_(table, row, item) {
  var width = table.headers.length;
  var old = row <= table.sheet.getLastRow() ? table.sheet.getRange(row, 1, 1, width).getValues()[0] : [];
  var values = table.headers.map(function (h, i) {
    return item[h] !== undefined ? String(item[h]) : (old[i] !== undefined ? old[i] : '');
  });
  var range = table.sheet.getRange(row, 1, 1, width);
  range.setNumberFormat('@'); // texto plano: sin conversiones ni fórmulas
  range.setValues([values]);
}

function unmark_(tombs, tabla, id) {
  var values = tombs.sheet.getDataRange().getValues();
  var t = tombs.headers.indexOf('tabla'), i = tombs.headers.indexOf('id');
  for (var r = values.length - 1; r > 0; r--) {
    if (values[r][t] === tabla && String(values[r][i]) === id) tombs.sheet.deleteRow(r + 1);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents);
    if (!authorized_(body.token)) return json_({ ok: false, error: 'Token incorrecto' });
    var tombs = sheet_('_borrados', ['tabla', 'id', 'deleted_at']);
    body.ops.forEach(function (op) {
      if (TABLES.indexOf(op.table) === -1 || !/^[\w-]+$/.test(op.id)) return;
      var table = sheet_(op.table, op.item ? Object.keys(op.item) : ['id']);
      var row = findRow_(table, op.id);
      unmark_(tombs, op.table, op.id);
      if (op.action === 'delete') {
        if (row) table.sheet.deleteRow(row);
        write_(tombs, tombs.sheet.getLastRow() + 1, { tabla: op.table, id: op.id, deleted_at: op.at });
      } else {
        write_(table, row || table.sheet.getLastRow() + 1, op.item);
      }
    });
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
