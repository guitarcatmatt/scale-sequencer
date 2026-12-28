// Open tests.html in a browser to run these.
const T = window.Theory;

const base = { tuning: 'Standard', layout: 'position', lowString: 0, highString: 5, edits: [] };
const byString = notes => {
  const out = [[], [], [], [], [], []];
  notes.forEach(n => out[n.string].push(n.fret));
  return out;
};

test('A minor pentatonic at fret 5 is the familiar box', () => {
  const { notes } = T.buildFingering({ ...base, root: 'A', scale: 'Minor pentatonic', fret: 5 });
  assert.deepEqual(byString(notes), [[5, 8], [5, 7], [5, 7], [5, 7], [5, 8], [5, 8]]);
});

test('G major, 3 notes per string from fret 3', () => {
  const { notes } = T.buildFingering({ ...base, root: 'G', scale: 'Major (Ionian)', layout: '3', fret: 3 });
  assert.deepEqual(byString(notes), [[3, 5, 7], [3, 5, 7], [4, 5, 7], [4, 5, 7], [5, 7, 8], [5, 7, 8]]);
});

test('one position never skips or repeats a scale note, in any key, scale or tuning', () => {
  for (const tuning of Object.keys(T.TUNINGS)) for (const root of T.ROOTS) for (const scale of Object.keys(T.SCALES)) {
    const highString = T.TUNINGS[tuning].length - 1;
    const { notes } = T.buildFingering({ ...base, tuning, highString, root, scale, fret: 5 });
    const map = T.scaleMap(root, scale);
    const expected = [];
    for (let m = notes[0].midi; m <= notes.at(-1).midi; m++) if (map.has(m % 12)) expected.push(m);
    assert.deepEqual(notes.map(n => n.midi), expected, `${tuning} ${root} ${scale}`);
  }
});

test('notes are spelled for the key', () => {
  const names = (r, s) => [...T.scaleMap(r, s).values()].map(n => n.name).join(' ');
  assert.equal(names('F', 'Major (Ionian)'), 'F G A Bb C D E');
  assert.equal(names('E', 'Harmonic minor'), 'E F# G A B C D#');
  assert.equal(names('C', 'Blues'), 'C Eb F Gb G Bb');
});

test('sequences move through the scale', () => {
  assert.deepEqual(T.buildCells(5, [1, 2, 3], 1, 'up'), [[0, 1, 2], [1, 2, 3], [2, 3, 4]]);
  assert.deepEqual(T.buildCells(4, [1, 3], 1, 'down'), [[3, 1], [2, 0]]);
  assert.deepEqual(T.buildCells(4, [1, 2, 3], 1, 'up', true), [[0, 1, 2], [3, 2, 1]]);
  assert.deepEqual(T.buildCells(3, [1], 1, 'both').flat(), [0, 1, 2, 1, 0]);
  assert.deepEqual(T.buildCells(3, [1, 2, 3, 4], 1, 'up'), []);
});

test('patterns parse, and bad ones are refused', () => {
  assert.deepEqual(T.parsePattern('1324'), [1, 3, 2, 4]);
  assert.deepEqual(T.parsePattern('1, 3 2'), [1, 3, 2]);
  for (const bad of ['', 'abc', '0 1', '1.5', '1 99']) assert.equal(T.parsePattern(bad), null);
});

test('stepping through orders visits all of them, then wraps', () => {
  const seen = new Set();
  let p = [1, 2, 3, 4];
  for (let i = 0; i < 24; i++) { seen.add(p.join('')); p = T.permute(p, 1); }
  assert.equal(seen.size, 24);
  assert.deepEqual(p, [1, 2, 3, 4]);
  assert.deepEqual(T.permute(T.permute([2, 1, 3], 1), -1), [2, 1, 3]);
});

test('notes added and removed by hand are respected', () => {
  const { notes } = T.buildFingering({ ...base, root: 'A', scale: 'Minor pentatonic', fret: 5, edits: ['0:5', '0:6'] });
  assert.deepEqual(byString(notes)[0], [6, 8]);
});

test('tab rows line up', () => {
  const { notes } = T.buildFingering({ ...base, root: 'A', scale: 'Minor pentatonic', fret: 9 });
  const text = T.tabText(T.layoutTab(notes, 'Standard', 4, 4, 80));
  const rows = text.split('\n').filter(l => l.includes('|'));
  assert.equal(new Set(rows.map(r => r.length)).size, 1);
});

