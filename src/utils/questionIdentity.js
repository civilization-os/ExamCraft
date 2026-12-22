const text = value => String(value ?? '').trim();

export function questionNumber(value) {
  const raw = text(value);
  return /^\d+$/.test(raw) ? raw.replace(/^0+(?=\d)/, '').padStart(2, '0') : raw;
}

const id = q => text(q?.id);
const num = q => questionNumber(q?.num);
const section = q => text(q?.section);
const scoped = q => section(q) && num(q) && JSON.stringify([section(q), num(q)]);

// A repeated key is ambiguous on either side, even for a partial upload.
function uniqueIndex(rows, key) {
  const index = new Map();
  rows.forEach((row, i) => {
    const value = key(row);
    if (value) index.set(value, index.has(value) ? -1 : i);
  });
  return index;
}

export function alignAnswers(base, answers) {
  const rows = Array.isArray(answers) ? answers : [];
  const result = Array(base.length).fill(null);
  const used = new Set();
  function assign(i, j) {
    const q = base[i], saved = rows[j];
    if (!q || !saved || result[i] || used.has(j)) return;
    if (num(q) && num(saved) && num(q) !== num(saved)) return;
    if (section(q) && section(saved) && section(q) !== section(saved)) return;
    result[i] = saved;
    used.add(j);
  }

  // Complete each pass before weaker matches can consume a stronger match.
  for (const key of [id, scoped, num]) {
    const source = uniqueIndex(rows, key);
    for (const [value, i] of uniqueIndex(base, key)) {
      const j = source.get(value);
      if (i >= 0 && j >= 0) assign(i, j);
    }
  }
  if (base.length === rows.length) {
    rows.forEach((row, i) => {
      if (!id(row) && !num(row)) assign(i, i);
    });
  }
  return result;
}
