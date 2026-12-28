// Music logic only: no page code here, so it can be tested on its own.
(function (global) {
  const MAX_FRET = 24;
  const SYSTEMS = ['caged', '3nps', 'berklee'];
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NATURAL = [0, 2, 4, 5, 7, 9, 11];
  const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const CHROMATIC = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

  const ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'Bb', 'B'];

  // To add a scale, add a line: name, then its degrees.
  const SCALES = {
    'Major (Ionian)': '1 2 3 4 5 6 7',
    'Dorian': '1 2 b3 4 5 6 b7',
    'Phrygian': '1 b2 b3 4 5 b6 b7',
    'Lydian': '1 2 3 #4 5 6 7',
    'Mixolydian': '1 2 3 4 5 6 b7',
    'Natural minor (Aeolian)': '1 2 b3 4 5 b6 b7',
    'Locrian': '1 b2 b3 4 b5 b6 b7',
    'Major pentatonic': '1 2 3 5 6',
    'Minor pentatonic': '1 b3 4 5 b7',
    'Blues': '1 b3 4 b5 5 b7',
    'Major blues': '1 2 b3 3 5 6',
    'Harmonic minor': '1 2 b3 4 5 b6 7',
    'Melodic minor': '1 2 b3 4 5 6 7',
    'Phrygian dominant': '1 b2 3 4 5 b6 b7',
    'Lydian dominant': '1 2 3 #4 5 6 b7',
    'Altered': '1 b2 b3 b4 b5 b6 b7',
    'Hungarian minor': '1 2 b3 #4 5 b6 7',
    'Whole tone': '1 2 3 #4 #5 b7',
    'Diminished (whole-half)': '1 2 b3 4 b5 b6 6 7',
    'Diminished (half-whole)': '1 b2 b3 3 #4 5 6 b7',
  };

  // Open strings as MIDI notes, lowest string first.
  const TUNINGS = {
    'Standard': [40, 45, 50, 55, 59, 64],
    'Drop D': [38, 45, 50, 55, 59, 64],
    'Half step down': [39, 44, 49, 54, 58, 63],
    'DADGAD': [38, 45, 50, 55, 57, 62],
    'Open G': [38, 43, 50, 55, 59, 62],
    '7-string': [35, 40, 45, 50, 55, 59, 64],
    'Bass (4-string)': [28, 33, 38, 43],
  };

  const mod = (n, m) => ((n % m) + m) % m;

  function accidental(text) {
    return [...text].reduce((n, c) => n + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
  }

  function rootPitch(root) {
    return mod(NATURAL[LETTERS.indexOf(root[0])] + accidental(root.slice(1)), 12);
  }

  function degreeInterval(degree) {
    const number = parseInt(degree.replace(/[#b]/g, ''), 10);
    return mod(NATURAL[number - 1] + accidental(degree), 12);
  }

  // Spell a degree with the correct letter, e.g. the b3 of C is Eb, not D#.
  function spell(root, degree) {
    const number = parseInt(degree.replace(/[#b]/g, ''), 10);
    const letter = mod(LETTERS.indexOf(root[0]) + number - 1, 7);
    let shift = mod(rootPitch(root) + degreeInterval(degree) - NATURAL[letter], 12);
    if (shift > 6) shift -= 12;
    return LETTERS[letter] + (shift < 0 ? 'b'.repeat(-shift) : '#'.repeat(shift));
  }

  // Pitch class -> { degree, name } for every note in the scale.
  function scaleMap(root, scaleName) {
    const map = new Map();
    for (const degree of SCALES[scaleName].split(' ')) {
      map.set(mod(rootPitch(root) + degreeInterval(degree), 12), { degree, name: spell(root, degree) });
    }
    return map;
  }

  function describe(midi, root, map) {
    const pc = mod(midi, 12);
    return map.get(pc) || { degree: CHROMATIC[mod(pc - rootPitch(root), 12)], name: SHARPS[pc] };
  }

  // ---------- scale systems ----------
  // Major-scale shapes. Frets are relative to the root on the low E string, one list per
  // string from the lowest. Every other scale is worked out from these.
  const CAGED = [
    [[-1, 0, 2], [-1, 0, 2], [-1, 1, 2], [-1, 1, 2], [0, 2], [-1, 0, 2]], // E shape
    [[2, 4, 5], [2, 4], [1, 2, 4], [1, 2, 4], [2, 4, 5], [2, 4, 5]], // D shape
    [[4, 5, 7], [4, 6, 7], [4, 6, 7], [4, 6], [4, 5, 7], [4, 5, 7]], // C shape
    [[7, 9], [6, 7, 9], [6, 7, 9], [6, 8, 9], [7, 9, 10], [7, 9]], // A shape
    [[9, 11, 12], [9, 11, 12], [9, 11], [8, 9, 11], [9, 10, 12], [9, 11, 12]], // G shape
  ];
  // William Leavitt's in-position fingerings (A Modern Method for Guitar), one starting on
  // each scale degree. Where two of his types share a start, this is the one with less stretching.
  const BERKLEE = [
    ['1A', [[0, 2, 4], [0, 2, 4], [1, 2, 4], [1, 2, 4], [2, 4], [0, 2, 4]]],
    ['4A', [[2, 4, 5], [2, 4, 6], [2, 4, 6], [2, 4], [2, 4, 5], [2, 4, 5]]],
    ['3', [[4, 5, 7], [4, 6, 7], [4, 6, 7], [4, 6], [4, 5, 7], [4, 5, 7]]],
    ['1', [[5, 7, 9], [6, 7, 9], [6, 7, 9], [6, 8, 9], [7, 9], [5, 7, 9]]],
    ['1B', [[7, 9, 11], [7, 9, 11], [7, 9, 11], [8, 9, 11], [9, 10], [7, 9, 11]]],
    ['4', [[9, 11, 12], [9, 11, 12], [9, 11, 13], [9, 11], [9, 10, 12], [9, 11, 12]]],
    ['2', [[-1, 0, 2], [-1, 0, 2], [-1, 1, 2], [-1, 1, 2], [0, 2], [-1, 0, 2]]],
  ];
  const STANDARD_GAPS = [5, 5, 5, 4, 5];
  // Blues scales are a pentatonic shape plus one passing note between two of its notes.
  const PASSING = {
    'Blues': { note: 'b5', after: '4', before: '5' },
    'Major blues': { note: 'b3', after: '2', before: '3' },
  };
  const degreeNumber = d => parseInt(d.replace(/[#b]/g, ''), 10);
  const signed = n => mod(n + 6, 12) - 6;

  // How many extra low strings a tuning has below a standard-tuned set, or null if it isn't one.
  function extraLowStrings(tuning) {
    const gaps = TUNINGS[tuning].slice(1).map((m, i) => m - TUNINGS[tuning][i]);
    const matches = k => gaps.slice(k).every((g, i) => g === STANDARD_GAPS[i]);
    return matches(0) ? 0 : matches(1) ? 1 : null;
  }

  // Which mode of the major scale is closest, and how far each degree moves from it.
  function parentMode(scaleName) {
    const passing = PASSING[scaleName];
    const degrees = SCALES[scaleName].split(' ').filter(d => !passing || d !== passing.note);
    const numbers = degrees.map(degreeNumber);
    if (new Set(numbers).size !== numbers.length || ![5, 7].includes(numbers.length)) return null;
    let best = null;
    for (const mode of [0, 5, 1, 4, 3, 2, 6]) {
      const moves = new Map(degrees.map(d => {
        const n = degreeNumber(d);
        return [n, signed(degreeInterval(d) - (NATURAL[(mode + n - 1) % 7] - NATURAL[mode]))];
      }));
      const cost = [...moves.values()].reduce((sum, m) => sum + Math.abs(m), 0);
      if (!best || cost < best.cost) best = { mode, moves, cost };
    }
    return best;
  }

  // Empty string if the system can be used, otherwise the reason it can't.
  function systemProblem(system, scaleName, tuning) {
    // With fewer than seven notes, three per string drifts up and off the neck.
    if (system === '3nps') return SCALES[scaleName].split(' ').length < 7 ? 'not for this scale' : '';
    if (system !== 'caged' && system !== 'berklee') return '';
    if (extraLowStrings(tuning) === null) return 'needs standard tuning';
    const count = SCALES[scaleName].split(' ').length;
    if (!parentMode(scaleName) || (system === 'berklee' && count !== 7)) return 'not for this scale';
    return '';
  }

  // Every place on the neck a system's shapes fit, from the nut up.
  function systemShapes(system, o) {
    if (systemProblem(system, o.scale, o.tuning)) return [];
    const open = TUNINGS[o.tuning];
    const map = scaleMap(o.root, o.scale);
    const inScale = m => map.has(mod(m, 12));
    const found = [];
    const add = (id, detail, notes) => {
      const frets = notes.map(n => n.fret);
      const min = Math.min(...frets), max = Math.max(...frets);
      if (min < 0 || max > 22) return;
      found.push({ id, detail, notes, min, max, first: describe(notes[0].midi, o.root, map) });
    };

    if (system === '3nps') {
      [...map.keys()].forEach((pc, i) => {
        const fret = mod(pc - open[0], 12);
        for (const f of [fret, fret + 12]) {
          const { notes, truncated } = perString(open, inScale, f, 3, 0, open.length - 1);
          if (!truncated) add(String(i + 1), '', notes);
        }
      });
    } else {
      const extra = extraLowStrings(o.tuning);
      const { mode, moves, cost } = parentMode(o.scale);
      const parent = mod(rootPitch(o.root) - NATURAL[mode], 12);
      const lowE = open[extra];
      const rootFret = mod(parent - lowE, 12);
      const strings = [0, 5, 10, 15, 19, 24].map(n => lowE + n);
      const list = system === 'caged' ? CAGED.map(s => ['', s]) : BERKLEE;
      for (const [type, shape] of list) for (const octave of [-12, 0, 12]) {
        let notes = [];
        shape.forEach((frets, s) => frets.forEach(rel => {
          const fret = rootFret + rel + octave;
          const degree = NATURAL.indexOf(mod(strings[s] + fret - parent, 12));
          const number = mod(degree - mode, 7) + 1;
          if (moves.has(number)) notes.push({ s, fret: fret + moves.get(number) });
        }));
        const passing = PASSING[o.scale];
        if (passing) notes = addPassing(notes, passing, strings, rootPitch(o.root));
        const id = system === 'caged' ? cagedName(notes, strings, rootPitch(o.root)) : null;
        const min = Math.min(...notes.map(n => n.fret));
        let placed = notes.map(n => ({ string: n.s + extra, fret: n.fret, midi: strings[n.s] + n.fret }))
          .filter(n => n.string < open.length);
        // A 7-string carries the shape down onto its low string.
        if (extra) {
          const low = [];
          for (let m = open[0] + min; m < placed[0].midi; m++) if (inScale(m)) low.push({ string: 0, fret: m - open[0], midi: m });
          placed = low.concat(placed);
        }
        const start = describe(strings[0] + notes[0].fret, o.root, map).degree;
        const detail = type && (cost ? `Adapted from Leavitt type ${type}` : `Leavitt type ${type}`);
        add(id || String(degreeNumber(start)), detail, placed);
      }
    }
    return found.sort((a, b) => a.min - b.min || a.max - b.max);
  }

  function addPassing(notes, passing, strings, root) {
    const at = (n, degree) => mod(strings[n.s] + n.fret - root - degreeInterval(degree), 12) === 0;
    const max = Math.max(...notes.map(n => n.fret));
    const out = [];
    notes.forEach((n, i) => {
      out.push(n);
      const next = notes[i + 1];
      if (!at(n, passing.after)) return;
      const gap = degreeInterval(passing.note) - degreeInterval(passing.after);
      const back = degreeInterval(passing.before) - degreeInterval(passing.note);
      const lower = next && next.s !== n.s && n.fret + gap > max;
      out.push(lower ? { s: next.s, fret: next.fret - back } : { s: n.s, fret: n.fret + gap });
    });
    return out;
  }

  // A CAGED shape is named after the open chord whose roots fall on the same strings.
  function cagedName(notes, strings, root) {
    const on = [...new Set(notes.filter(n => mod(strings[n.s] + n.fret - root, 12) === 0).map(n => n.s))];
    if (on[0] === 0) return on[1] === 2 ? 'E' : 'G';
    if (on[0] === 1) return on[1] === 3 ? 'A' : 'C';
    return 'D';
  }

  // The shape in use: the chosen one if it exists, wherever it lies closest to the chosen fret.
  function currentShape(o) {
    const all = systemShapes(o.layout, o);
    const same = all.filter(s => s.id === o.shape);
    return (same.length ? same : all).reduce((best, s) =>
      (!best || Math.abs(s.min - o.fret) < Math.abs(best.min - o.fret) ? s : best), null);
  }

  function perString(open, inScale, fromFret, count, low, high) {
    const notes = [];
    let m = open[low] + fromFret;
    for (let s = low; s <= high; s++) {
      for (let n = 0; n < count; n++) {
        while (!inScale(m)) m++;
        const fret = m - open[s];
        if (fret < 0 || fret > MAX_FRET) return { notes, truncated: true };
        notes.push({ string: s, fret, midi: m });
        m++;
      }
    }
    return { notes, truncated: false };
  }

  // Choose where on the neck the scale is played. Strings are indexed from the lowest.
  // layout: a system ('caged', '3nps', 'berklee'), 'position', or notes per string ('2', '3', '4').
  function buildFingering(o) {
    const open = TUNINGS[o.tuning];
    const map = scaleMap(o.root, o.scale);
    const inScale = m => map.has(mod(m, 12));
    const low = Math.max(0, Math.min(o.lowString, o.highString));
    const high = Math.min(open.length - 1, Math.max(o.lowString, o.highString));
    let notes = [];
    let truncated = false;
    let shape = null;

    if (SYSTEMS.includes(o.layout)) {
      shape = currentShape(o);
      if (shape) notes = shape.notes.filter(n => n.string >= low && n.string <= high);
    } else if (o.layout === 'position') {
      for (let s = low; s <= high; s++) {
        // Stop just before the next string's first note: no repeats and no gaps.
        const end = s < high ? open[s + 1] + o.fret - 1 : open[s] + o.fret + 4;
        for (let m = open[s] + o.fret; m <= end; m++) {
          if (!inScale(m)) continue;
          if (m - open[s] > MAX_FRET) { truncated = true; continue; }
          notes.push({ string: s, fret: m - open[s], midi: m });
        }
      }
    } else {
      ({ notes, truncated } = perString(open, inScale, o.fret, Number(o.layout), low, high));
    }

    // The player's own changes: notes tapped on or off on the fretboard.
    const key = n => n.string + ':' + n.fret;
    const edits = new Set(o.edits || []);
    const result = notes.filter(n => !edits.has(key(n)));
    const generated = new Set(notes.map(key));
    for (const e of edits) {
      if (generated.has(e)) continue;
      const [string, fret] = e.split(':').map(Number);
      if (string < open.length) result.push({ string, fret, midi: open[string] + fret });
    }
    result.sort((a, b) => a.midi - b.midi || a.string - b.string);

    let list = result.map(n => ({ ...n, ...describe(n.midi, o.root, map) }));
    // range: 'all', 'root' (from the lowest root up), or a number of octaves from that root.
    let short = false;
    if (o.range && o.range !== 'all') {
      const first = list.findIndex(n => n.degree === '1');
      if (first > 0) list = list.slice(first);
      if (o.range !== 'root' && list.length) {
        const top = list[0].midi + 12 * Number(o.range);
        short = first < 0 || list[list.length - 1].midi < top;
        list = list.filter(n => n.midi <= top);
      }
    }

    // The E shape is thought of from its root, but has a scale note just below it on the same
    // string. Rising groups start on the root, unless the player added a lower note by hand.
    let start = 0;
    if (o.layout === 'caged' && shape && shape.id === 'E') {
      const first = list.findIndex(n => n.degree === '1');
      const added = list.slice(0, Math.max(0, first)).some(n => edits.has(key(n)));
      if (first > 0 && list[first].string === list[0].string && !added) start = first;
    }
    return { notes: list, truncated, short, start };
  }

  // "1 2 3 4" or "1,3,2,4" or "1324" -> [1,2,3,4]. Returns null if it isn't valid.
  function parsePattern(text) {
    let t = String(text).trim();
    if (/^[1-9]{2,}$/.test(t)) t = t.split('').join(' ');
    const parts = t.split(/[\s,]+/).filter(Boolean);
    if (!parts.length || parts.length > 32) return null;
    const nums = parts.map(Number);
    return nums.every(n => Number.isInteger(n) && n >= 1 && n <= 24) ? nums : null;
  }

  // Returns cells; each cell is a list of indexes into the fingering.
  // Rising groups begin at index `first`. Falling ones use every note, from the top down.
  function buildCells(count, pattern, shift, direction, alternate, first = 0) {
    const reach = Math.max(...pattern);
    const run = from => {
      const cells = [];
      for (let start = from; start + reach <= count; start += shift) {
        cells.push(pattern.map(p => start + p - 1));
      }
      return cells;
    };
    const flip = cells => (alternate ? cells.map((c, i) => (i % 2 ? [...c].reverse() : c)) : cells);
    const fromFirst = run(first);
    const rising = flip(fromFirst.length ? fromFirst : run(0));
    const falling = flip(run(0).map(c => c.map(i => count - 1 - i)));
    if (direction === 'up') return rising;
    if (direction === 'down') return falling;
    // A plain run shouldn't hit its top note twice at the turn.
    const plain = pattern.length === 1 && rising.length && falling.length &&
      rising[rising.length - 1][0] === falling[0][0];
    return rising.concat(plain ? falling.slice(1) : falling);
  }

  // Step through every reordering of a pattern, wrapping round at the end.
  function permute(pattern, direction) {
    const a = [...pattern];
    const before = direction > 0 ? (x, y) => x < y : (x, y) => x > y;
    let i = a.length - 2;
    while (i >= 0 && !before(a[i], a[i + 1])) i--;
    if (i < 0) return a.reverse();
    let j = a.length - 1;
    while (!before(a[i], a[j])) j--;
    [a[i], a[j]] = [a[j], a[i]];
    return a.slice(0, i + 1).concat(a.slice(i + 1).reverse());
  }

  // Renumber a pattern so its lowest note is 1.
  function normalize(pattern) {
    const low = Math.min(...pattern);
    return pattern.map(n => n - low + 1);
  }

  // The same endless line, grouped from each of its notes in turn: 124 -> 124, 131, 312.
  // The list always starts from the same member, whichever one you ask about.
  function sameMovement(pattern, shift) {
    let cell = normalize(pattern);
    const all = cell.map(() => {
      const now = cell;
      cell = normalize([...cell.slice(1), cell[0] + shift]);
      return now;
    });
    const less = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
    let first = 0;
    all.forEach((c, i) => { if (less(c, all[first])) first = i; });
    return [...all.slice(first), ...all.slice(0, first)];
  }

  // Lay notes out as tab. Each row is a list of { t: text, i: note index or undefined }.
  function layoutTab(notes, tuning, notesPerBeat, beatsPerBar, maxChars) {
    const open = TUNINGS[tuning];
    const perBar = notesPerBeat * beatsPerBar;
    const barChars = perBar * 3 + 2;
    const barsPerLine = Math.max(1, Math.floor((maxChars - 3) / barChars));
    const perLine = perBar * barsPerLine;
    const systems = [];
    for (let from = 0; from < notes.length; from += perLine) {
      const to = Math.min(from + perLine, notes.length);
      const count = [{ t: '   ' }];
      const rows = [];
      for (let s = open.length - 1; s >= 0; s--) {
        let label = SHARPS[mod(open[s], 12)];
        if (s === open.length - 1) label = label.toLowerCase();
        const row = [{ t: label.padEnd(2) + '|' }];
        for (let i = from; i < to; i++) {
          if (i % perBar === 0) row.push({ t: '-' });
          row.push(notes[i].string === s ? { t: String(notes[i].fret).padEnd(3, '-'), i } : { t: '---' });
          if ((i + 1) % perBar === 0 || i === notes.length - 1) row.push({ t: '|' });
        }
        rows.push(row);
      }
      for (let i = from; i < to; i++) {
        const inBar = i % perBar;
        if (inBar === 0) count.push({ t: ' ' });
        count.push({ t: (inBar % notesPerBeat === 0 ? String(inBar / notesPerBeat + 1) : '').padEnd(3) });
        if ((i + 1) % perBar === 0) count.push({ t: ' ' });
      }
      systems.push({ count, rows, from, to });
    }
    return systems;
  }

  function tabText(systems) {
    const line = row => row.map(c => c.t).join('').trimEnd();
    return systems.map(s => [s.count, ...s.rows].map(line).join('\n')).join('\n\n');
  }

  // ---------- standard notation ----------
  // Sharps (positive) or flats (negative) in the key signature. A mode of the major scale gets
  // the signature that fits it exactly; anything else gets its root's major or minor signature.
  function keySignature(root, scaleName) {
    const names = [...scaleMap(root, scaleName).values()].map(n => n.name);
    const degrees = SCALES[scaleName].split(' ');
    if (names.length === 7) {
      for (let k = -7; k <= 7; k++) {
        const signs = signatureSigns(k);
        if (names.every(n => accidental(n.slice(1)) === signs[LETTERS.indexOf(n[0])])) return k;
      }
    }
    const minor = degrees.includes('b3') && !degrees.includes('3');
    const k = 'FCGDAEB'.indexOf(root[0]) - 1 + 7 * accidental(root.slice(1)) - (minor ? 3 : 0);
    return Math.abs(k) <= 7 ? k : 0; // keys past seven sharps or flats are written out instead
  }

  // The sharp (1) or flat (-1) a signature puts on each letter, C to B.
  function signatureSigns(k) {
    const order = k > 0 ? 'FCGDAEB' : 'BEADGCF';
    return LETTERS.map(l => (order.indexOf(l) < Math.abs(k) ? Math.sign(k) : 0));
  }

  // Where each note sits on the staff. `step` counts letters up from C0, so middle C is 28.
  // Guitar and bass are written an octave above how they sound. `sign` is the accidental to
  // print (-2 to 2, 0 for a natural), or null if the signature or the bar already covers it.
  function staffNotes(notes, signature, perBar) {
    const signs = signatureSigns(signature);
    let bar = new Map();
    return notes.map((n, i) => {
      if (i % perBar === 0) bar = new Map();
      const letter = LETTERS.indexOf(n.name[0]);
      const sign = accidental(n.name.slice(1));
      const step = (Math.floor((n.midi + 12 - sign) / 12) - 1) * 7 + letter;
      const now = bar.has(step) ? bar.get(step) : signs[letter];
      bar.set(step, sign);
      return { step, sign: sign === now ? null : sign };
    });
  }

  // ---------- links ----------
  // A sequence written out as link text, such as key=C&scale=major-ionian&seq=1-3-2-4. It uses
  // only characters that messaging apps leave alone, so no spaces, brackets or # signs.
  const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const oneOf = (list, write = String) => ({ write, read: t => list.find(v => write(v) === t) });
  const whole = (min, max) => ({
    write: String,
    read: t => (/^\d{1,3}$/.test(t) && +t >= min && +t <= max ? +t : undefined),
  });
  const LINK = {
    root: ['key', oneOf(ROOTS, r => r.replace('#', 's'))],
    scale: ['scale', oneOf(Object.keys(SCALES), slug)],
    pattern: ['seq', {
      write: p => (parsePattern(p) || []).join('-'),
      read: t => (/^[\d-]+$/.test(t) ? parsePattern(t.replace(/-/g, ' '))?.join(' ') : undefined),
    }],
    shift: ['move', whole(1, 12)],
    direction: ['dir', oneOf(['up', 'down', 'both'])],
    alternate: ['alt', oneOf([false, true], v => (v ? '1' : '0'))],
    tempo: ['tempo', whole(30, 260)],
    perBeat: ['per', oneOf([1, 2, 3, 4, 6])],
    tuning: ['tuning', oneOf(Object.keys(TUNINGS), slug)],
    layout: ['fingering', oneOf([...SYSTEMS, 'position', '2', '3', '4'])],
    shape: ['shape', { write: s => s || '0', read: t => (/^\w{1,3}$/.test(t) ? (t === '0' ? '' : t) : undefined) }],
    fret: ['fret', whole(0, MAX_FRET)],
    lowString: ['from', whole(0, 6)],
    highString: ['to', whole(0, 6)],
    range: ['range', oneOf(['all', 'root', '1', '2'])],
    edits: ['notes', {
      write: list => list.map(e => e.replace(':', '.')).join('_'),
      read: t => (t === '' ? [] : /^\d\.\d{1,2}(_\d\.\d{1,2}){0,99}$/.test(t) ? t.replace(/\./g, ':').split('_') : undefined),
    }],
  };

  function toLink(state) {
    return Object.entries(LINK)
      .filter(([key]) => key !== 'edits' || state.edits.length)
      .map(([key, [name, kind]]) => `${name}=${kind.write(state[key])}`).join('&');
  }

  // The settings in a link, or null if any part is missing or makes no sense.
  function fromLink(text) {
    const parts = new Map(text.replace(/^#/, '').split('&').map(p => p.split('=')));
    const out = {};
    for (const [key, [name, kind]] of Object.entries(LINK)) {
      const value = kind.read(parts.get(name) ?? '');
      if (value === undefined || value === null) return null;
      out[key] = value;
    }
    const open = TUNINGS[out.tuning];
    if (out.lowString >= open.length || out.highString >= open.length) return null;
    if (out.edits.some(e => +e.split(':')[0] >= open.length || +e.split(':')[1] > MAX_FRET)) return null;
    return out;
  }

  const api = {
    toLink, fromLink,
    keySignature, staffNotes,
    SYSTEMS, systemProblem, systemShapes, currentShape, MAX_FRET, ROOTS, SCALES, TUNINGS, SHARPS, mod, spell, scaleMap, describe,
    buildFingering, parsePattern, buildCells, permute, normalize, sameMovement, layoutTab, tabText,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Theory = api;
})(typeof window !== 'undefined' ? window : globalThis);