test('C major in groups: up by 2nds, 3rds and 4ths, over one octave', () => {
  const { notes } = T.buildFingering({ ...base, root: 'C', scale: 'Major (Ionian)', fret: 7, range: '1' });
  const groups = (pattern, shift) => T.buildCells(notes.length, pattern, shift, 'up')
    .map(c => c.map(i => notes[i].name).join('')).join(' ');
  assert.equal(notes.map(n => n.name).join(''), 'CDEFGABC');
  assert.equal(groups([1, 2, 3, 4], 1), 'CDEF DEFG EFGA FGAB GABC');
  assert.equal(groups([1, 2, 3, 4], 2), 'CDEF EFGA GABC');
  assert.equal(groups([1, 2, 3, 4], 3), 'CDEF FGAB');
  assert.equal(groups([1, 3, 2, 4], 1), 'CEDF DFEG EGFA FAGB GBAC');
});

// Published fret charts, string by string from low E.
const shapesOf = (system, root, scale, tuning = 'Standard') => T.systemShapes(system, { root, scale, tuning });
const frets = s => byString(s.notes).map(x => x.join(' ')).join(' | ');
const shape = (list, id, min) => frets(list.find(s => s.id === id && s.min === min));

test('CAGED: G major matches the published shapes', () => {
  const g = shapesOf('caged', 'G', 'Major (Ionian)');
  assert.equal(shape(g, 'E', 2), '2 3 5 | 2 3 5 | 2 4 5 | 2 4 5 | 3 5 | 2 3 5');
  assert.equal(shape(g, 'D', 4), '5 7 8 | 5 7 | 4 5 7 | 4 5 7 | 5 7 8 | 5 7 8');
  assert.equal(shape(g, 'C', 7), '7 8 10 | 7 9 10 | 7 9 10 | 7 9 | 7 8 10 | 7 8 10');
  assert.equal(shape(g, 'A', 9), '10 12 | 9 10 12 | 9 10 12 | 9 11 12 | 10 12 13 | 10 12');
  assert.equal(shape(g, 'G', 11), '12 14 15 | 12 14 15 | 12 14 | 11 12 14 | 12 13 15 | 12 14 15');
});

test('CAGED: A minor pentatonic and blues give the familiar boxes', () => {
  const p = shapesOf('caged', 'A', 'Minor pentatonic');
  assert.equal(shape(p, 'E', 5), '5 8 | 5 7 | 5 7 | 5 7 | 5 8 | 5 8');
  assert.equal(shape(p, 'D', 7), '8 10 | 7 10 | 7 10 | 7 9 | 8 10 | 8 10');
  assert.equal(shape(shapesOf('caged', 'A', 'Blues'), 'E', 5), '5 8 | 5 6 7 | 5 7 | 5 7 8 | 5 8 | 5 8');
});

test('Berklee: Leavitt types 1 to 4 in second position', () => {
  const at = (root, id, min) => shape(shapesOf('berklee', root, 'Major (Ionian)'), id, min);
  assert.equal(at('C', '4', 1), '1 3 5 | 2 3 5 | 2 3 5 | 2 4 5 | 3 5 | 1 3 5');
  assert.equal(at('F', '1', 1), '1 3 5 | 1 3 5 | 2 3 5 | 2 3 5 | 3 5 | 1 3 5');
  assert.equal(at('G', '7', 2), '2 3 5 | 2 3 5 | 2 4 5 | 2 4 5 | 3 5 | 2 3 5');
  assert.equal(at('D', '3', 2), '2 3 5 | 2 4 5 | 2 4 5 | 2 4 | 2 3 5 | 2 3 5');
  assert.equal(at('A', '6', 2), '2 4 5 | 2 4 5 | 2 4 6 | 2 4 | 2 3 5 | 2 4 5');
});

test('3NPS: G major pattern 1', () => {
  assert.equal(shape(shapesOf('3nps', 'G', 'Major (Ionian)'), '1', 3), '3 5 7 | 3 5 7 | 4 5 7 | 4 5 7 | 5 7 8 | 5 7 8');
});

