/* Ejecuta apps-script/Code.gs contra una hoja simulada */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function fakeSheet() {
  const data = [];
  const width = () => Math.max(0, ...data.map(r => r.length));
  return {
    data,
    getLastColumn: width,
    getLastRow: () => data.length,
    deleteRow: n => data.splice(n - 1, 1),
    getDataRange() { return this.getRange(1, 1, data.length, width()); },
    getRange: (row, col, rows, cols) => ({
      getValues: () => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => data[row - 1 + i]?.[col - 1 + j] ?? '')),
      setValues: v => v.forEach((line, i) => { data[row - 1 + i] ||= []; line.forEach((x, j) => { data[row - 1 + i][col - 1 + j] = x; }); }),
      setNumberFormat() {}
    })
  };
}

function load() {
  const sheets = {};
  const env = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = fakeSheet()) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'clave' }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) }
  };
  const code = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8');
  return new Function(...Object.keys(env), `${code}; return { doGet, doPost };`)(...Object.values(env));
}

test('Script: alta, edición, borrado y token', () => {
  const api = load();
  const post = (ops, token = 'clave') => api.doPost({ postData: { contents: JSON.stringify({ token, ops }) } });
  const get = () => api.doGet({ parameter: { token: 'clave' } });
  const op = (action, nota) => ({ table: 'partidos', id: 'p1', action, at: '2026-01-01', item: nota ? { id: 'p1', nota } : null });

  assert.equal(post([], 'mala').ok, false);
  assert.equal(post([op('upsert', '7.0')]).ok, true);
  post([op('upsert', '8.0')]);
  assert.deepEqual(get().partidos, [{ id: 'p1', nota: '8.0' }]);
  post([op('delete')]);
  assert.deepEqual(get().partidos, []);
  assert.equal(get()._borrados[0].id, 'p1');
  post([op('upsert', '6.0')]);
  assert.equal(get()._borrados.length, 0);
});
