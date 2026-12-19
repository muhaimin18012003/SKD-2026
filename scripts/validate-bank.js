const fs = require('fs');
const path = require('path');
const file = process.argv[2];
const full = process.argv.includes('--full');
if (!file) throw new Error('Usage: node scripts/validate-bank.js <file> [--full]');
const bank = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
const fail = message => { console.error(`ERROR: ${message}`); process.exitCode = 1; };
if (!Array.isArray(bank)) fail('Bank harus berupa array.');
const counts = {};
const fiveByLabel = { A: 0, B: 0, C: 0, D: 0, E: 0 };
const ids = new Set();
(bank || []).forEach((q, i) => {
  if (!q || typeof q !== 'object') return fail(`Soal #${i + 1} bukan objek.`);
  if (!q.id || ids.has(q.id)) fail(`ID kosong atau duplikat pada soal #${i + 1}.`); else ids.add(q.id);
  if (q.category !== 'TKP') fail(`Soal #${i + 1} bukan kategori TKP.`);
  if (!q.subtopic) fail(`Subtopic kosong pada soal #${i + 1}.`);
  counts[q.subtopic] = (counts[q.subtopic] || 0) + 1;
  if (!Array.isArray(q.options) || q.options.length !== 5) return fail(`Soal #${i + 1} harus memiliki 5 opsi.`);
  const scores = q.options.map(o => o && o.score);
  if (new Set(scores).size !== 5 || ![1, 2, 3, 4, 5].every(score => scores.includes(score))) fail(`Skor soal #${i + 1} harus tepat 1,2,3,4,5.`);
  q.options.forEach(o => { if (o.score === 5 && fiveByLabel[o.label] !== undefined) fiveByLabel[o.label]++; });
  if (full && (!q.question || !q.explanation || q.options.some(o => !o.label || !o.text))) fail(`Soal #${i + 1} memiliki field wajib yang kosong.`);
  if (full && !/^Urutan Skor:\s*[A-E]\(5\)\s*-\s*[A-E]\(4\)\s*-\s*[A-E]\(3\)\s*-\s*[A-E]\(2\)\s*-\s*[A-E]\(1\)/.test(q.explanation || '')) fail(`Explanation soal #${i + 1} tidak memuat urutan skor lengkap.`);
});
if (process.argv[2].endsWith('tkp-45.json')) {
  if ((bank || []).length !== 45) fail(`Jumlah soal TKP harus 45, ditemukan ${(bank || []).length}.`);
  const expected = { 'Pelayanan Publik': 8, 'Jejaring Kerja': 7, 'Sosial Budaya': 8, 'Adaptasi terhadap Perkembangan TIK': 7, 'Profesionalisme': 8, 'Anti Radikalisme': 7 };
  Object.keys(expected).forEach(k => { if (counts[k] !== expected[k]) fail(`Komposisi ${k}: harap ${expected[k]}, ditemukan ${counts[k] || 0}.`); });
  Object.entries(fiveByLabel).forEach(([label, count]) => { if (count < 8 || count > 10) fail(`Distribusi skor 5 pada ${label}: ${count}, harus 8-10.`); });
}
if (!process.exitCode) {
  const stats = Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ');
  console.log(`VALID: ${path.basename(file)} | total=${(bank || []).length} | subtopic: ${stats} | skor5: ${Object.entries(fiveByLabel).map(([k,v]) => `${k}=${v}`).join(', ')}`);
}