test('every system, key and scale: all shapes present, no wrong, skipped or repeated notes', () => {
  for (const tuning of ['Standard', '7-string', 'Bass (4-string)', 'Half step down']) for (const system of T.SYSTEMS) for (const root of T.ROOTS) for (const scale of Object.keys(T.SCALES)) {
    if (T.systemProblem(system, scale, tuning)) continue;
    const list = shapesOf(system, root, scale, tuning);
    const map = T.scaleMap(root, scale);
    const label = `${tuning} ${system} ${root} ${scale}`;
    assert.equal(new Set(list.map(s => s.id)).size, system === 'caged' ? 5 : map.size, label);
    for (const s of list) {
      const got = s.notes.map(n => n.midi);
      const want = [];
      for (let m = got[0]; m <= got.at(-1); m++) if (map.has(m % 12)) want.push(m);
      assert.deepEqual(got, want, `${label} ${s.id}`);
      if (system !== '3nps' && s.max - s.min > 6) throw new Error(`${label} ${s.id} spans ${s.max - s.min + 1} frets`);
    }
  }
});

test('systems are refused where they make no sense', () => {
  assert.equal(T.systemProblem('caged', 'Whole tone', 'Standard'), 'not for this scale');
  assert.equal(T.systemProblem('berklee', 'Minor pentatonic', 'Standard'), 'not for this scale');
  assert.equal(T.systemProblem('caged', 'Dorian', 'DADGAD'), 'needs standard tuning');
  assert.equal(T.systemProblem('3nps', 'Blues', 'Standard'), 'not for this scale');
  assert.equal(T.systemProblem('3nps', 'Dorian', 'DADGAD'), '');
});

test('same movement, different start', () => {
  const same = (p, shift) => T.sameMovement(p, shift).map(c => c.join('')).join(' ');
  assert.equal(same([1, 2, 1], 1), '121 212 123');
  assert.equal(same([1, 2, 4], 1), '124 131 312');
  assert.equal(same([1, 2, 5], 1), '125 141 412');
  assert.equal(same([1, 2, 6], 1), '126 151 512');
  assert.equal(same([1, 2, 7], 1), '127 161 612');
  assert.equal(same([1, 2, 8], 1), '128 171 712');
  assert.equal(same([3, 1, 2], 1), '124 131 312');
});

test('matching sequences really are one line, started later', () => {
  const line = (p, shift) => [0, 1, 2, 3, 4, 5].flatMap(g => p.map(n => n + g * shift));
  for (const p of [[1, 2, 4], [1, 3, 2, 4], [1, 5, 3], [2, 1, 4, 3, 6]]) for (const shift of [1, 2, 3]) {
    const all = T.sameMovement(p, shift);
    const whole = line(all[0], shift);
    all.forEach((cell, k) => {
      const n = p.length * 4;
      assert.deepEqual(T.normalize(whole.slice(k, k + n)), T.normalize(line(cell, shift).slice(0, n)), `${p} ${shift}`);
    });
  }
});

test('CAGED E shape: rising groups start on the root, falling ones use every note', () => {
  const o = { ...base, root: 'C', scale: 'Major (Ionian)', layout: 'caged', shape: 'E', fret: 7, range: 'all' };
  const groups = (more, direction) => {
    const { notes, start } = T.buildFingering({ ...o, ...more });
    return T.buildCells(notes.length, [1, 2, 3, 4], 1, direction, false, start).map(c => c.map(i => notes[i].name).join(''));
  };
  assert.equal(T.buildFingering(o).notes[0].name, 'B');
  assert.equal(groups({}, 'up')[0], 'CDEF');
  assert.equal(groups({}, 'down').at(-1), 'EDCB');
  assert.equal(groups({ edits: ['0:5'] }, 'up')[0], 'ABCD');
  assert.equal(groups({ shape: 'D', fret: 9 }, 'up')[0], 'DEFG');
});

test('the starting pattern of each system has its root on the lowest string, in every key and scale', () => {
  const start = { caged: 'E', '3nps': '1', berklee: '1' };
  for (const system of T.SYSTEMS) for (const root of T.ROOTS) for (const scale of Object.keys(T.SCALES)) {
    if (T.systemProblem(system, scale, 'Standard')) continue;
    const list = shapesOf(system, root, scale).filter(s => s.id === start[system]);
    const map = T.scaleMap(root, scale);
    assert.equal(list.length > 0, true, `${system} ${root} ${scale}`);
    for (const s of list) {
      const low = s.notes.filter(n => n.string === 0).map(n => T.describe(n.midi, root, map).degree);
      assert.equal(low.includes('1'), true, `${system} ${root} ${scale}`);
      if (system !== 'caged') assert.equal(low[0], '1', `${system} ${root} ${scale}`);
    }
  }
});

