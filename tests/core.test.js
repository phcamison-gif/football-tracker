const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');

test('CSV: ida y vuelta con comas, comillas y saltos', () => {
  const rows = [{ id: 'a', t: 'Uno, "dos"\ntres' }];
  assert.deepEqual(Core.parseCSV('\uFEFF' + Core.toCSV(rows)), rows);
});

test('Fechas y temporadas', () => {
  assert.equal(Core.localISO(new Date(2027, 0, 1, 0, 30)), '2027-01-01');
  assert.equal(Core.seasonOf('2027-06-30'), '2026/27');
  assert.equal(Core.seasonOf('2027-07-01'), '2027/28');
  assert.equal(Core.formatDate('2027-01-10'), 'dom 10 ene');
});

test('Goleadores: formato antiguo y nuevo', () => {
  assert.equal(Core.parseScorers("Mbappé (12')")[0].min, "12'");
  const list = [{ name: 'Isco', min: "45+2'", side: 'L', type: 'pen', playerId: 'jug_003' }];
  assert.deepEqual(Core.parseScorers(Core.formatScorers(list)), list);
});

test('Ranking: une acentos e ignora goles en propia', () => {
  const r = Core.scorerRanking([{ goleadores: 'Mbappe|Mbappé|Ramos {L,pp,}' }], [{ id: 'j', nombre: 'Kylian Mbappé', apodo: 'Mbappé' }]);
  assert.deepEqual(r.map(x => [x.name, x.goals]), [['Mbappé', 2]]);
});

test('Escapado y URLs', () => {
  assert.equal(Core.esc('<a b="c">'), '&lt;a b=&quot;c&quot;&gt;');
  assert.equal(Core.safeUrl('javascript:alert(1)'), '');
  assert.equal(Core.safeUrl('https://x.es/a.png'), 'https://x.es/a.png');
});

const db = partidos => ({ partidos });
const ids = r => r.db.partidos.map(x => x.id).sort();

test('Fusión: conserva lo local no enviado y lo pendiente', () => {
  const r = Core.merge(db([{ id: 'nuevo' }, { id: 'edit', nota: '9', updated_at: '1' }]),
    db([{ id: 'edit', nota: '1', updated_at: '2' }, { id: 'remoto' }]),
    { pending: [{ table: 'partidos', id: 'edit' }] });
  assert.deepEqual(ids(r), ['edit', 'nuevo', 'remoto']);
  assert.equal(r.db.partidos.find(x => x.id === 'edit').nota, '9');
});

test('Fusión: aplica borrados remotos', () => {
  const local = db([{ id: 'a' }, { id: 'b', updated_at: '1' }, { id: 'c' }]);
  const r = Core.merge(local, db([]), { seen: { partidos: ['a'] }, deleted: [{ tabla: 'partidos', id: 'b', deleted_at: '2' }] });
  assert.deepEqual(ids(r), ['c']);
  assert.equal(r.summary.removed, 2);
});

test('Fusión: tabla ausente no toca nada y borrado pendiente no reaparece', () => {
  assert.deepEqual(ids(Core.merge(db([{ id: 'a' }]), {}, { seen: { partidos: ['a'] } })), ['a']);
  assert.deepEqual(ids(Core.merge(db([]), db([{ id: 'x' }]), { pending: [{ table: 'partidos', id: 'x' }] })), []);
});
