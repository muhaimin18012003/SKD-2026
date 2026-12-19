const fs = require('fs');
const file = 'data/parts/tkp-45.json';
const bank = JSON.parse(fs.readFileSync(file, 'utf8'));
const labels = ['A', 'B', 'C', 'D', 'E'];
for (let i = 0; i < bank.length; i++) {
  const five = i % 5;
  const scores = labels.map((_, j) => ((j - five + 5) % 5) + 1);
  bank[i].options.forEach((option, j) => { option.score = scores[j]; });
  const ordered = [...bank[i].options].sort((a, b) => b.score - a.score).map(option => `${option.label}(${option.score})`).join(' - ');
  const reason = bank[i].explanation.replace(/^Urutan Skor:.*?\.\s*/, '');
  bank[i].explanation = `Urutan Skor: ${ordered}. ${reason}`;
}
bank[30].subtopic = 'Anti Radikalisme';
fs.writeFileSync(file, `${JSON.stringify(bank, null, 2)}\n`, 'utf8');