test('key signatures', () => {
  const k = (r, s) => T.keySignature(r, s);
  assert.equal(k('C', 'Major (Ionian)'), 0);
  assert.equal(k('F#', 'Major (Ionian)'), 6);
  assert.equal(k('Gb', 'Major (Ionian)'), -6);
  assert.equal(k('D', 'Dorian'), 0);
  assert.equal(k('A', 'Mixolydian'), 2);
  assert.equal(k('A', 'Harmonic minor'), 0);
  assert.equal(k('E', 'Blues'), 1);
  assert.equal(k('Bb', 'Major pentatonic'), -2);
  assert.equal(k('G#', 'Major (Ionian)'), 0);
});

test('notes land on the right line, with accidentals only where needed', () => {
  const at = (root, scale, list, perBar = 16) => T.staffNotes(
    list.map(midi => ({ midi, ...T.describe(midi, root, T.scaleMap(root, scale)) })), T.keySignature(root, scale), perBar);
  // Guitar low E is written on E3, middle C (string 2, fret 1) on C5.
  assert.deepEqual(at('C', 'Major (Ionian)', [40, 60]).map(n => n.step), [23, 35]);
  // B sharp and C flat belong to the octave of their letter.
  assert.deepEqual(at('C#', 'Major (Ionian)', [60, 61]).map(n => n.step), [34, 35]);
  assert.deepEqual(at('Gb', 'Major (Ionian)', [59, 58]).map(n => n.step), [35, 34]);
  assert.deepEqual(at('G', 'Major (Ionian)', [54, 55]).map(n => n.sign), [null, null]);
  // G sharp in A harmonic minor: marked once per bar.
  assert.deepEqual(at('A', 'Harmonic minor', [56, 57, 56, 56], 3).map(n => n.sign), [1, null, null, 1]);
  // A natural after a sharp in the same bar.
  assert.deepEqual(at('E', 'Minor pentatonic', [54, 55, 53]).map(n => n.sign), [null, null, 0]);
});

test('a link brings back the same sequence', () => {
  const first = {
    root: 'F#', scale: 'Diminished (half-whole)', pattern: '1 3 2 4', shift: 2, direction: 'both', alternate: true,
    tempo: 132, perBeat: 6, tuning: 'Drop D', layout: 'position', shape: '', fret: 0, lowString: 1, highString: 4,
    range: 'root', edits: ['1:0', '3:12'],
  };
  assert.deepEqual(T.fromLink(`#${T.toLink(first)}`), first);
  assert.equal(/^[\w.=&-]+$/.test(T.toLink(first)), true);
  // Every key, scale, tuning and fingering has its own spelling.
  for (const root of T.ROOTS) assert.equal(T.fromLink(T.toLink({ ...first, root })).root, root);
  for (const scale of Object.keys(T.SCALES)) assert.equal(T.fromLink(T.toLink({ ...first, scale })).scale, scale);
  for (const tuning of Object.keys(T.TUNINGS)) {
    assert.equal(T.fromLink(T.toLink({ ...first, tuning, lowString: 0, highString: 3, edits: [] })).tuning, tuning);
  }
  for (const layout of [...T.SYSTEMS, 'position', '2', '3', '4']) {
    assert.equal(T.fromLink(T.toLink({ ...first, layout, shape: 'E' })).layout, layout);
  }
});

test('damaged links are refused', () => {
  const good = T.toLink({
    root: 'C', scale: 'Major (Ionian)', pattern: '12', shift: 1, direction: 'up', alternate: false, tempo: 80, perBeat: 1,
    tuning: 'Standard', layout: 'caged', shape: 'E', fret: 7, lowString: 0, highString: 5, range: 'all', edits: [],
  });
  assert.equal(T.fromLink(good) !== null, true);
  for (const bad of ['', 'seq=1-2', good.slice(0, 60), good.replace('key=C', 'key=H'), good.replace('tempo=80', 'tempo=9999'),
    good.replace(/seq=[\d-]+/, 'seq=1-99'), good.replace('shape=E', 'shape=<b>'), good.replace('to=5', 'to=6'), `${good}&notes=9.1`]) {
    assert.equal(T.fromLink(bad), null);
  }
});
