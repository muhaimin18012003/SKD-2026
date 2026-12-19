const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const partsDir = path.join(root, 'data', 'parts');
const files = fs.readdirSync(partsDir).filter(name => name.endsWith('.json')).sort();
const merged = [];
const ids = new Set();
for (const name of files) {
  const data = JSON.parse(fs.readFileSync(path.join(partsDir, name), 'utf8'));
  if (!Array.isArray(data)) throw new Error(`${name} harus berupa array.`);
  for (const question of data) {
    if (ids.has(question.id)) throw new Error(`ID duplikat saat merge: ${question.id}`);
    ids.add(question.id);
    merged.push(question);
  }
}
const output = path.join(root, 'data', 'paket-1.json');
fs.writeFileSync(output, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
console.log(`MERGED: ${files.length} part(s), ${merged.length} soal -> data/paket-1.json`);
