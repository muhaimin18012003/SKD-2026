/* =========================================================
   JS/HELPER.JS — ASISTEN CERDAS SOAL SKD & PAPAN CORETAN PENA
   Fitur (100% Tanpa Membocorkan Jawaban Langsung):
   1. Stopwatch per Soal (Target CAT BKN ≤ 54 detik)
   2. 📐 Cara Merumus (Gemini 3.5 Flash-Lite + Fallback Offline)
   3. 👀 Spoiler Halus (Clue Konsep tanpa sebut opsi/hasil)
   4. ✂️ Eliminasi 50:50 & Coret Opsi Manual
   5. 🔍 Sorot Kata Kunci & Kata Jebakan SKD
   6. 📝 Kalkulator Mini + Papan Coretan Pena Bebas + Catatan Teks
   ========================================================= */

   window.SKDHelper = (function () {
    // Callbacks dari app.js
    let hooks = {
      getCurrentQuestion: () => null,
      getCurrentIndex: () => 0,
      onStateChange: () => {},
      onOptionsChanged: () => {},
      onStopwatchTick: () => {},
      showToast: () => {}
    };
  
    // State per sesi ujian (ikut disimpan ke Auto-Save)
    let timeSpent = {};        // { [qId]: seconds }
    let activeTab = '';        // '' | 'formula' | 'spoiler' | 'scratch' | 'keywords' | '5050'
    let cache = {};            // { [qId]: { formula?: {text,note}, spoiler?: {text,note} } }
    let eliminatedAuto = {};   // { [qId]: ['A', 'D'] }
    let manualStruck = {};     // { [qId]: { A: true } }
    let keywordFlags = {};     // { [qId]: true/false }
    let notes = {};            // { [qId]: 'string' }
    let calcExpr = {};         // { [qId]: 'string' }
    let drawings = {};         // { [qId]: [{ tool, colorKey, size, points: [{x,y}] }] }
  
    // State internal Stopwatch & Pena
    let stopwatchTimer = null;
    let isHelperEnabled = true;
    let scratchSubMode = 'pen'; // 'pen' | 'text'
    let penTool = 'pen';        // 'pen' | 'eraser'
    let penColorKey = 'ink';    // 'ink' | 'blue' | 'red' | 'green'
    let penSize = 2.4;
    let canvasExpanded = false;
  
    // Referensi elemen kanvas aktif
    let activeCanvas = null;
    let activeCtx = null;
    let isDrawingStroke = false;
    let activeStroke = null;
  
    // =========================================================
    // INJEKSI CSS KHUSUS PAPAN PENA (MANDIRI, TANPA EDIT STYLE.CSS)
    // =========================================================
    function injectPenStyles() {
      if (document.getElementById('skd-pen-styles')) return;
      const style = document.createElement('style');
      style.id = 'skd-pen-styles';
      style.textContent =
        '.scratch-mode-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}' +
        '.scratch-seg{display:inline-flex;background:var(--surface-muted);border:1px solid var(--border);border-radius:9px;padding:2px;gap:2px;}' +
        '.scratch-seg-btn{border:none;background:transparent;color:var(--text-muted);font-size:0.7rem;font-weight:700;padding:4px 10px;border-radius:7px;cursor:pointer;transition:all 0.14s ease;}' +
        '.scratch-seg-btn.active{background:var(--navy);color:#ffffff;}' +
        '.pen-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;background:var(--surface-soft);border:1px solid var(--border);border-bottom:none;border-radius:10px 10px 0 0;}' +
        '.pen-group{display:flex;align-items:center;gap:5px;flex-wrap:wrap;}' +
        '.pen-swatch{width:20px;height:20px;border-radius:999px;border:2px solid var(--border-strong);cursor:pointer;transition:transform 0.12s ease;padding:0;}' +
        '.pen-swatch.active{transform:scale(1.18);border-color:#f59e0b;box-shadow:0 0 0 2px rgba(245,158,11,0.35);}' +
        '.pen-tool-btn{padding:3px 7px;border-radius:7px;border:1px solid var(--border-strong);background:var(--surface);color:var(--text-2);font-size:0.68rem;font-weight:700;cursor:pointer;}' +
        '.pen-tool-btn:hover{background:var(--surface-muted);}' +
        '.pen-tool-btn.active{background:var(--navy);color:#ffffff;border-color:var(--navy);}' +
        '.pen-tool-btn.danger{color:var(--danger-text);border-color:var(--danger-border);background:var(--danger-soft);}' +
        '.pen-canvas-wrap{position:relative;width:100%;border:1px solid var(--border-strong);border-radius:0 0 10px 10px;overflow:hidden;background-color:var(--surface);background-image:radial-gradient(rgba(148,163,184,0.35) 1px,transparent 1px);background-size:16px 16px;}' +
        'html[data-theme="dark"] .pen-canvas-wrap{background-color:#091122;background-image:radial-gradient(rgba(148,163,184,0.2) 1px,transparent 1px);}' +
        '.pen-canvas{display:block;width:100%;height:190px;touch-action:none;cursor:crosshair;}' +
        '.pen-canvas.expanded{height:300px;}' +
        '.pen-canvas.eraser-mode{cursor:cell;}' +
        '.pen-watermark{position:absolute;bottom:6px;right:9px;font-size:0.64rem;font-weight:600;color:var(--text-muted);opacity:0.65;pointer-events:none;user-select:none;}';
      document.head.appendChild(style);
    }
  
    function esc(str) {
      return window.SKDData ? window.SKDData.escapeHtml(str) : String(str || '');
    }
  
    function resolveInkColor(colorKey) {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (colorKey === 'blue') return isDark ? '#60a5fa' : '#2563eb';
      if (colorKey === 'red') return isDark ? '#fb7185' : '#e11d48';
      if (colorKey === 'green') return isDark ? '#34d399' : '#059669';
      return isDark ? '#f8fafc' : '#0f172a';
    }
  
    // =========================================================
    // INISIALISASI, RESET & EXPORT/IMPORT STATE (AUTO-SAVE)
    // =========================================================
    function init(callbacks) {
      hooks = { ...hooks, ...(callbacks || {}) };
      injectPenStyles();
      bindStaticButtons();
    }
  
    function bindStaticButtons() {
      const btnFormula = document.getElementById('btnHelperFormula');
      const btnSpoiler = document.getElementById('btnHelperSpoiler');
      const btn5050 = document.getElementById('btnHelper5050');
      const btnKw = document.getElementById('btnHelperKeywords');
      const btnScratch = document.getElementById('btnHelperScratch');
  
      if (btnFormula) btnFormula.addEventListener('click', () => toggleTab('formula'));
      if (btnSpoiler) btnSpoiler.addEventListener('click', () => toggleTab('spoiler'));
      if (btn5050) btn5050.addEventListener('click', applyFiftyFifty);
      if (btnKw) btnKw.addEventListener('click', toggleKeywords);
      if (btnScratch) btnScratch.addEventListener('click', () => toggleTab('scratch'));
    }
  
    function resetState() {
      stopStopwatch();
      timeSpent = {};
      activeTab = '';
      cache = {};
      eliminatedAuto = {};
      manualStruck = {};
      keywordFlags = {};
      notes = {};
      calcExpr = {};
      drawings = {};
      closeDrawer();
    }
  
    function exportState() {
      return {
        timeSpent,
        eliminatedAuto,
        manualStruck,
        keywordFlags,
        notes,
        calcExpr,
        drawings
      };
    }
  
    function importState(saved) {
      resetState();
      if (!saved || typeof saved !== 'object') return;
      timeSpent = saved.timeSpent || {};
      eliminatedAuto = saved.eliminatedAuto || {};
      manualStruck = saved.manualStruck || {};
      keywordFlags = saved.keywordFlags || {};
      notes = saved.notes || {};
      calcExpr = saved.calcExpr || {};
      drawings = saved.drawings || {};
    }
  
    function setEnabled(enabled) {
      isHelperEnabled = Boolean(enabled);
      const wrap = document.getElementById('helperBarWrap');
      if (wrap) {
        wrap.classList.toggle('hidden', !isHelperEnabled);
      }
      if (!isHelperEnabled) {
        closeDrawer();
      }
    }
  
    // =========================================================
    // 1. STOPWATCH PER SOAL (PACING TARGET CAT BKN <= 54 DETIK)
    // =========================================================
    function formatMMSS(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      const m = String(Math.floor(s / 60)).padStart(2, '0');
      const r = String(s % 60).padStart(2, '0');
      return `${m}:${r}`;
    }
  
    function startStopwatch() {
      stopStopwatch();
      updateStopwatchUI();
      stopwatchTimer = setInterval(() => {
        const q = hooks.getCurrentQuestion();
        if (!q) return;
        timeSpent[q.id] = (timeSpent[q.id] || 0) + 1;
        updateStopwatchUI();
        hooks.onStopwatchTick();
      }, 1000);
    }
  
    function stopStopwatch() {
      if (stopwatchTimer) {
        clearInterval(stopwatchTimer);
        stopwatchTimer = null;
      }
    }
  
    function updateStopwatchUI() {
      const q = hooks.getCurrentQuestion();
      if (!q) return;
      const sec = timeSpent[q.id] || 0;
      const badge = document.getElementById('qStopwatchBadge');
      const timeEl = document.getElementById('qStopwatchTime');
      const statusEl = document.getElementById('qStopwatchStatus');
      if (!badge || !timeEl || !statusEl) return;
  
      timeEl.textContent = formatMMSS(sec);
      badge.classList.remove('sw-fast', 'sw-warn', 'sw-slow');
  
      if (sec <= 35) {
        badge.classList.add('sw-fast');
        statusEl.textContent = '• Cepat';
      } else if (sec <= 54) {
        badge.classList.add('sw-warn');
        statusEl.textContent = '• Target ≤54d';
      } else {
        badge.classList.add('sw-slow');
        statusEl.textContent = '• Lewat 54d';
      }
    }
  
    function getTimeSpent(qId) {
      return timeSpent[qId] || 0;
    }
  
    function getAverageTimeSpent(questions, userAnswers) {
      let total = 0;
      let visited = 0;
      (questions || []).forEach(q => {
        const sec = timeSpent[q.id] || 0;
        if (sec > 0 || (userAnswers && userAnswers[q.id])) {
          total += sec;
          visited++;
        }
      });
      return visited > 0 ? Math.round(total / visited) : 0;
    }
  
    // =========================================================
    // 2. SOROT KATA KUNCI & JEBAKAN SKD
    // =========================================================
    function highlightKeywordsHtml(rawText) {
      let safe = esc(rawText);
      const trapsFound = [];
  
      const trapRegex = /\b(KECUALI|BUKAN|TIDAK|SELAIN|YANG SALAH|TIDAK TEPAT|TANPA|DILARANG|BELUM|KELEMAHAN)\b/gi;
      safe = safe.replace(trapRegex, m => {
        const up = m.toUpperCase();
        if (!trapsFound.includes(up)) trapsFound.push(up);
        return `<mark class="kw-trap">${m}</mark>`;
      });
  
      const anchorRegex = /\b(PALING|UTAMA|MINIMAL|MAKSIMAL|SEMUA|SEBAGIAN|BEBERAPA|HANYA|BERBANDING TERBALIK|BERBANDING LURUS|SENILAI|PASAL\s+\d+[A-Z]?|SILA\s+KE-\d|3T|ASN|UUD|NKRI|\d+(?:[.,]\d+)?%|\d+(?:[.,]\d+)?)\b/gi;
      safe = safe.replace(anchorRegex, m => `<mark class="kw-anchor">${m}</mark>`);
  
      return { html: safe, trapsFound };
    }
  
    function applyQuestionText(q) {
      const stimEl = document.getElementById('qStimulus');
      const qTextEl = document.getElementById('qText');
      if (!q || !qTextEl) return;
  
      const highlighted = isHelperEnabled && Boolean(keywordFlags[q.id]);
  
      if (stimEl) {
        if (q.stimulus && q.stimulus.trim() !== '') {
          stimEl.classList.remove('hidden');
          if (highlighted) stimEl.innerHTML = highlightKeywordsHtml(q.stimulus).html;
          else stimEl.textContent = q.stimulus;
        } else {
          stimEl.classList.add('hidden');
          stimEl.textContent = '';
        }
      }
  
      if (highlighted) qTextEl.innerHTML = highlightKeywordsHtml(q.question).html;
      else qTextEl.textContent = q.question;
    }
  
    function toggleKeywords() {
      if (!isHelperEnabled) return;
      const q = hooks.getCurrentQuestion();
      if (!q) return;
  
      keywordFlags[q.id] = !keywordFlags[q.id];
      applyQuestionText(q);
      hooks.onStateChange();
  
      if (keywordFlags[q.id]) {
        const resQ = highlightKeywordsHtml(q.question);
        const resS = q.stimulus ? highlightKeywordsHtml(q.stimulus) : { trapsFound: [] };
        const allTraps = Array.from(new Set([...resQ.trapsFound, ...resS.trapsFound]));
  
        const body = allTraps.length > 0
          ? `⚠️ Terdeteksi kata jebakan/negatif: ${allTraps.join(', ')}.\n\nKata jebakan ditandai MERAH, sedangkan angka, persentase, dan kata kuantor (Semua/Sebagian/Paling) ditandai KUNING.`
          : '✅ Kata kunci angka, persentase, dan kata pengunci logika (Semua/Sebagian/Paling) telah ditandai KUNING untuk membantu baca cepat.';
  
        activeTab = 'keywords';
        renderMessageDrawer('🔍 Sorot Kata Kunci & Jebakan', body, 'Klik tombol 🔍 Kunci lagi untuk mematikan sorotan.');
      } else if (activeTab === 'keywords') {
        closeDrawer();
      }
      updateButtonsUI();
    }
  
    // =========================================================
    // 3. ELIMINASI 50:50 & CORET MANUAL
    // =========================================================
    function getAutoEliminated(qId) {
      return eliminatedAuto[qId] || [];
    }
  
    function getManualStruck(qId) {
      return manualStruck[qId] || {};
    }
  
    function toggleManualStrike(label) {
      const q = hooks.getCurrentQuestion();
      if (!q) return;
      if (!manualStruck[q.id]) manualStruck[q.id] = {};
      manualStruck[q.id][label] = !manualStruck[q.id][label];
      hooks.onOptionsChanged([]);
      hooks.onStateChange();
    }
  
    function applyFiftyFifty() {
      if (!isHelperEnabled) return;
      const q = hooks.getCurrentQuestion();
      if (!q) return;
      if (eliminatedAuto[q.id] && eliminatedAuto[q.id].length > 0) return;
  
      let candidates = [];
      if (q.category === 'TKP') {
        // Buang 2 skor terendah (1 dan 2), sisakan skor 3, 4, 5
        candidates = [...q.options]
          .sort((a, b) => a.score - b.score)
          .slice(0, 2)
          .map(o => o.label);
      } else {
        const wrongs = q.options.filter(o => o.score < 5);
        for (let i = wrongs.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [wrongs[i], wrongs[j]] = [wrongs[j], wrongs[i]];
        }
        candidates = wrongs.slice(0, 2).map(o => o.label);
      }
  
      eliminatedAuto[q.id] = candidates;
      activeTab = '5050';
      hooks.onOptionsChanged(candidates);
      hooks.onStateChange();
      updateButtonsUI();
  
      const msg = q.category === 'TKP'
        ? `Opsi ${candidates.join(' dan ')} (2 pilihan skor terendah) telah dicoret.\nFokus bandingkan 3 pilihan terkuat (skor 3, 4, dan 5)!`
        : `Opsi ${candidates.join(' dan ')} telah dicoret sebagai pengecoh.\nSekarang fokus analisis 3 pilihan yang tersisa!`;
  
      renderMessageDrawer('✂️ Eliminasi 50:50 Aktif', msg, 'Bantuan ini tidak membocorkan kunci jawaban secara langsung.');
    }
  
    // =========================================================
    // 4. FALLBACK OFFLINE: CARA MERUMUS & SPOILER HALUS
    // =========================================================
    function buildOfflineFormula(q) {
      const sub = `${q.category} ${q.subtopic} ${q.question}`.toLowerCase();
  
      if (q.matrixData || /matriks|3×3|figural/.test(sub)) {
        return (
          '1. Gunakan Prinsip Distribusi Unik (Sudoku): cek tiap atribut terpisah per baris & kolom (Bentuk, Warna/Isian, Jumlah/Arah Panah).\n' +
          '2. Pastikan setiap atribut muncul tepat 1 kali pada baris 1 dan baris 2.\n' +
          '3. Pada baris terakhir, cari atribut yang belum muncul di kolom 1 dan kolom 2 untuk kotak [?].'
        );
      }
      if (/silogisme|premis|semua.*sebagian/.test(sub)) {
        return (
          '1. Gambar diagram himpunan atau panah di 📝 Papan Pena: A → B, B → C, C → bukan D.\n' +
          '2. Hukum Kuantor: Kombinasi "Semua" + "Sebagian" selalu menghasilkan kesimpulan berkuantor "Sebagian/Beberapa".\n' +
          '3. Jangan membalik arah implikasi dan jangan menambah asumsi di luar teks.'
        );
      }
      if (/induktif|generalisasi|tren data|pola/.test(sub)) {
        return (
          '1. Rangkum inti dari setiap poin fakta yang tersaji di stimulus.\n' +
          '2. Pilih payung simpulan umum yang mencakup seluruh fakta secara proporsional.\n' +
          '3. Coret opsi yang mengandung klaim absolut ("satu-satunya", "tidak akan pernah", "wajib dihapuskan").'
        );
      }
      if (/analitis|urutan|sesi|duduk|jadwal|moderator|meja/.test(sub)) {
        return (
          '1. Gambar kotak slot 1–2–3–4–5 di 📝 Papan Pena.\n' +
          '2. Metode Jangkar: isi posisi yang sudah 100% pasti terlebih dahulu.\n' +
          '3. Masukkan blok pasangan berdekatan, lalu gunakan syarat larangan untuk mengunci posisi sisa.'
        );
      }
      if (/kuantitatif|perbandingan|p\s*=|q\s*=|persen|%|√|akar|kecepatan|pekerja/.test(sub)) {
        return (
          '1. Hitung nilai P, Q, R satu per satu memakai 📝 Kalkulator Mini.\n' +
          '2. Trik Sisa Persen: jika sudah selesai x%, langsung kalikan (100% - x%) × Total.\n' +
          '3. Pecahan istimewa: 12,5% = 1/8 | 25% = 1/4 | 37,5% = 3/8 | 62,5% = 5/8 | 75% = 3/4.'
        );
      }
      if (/deret|angka selanjutnya|suku berikut/.test(sub)) {
        return (
          '1. Tulis selisih antar suku (+ atau -) di 📝 Papan Pena; cek tingkat ke-2 bila belum berpola.\n' +
          '2. Jika lonjakan tajam, cek pola perkalian/pembagian atau kuadrat (n², n³).\n' +
          '3. Jika naik-turun bergantian, pecah menjadi 2 deret (lompat 1 suku).'
        );
      }
      if (q.category === 'TWK') {
        if (/bahasa indonesia|paragraf|simpulan|kalimat efektif/.test(sub)) {
          return (
            '1. Kunci kalimat utama dan kalimat penegas ("Oleh karena itu / Jadi") di akhir paragraf.\n' +
            '2. Simpulan sah harus mencakup seluruh paragraf tanpa klaim berlebihan.\n' +
            '3. Eliminasi opsi berunsur kata ekstrem ("selalu", "hanya", "tidak lagi diperlukan", "seluruhnya").'
          );
        }
        if (/konsensus|uud|pasal|perda|nkri|pancasila|bhinneka/.test(sub)) {
          return (
            '1. Temukan konflik konstitusionalnya (kewenangan pusat vs daerah, hierarki UU, atau hak warga).\n' +
            '2. Kaitkan dengan prinsip UUD NRI 1945 & sistem Negara Kesatuan (aturan daerah tidak boleh melampaui UU nasional).\n' +
            '3. Pisahkan dampak ekonomi/teknis dari pelanggaran prinsip hukum dasar.'
          );
        }
        return (
          '1. Cek aspek yang ditanyakan (Nasionalisme = persatuan/inklusivitas, Integritas = jujur & taat aturan, Bela Negara = pengabdian melampaui tugas rutin).\n' +
          '2. Pisahkan opsi yang hanya tugas teknis biasa dari nilai kebangsaan inti.\n' +
          '3. Pilih langkah yang adil, sah secara hukum, dan berpihak pada kepentingan bangsa.'
        );
      }
      if (q.category === 'TKP') {
        return (
          `1. Kunci Skor 5 TKP (BerAKHLAK) pada aspek "${q.subtopic}":\n` +
          '2. Eliminasi opsi pasif, kaku menolak tanpa solusi, menghindar, atau membuat rekan bergantung.\n' +
          '3. Bandingkan 2 opsi terbaik: skor 5 menggabungkan INISIATIF PROAKTIF + SOLUSI MANDIRI/KOLABORATIF + TAAT ATURAN.'
        );
      }
      return (
        '1. Baca kalimat terakhir soal terlebih dahulu untuk mengunci inti pertanyaan.\n' +
        '2. Aktifkan 🔍 Kunci agar angka dan kata pengecualian langsung terlihat.\n' +
        '3. Gunakan ✂️ 50:50 atau coret opsi lemah secara manual sebelum memilih.'
      );
    }
  
    function buildOfflineSpoiler(q) {
      const fullText = `${q.stimulus || ''} ${q.question}`;
      const hasNegTrap = /\b(kecuali|bukan|tidak|selain|kelemahan|yang salah)\b/i.test(fullText);
      const extremeCount = (q.options || []).filter(o =>
        /\b(satu-satunya|selalu|tidak akan pernah|hanya terjadi|tidak lagi diperlukan|harus dialihkan sepenuhnya|wajib segera dihapuskan)\b/i.test(o.text)
      ).length;
  
      const lines = [];
      if (hasNegTrap) {
        lines.push('⚠️ Waspada Jebakan: Soal memuat unsur pengecualian/kelemahan — pastikan pilihanmu menjawab tepat sesuai sudut pandang penanya.');
      }
  
      if (q.category === 'TWK') {
        lines.push(`👀 Clue Konsep (${q.subtopic}): Hindari opsi yang sekadar terdengar baik di ranah teknis/administrasi biasa. Cari opsi yang menyentuh akar nilai ${q.subtopic} secara sah dan menyeluruh.`);
      } else if (q.category === 'TIU') {
        if (q.matrixData) {
          lines.push('👀 Clue Matriks: Cek atribut satu per satu di baris terakhir (bentuk → warna → panah). Biasanya 2 atribut pertama sudah langsung menyisakan 1–2 opsi!');
        } else {
          lines.push(`👀 Clue Logika (${q.subtopic}): Kunci syarat paling pasti lebih dulu, lalu uji ke semua syarat lain tanpa menambah asumsi di luar teks.`);
        }
      } else {
        lines.push(`👀 Clue TKP (${q.subtopic}): Di antara opsi yang sama-sama positif, skor 5 bukan sekadar "lapor atasan" atau "kerjakan sendiri", melainkan solusi aktif yang tuntas dan memberdayakan.`);
      }
  
      if (extremeCount >= 2) {
        lines.push(`💡 Hint Eliminasi: Ada ${extremeCount} opsi berklaim mutlak/ekstrem — dalam standar BKN 2026 opsi jenis ini hampir selalu pengecoh.`);
      }
      return lines.join('\n\n');
    }
  
    // =========================================================
    // 5. TOGGLE TAB BANTUAN (RUMUS, SPOILER, CORETAN)
    // =========================================================
    async function toggleTab(tab) {
      if (!isHelperEnabled) return;
      const q = hooks.getCurrentQuestion();
      if (!q) return;
  
      if (activeTab === tab) {
        closeDrawer();
        return;
      }
  
      activeTab = tab;
      updateButtonsUI();
      if (!cache[q.id]) cache[q.id] = {};
  
      if (tab === 'scratch') {
        renderScratchDrawer(q);
        return;
      }
  
      if (tab === 'formula') {
        if (cache[q.id].formula) {
          renderMessageDrawer('📐 Cara Merumus & Langkah Pengerjaan', cache[q.id].formula.text, cache[q.id].formula.note);
          return;
        }
  
        const hasKey = window.SKDData && Boolean(window.SKDData.getApiKey());
        if (!hasKey || !window.SKDAI) {
          const text = buildOfflineFormula(q);
          cache[q.id].formula = {
            text,
            note: 'Mode Offline • Atur Gemini API Key (⚙️ AI & Paket) untuk rumus kontekstual per soal.'
          };
          renderMessageDrawer('📐 Cara Merumus & Langkah Pengerjaan', text, cache[q.id].formula.note);
          return;
        }
  
        renderMessageDrawer('📐 Cara Merumus & Langkah Pengerjaan', '⏳ Menyusun cara merumus via Gemini 3.5 Flash-Lite...', '');
        const aiRes = await window.SKDAI.fetchFormulaHint(q);
  
        if (aiRes && aiRes.text) {
          cache[q.id].formula = {
            text: aiRes.text,
            note: `✨ Dianalisis ${aiRes.modelUsed} • Hasil akhir sengaja disembunyikan agar kamu berlatih mandiri.`
          };
        } else {
          cache[q.id].formula = {
            text: buildOfflineFormula(q),
            note: 'Mode Cadangan Lokal • Kerangka pengerjaan sesuai sub-materi.'
          };
        }
  
        if (hooks.getCurrentQuestion()?.id === q.id && activeTab === 'formula') {
          renderMessageDrawer('📐 Cara Merumus & Langkah Pengerjaan', cache[q.id].formula.text, cache[q.id].formula.note);
        }
        return;
      }
  
      if (tab === 'spoiler') {
        if (cache[q.id].spoiler) {
          renderMessageDrawer('👀 Spoiler Halus (Clue Konsep)', cache[q.id].spoiler.text, cache[q.id].spoiler.note);
          return;
        }
  
        const hasKey = window.SKDData && Boolean(window.SKDData.getApiKey());
        if (!hasKey || !window.SKDAI) {
          const text = buildOfflineSpoiler(q);
          cache[q.id].spoiler = {
            text,
            note: 'Mode Offline • Atur Gemini API Key untuk spoiler kontekstual per soal.'
          };
          renderMessageDrawer('👀 Spoiler Halus (Clue Konsep)', text, cache[q.id].spoiler.note);
          return;
        }
  
        renderMessageDrawer('👀 Spoiler Halus (Clue Konsep)', '⏳ Meracik clue halus tanpa membocorkan jawaban...', '');
        const aiRes = await window.SKDAI.fetchSubtleSpoiler(q);
  
        if (aiRes && aiRes.text) {
          cache[q.id].spoiler = {
            text: aiRes.text,
            note: `✨ Clue Halus (${aiRes.modelUsed}) • Tetap butuh analisismu untuk menentukan pilihan tepat.`
          };
        } else {
          cache[q.id].spoiler = {
            text: buildOfflineSpoiler(q),
            note: 'Mode Cadangan Lokal • Strategi eliminasi tanpa bocor jawaban.'
          };
        }
  
        if (hooks.getCurrentQuestion()?.id === q.id && activeTab === 'spoiler') {
          renderMessageDrawer('👀 Spoiler Halus (Clue Konsep)', cache[q.id].spoiler.text, cache[q.id].spoiler.note);
        }
      }
    }
  
    function renderMessageDrawer(title, bodyText, noteText) {
      const drawer = document.getElementById('helperDrawer');
      if (!drawer) return;
      detachCanvas();
      drawer.classList.remove('hidden');
      drawer.innerHTML =
        `<div class="drawer-head">` +
        `<span class="drawer-title">${esc(title)}</span>` +
        `<button type="button" class="drawer-close" id="btnCloseDrawer">✕</button>` +
        `</div>` +
        `<div class="drawer-body">${esc(bodyText)}</div>` +
        (noteText ? `<div class="drawer-note">${esc(noteText)}</div>` : '');
  
      const closeBtn = document.getElementById('btnCloseDrawer');
      if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    }
  
    function closeDrawer() {
      detachCanvas();
      activeTab = '';
      const drawer = document.getElementById('helperDrawer');
      if (drawer) {
        drawer.classList.add('hidden');
        drawer.innerHTML = '';
      }
      updateButtonsUI();
    }
  
    function updateButtonsUI() {
      const q = hooks.getCurrentQuestion();
      const btnFormula = document.getElementById('btnHelperFormula');
      const btnSpoiler = document.getElementById('btnHelperSpoiler');
      const btn5050 = document.getElementById('btnHelper5050');
      const btnKw = document.getElementById('btnHelperKeywords');
      const btnScratch = document.getElementById('btnHelperScratch');
  
      if (btnFormula) btnFormula.className = `h-btn ${activeTab === 'formula' ? 'active' : ''}`;
      if (btnSpoiler) btnSpoiler.className = `h-btn ${activeTab === 'spoiler' ? 'active-amber' : ''}`;
      if (btnScratch) btnScratch.className = `h-btn ${activeTab === 'scratch' ? 'active-ok' : ''}`;
  
      const kwOn = q ? Boolean(keywordFlags[q.id]) : false;
      if (btnKw) btnKw.className = `h-btn ${kwOn ? 'active-amber' : ''}`;
  
      const done5050 = q ? Boolean(eliminatedAuto[q.id] && eliminatedAuto[q.id].length > 0) : false;
      if (btn5050) {
        btn5050.disabled = done5050;
        btn5050.className = `h-btn ${done5050 ? 'active' : ''}`;
      }
    }
  
    function onQuestionChanged(q) {
      updateStopwatchUI();
      applyQuestionText(q);
      if (isHelperEnabled && activeTab === 'scratch') {
        renderScratchDrawer(q);
      } else if (activeTab) {
        closeDrawer();
      }
      updateButtonsUI();
    }
  
    // =========================================================
    // 6. KALKULATOR MINI + PAPAN CORETAN PENA + CATATAN TEKS
    // =========================================================
    function evaluateSafeCalc(raw) {
      let expr = String(raw || '').trim();
      if (!expr) return { ok: false, display: '= 0', value: null };
  
      expr = expr
        .replace(/,/g, '.')
        .replace(/[×xX]/g, '*')
        .replace(/[÷:]/g, '/')
        .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)')
        .replace(/\^/g, '**')
        .replace(/√\s*\(/g, 'Math.sqrt(')
        .replace(/√\s*(\d+(?:\.\d+)?)/g, 'Math.sqrt($1)')
        .replace(/sqrt\s*\(/gi, 'Math.sqrt(');
  
      const checkOnlyMath = expr.replace(/Math\.sqrt/g, '');
      if (!/^[0-9+\-*/().\s]+$/.test(checkOnlyMath)) {
        return { ok: false, display: '…', value: null };
      }
  
      try {
        const val = new Function(`return (${expr})`)();
        if (typeof val === 'number' && isFinite(val)) {
          const rounded = Math.round(val * 10000) / 10000;
          return { ok: true, display: `= ${rounded}`, value: rounded };
        }
      } catch (e) {}
      return { ok: false, display: '…', value: null };
    }
  
    function renderScratchDrawer(q) {
      const drawer = document.getElementById('helperDrawer');
      if (!drawer || !q) return;
  
      detachCanvas();
      const num = hooks.getCurrentIndex() + 1;
      const savedCalc = calcExpr[q.id] || '';
      const savedNote = notes[q.id] || '';
      const initEval = evaluateSafeCalc(savedCalc);
  
      drawer.classList.remove('hidden');
      drawer.innerHTML =
        `<div class="drawer-head">` +
        `<span class="drawer-title">📝 Kalkulator &amp; Coretan (No. ${num})</span>` +
        `<button type="button" class="drawer-close" id="btnCloseDrawer">✕</button>` +
        `</div>` +
        `<div class="scratch-stack">` +
        // Kalkulator Mini
        `  <div class="calc-box">` +
        `    <div class="calc-input-row">` +
        `      <input type="text" id="miniCalcInput" class="calc-input" value="${esc(savedCalc)}" placeholder="Hitung cepat: 2.5*48 | 200*62.5% | √14400+5" autocomplete="off" />` +
        `      <span id="miniCalcResult" class="calc-res">${esc(initEval.display)}</span>` +
        `    </div>` +
        `    <div class="calc-keys">` +
        `      <button type="button" class="calc-key" data-calc-tok="%">%</button>` +
        `      <button type="button" class="calc-key" data-calc-tok="√(">√</button>` +
        `      <button type="button" class="calc-key" data-calc-tok="^2">x²</button>` +
        `      <button type="button" class="calc-key" data-calc-tok="(">(</button>` +
        `      <button type="button" class="calc-key" data-calc-tok=")">)</button>` +
        `      <button type="button" class="calc-key danger" id="btnCalcClear">C</button>` +
        `      <button type="button" class="calc-copy-btn" id="btnCalcCopy">↓ Ke Teks</button>` +
        `    </div>` +
        `  </div>` +
        // Switcher Papan Pena vs Catatan Teks
        `  <div class="scratch-mode-bar">` +
        `    <div class="scratch-seg">` +
        `      <button type="button" id="btnSubPen" class="scratch-seg-btn ${scratchSubMode === 'pen' ? 'active' : ''}">✏️ Papan Pena (Gambar)</button>` +
        `      <button type="button" id="btnSubText" class="scratch-seg-btn ${scratchSubMode === 'text' ? 'active' : ''}">⌨️ Catatan Teks</button>` +
        `    </div>` +
        `    <span class="helper-tip">Tersimpan otomatis per nomor</span>` +
        `  </div>` +
        // Area Papan Pena
        `  <div id="penPaneWrap" class="${scratchSubMode === 'pen' ? '' : 'hidden'}">` +
        `    <div class="pen-toolbar">` +
        `      <div class="pen-group">` +
        `        <button type="button" class="pen-swatch ${penTool === 'pen' && penColorKey === 'ink' ? 'active' : ''}" data-pen-color="ink" style="background:${resolveInkColor('ink')}" title="Tinta Utama"></button>` +
        `        <button type="button" class="pen-swatch ${penTool === 'pen' && penColorKey === 'blue' ? 'active' : ''}" data-pen-color="blue" style="background:#2563eb" title="Biru"></button>` +
        `        <button type="button" class="pen-swatch ${penTool === 'pen' && penColorKey === 'red' ? 'active' : ''}" data-pen-color="red" style="background:#e11d48" title="Merah"></button>` +
        `        <button type="button" class="pen-swatch ${penTool === 'pen' && penColorKey === 'green' ? 'active' : ''}" data-pen-color="green" style="background:#059669" title="Hijau"></button>` +
        `        <button type="button" id="btnPenThin" class="pen-tool-btn ${penTool === 'pen' && penSize <= 2.5 ? 'active' : ''}" title="Pena Tipis">•</button>` +
        `        <button type="button" id="btnPenBold" class="pen-tool-btn ${penTool === 'pen' && penSize > 2.5 ? 'active' : ''}" title="Pena Tebal">●</button>` +
        `        <button type="button" id="btnPenEraser" class="pen-tool-btn ${penTool === 'eraser' ? 'active' : ''}" title="Penghapus">🧽</button>` +
        `      </div>` +
        `      <div class="pen-group">` +
        `        <button type="button" id="btnPenUndo" class="pen-tool-btn" title="Batalkan 1 goresan">↩ Undo</button>` +
        `        <button type="button" id="btnPenExpand" class="pen-tool-btn" title="Perbesar / perkecil papan">${canvasExpanded ? '↕ Kecilkan' : '↕ Perluas'}</button>` +
        `        <button type="button" id="btnPenClear" class="pen-tool-btn danger" title="Bersihkan seluruh papan">🗑️</button>` +
        `      </div>` +
        `    </div>` +
        `    <div class="pen-canvas-wrap">` +
        `      <canvas id="skdPenCanvas" class="pen-canvas ${canvasExpanded ? 'expanded' : ''} ${penTool === 'eraser' ? 'eraser-mode' : ''}"></canvas>` +
        `      <span class="pen-watermark">Coret bebas pakai jari / stylus / mouse</span>` +
        `    </div>` +
        `  </div>` +
        // Area Catatan Teks
        `  <div id="textPaneWrap" class="${scratchSubMode === 'text' ? '' : 'hidden'}">` +
        `    <div class="scratch-head">` +
        `      <span>Templat Cepat:</span>` +
        `      <div class="tpl-group">` +
        `        <button type="button" class="tpl-btn" data-tpl="1: _ | 2: _ | 3: _ | 4: _ | 5: _">+ Slot 1-5</button>` +
        `        <button type="button" class="tpl-btn" data-tpl="P = &#10;Q = &#10;R = ">+ P/Q/R</button>` +
        `        <button type="button" class="tpl-btn" data-tpl="A → B | B → C">+ Premis</button>` +
        `      </div>` +
        `    </div>` +
        `    <textarea id="miniScratchInput" class="scratch-area" placeholder="Tulis skema silogisme, urutan duduk, atau catatan angka...">${esc(savedNote)}</textarea>` +
        `  </div>` +
        `</div>`;
  
      bindScratchEvents(q);
    }
  
    function bindScratchEvents(q) {
      const closeBtn = document.getElementById('btnCloseDrawer');
      if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  
      // Kalkulator Mini
      const calcIn = document.getElementById('miniCalcInput');
      const calcOut = document.getElementById('miniCalcResult');
  
      const updateCalc = val => {
        calcExpr[q.id] = val;
        const res = evaluateSafeCalc(val);
        if (calcOut) calcOut.textContent = res.display;
        hooks.onStateChange();
      };
  
      if (calcIn) {
        calcIn.addEventListener('input', () => updateCalc(calcIn.value));
      }
  
      document.querySelectorAll('[data-calc-tok]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!calcIn) return;
          calcIn.value += btn.dataset.calcTok;
          calcIn.focus();
          updateCalc(calcIn.value);
        });
      });
  
      const btnCalcClear = document.getElementById('btnCalcClear');
      if (btnCalcClear) {
        btnCalcClear.addEventListener('click', () => {
          if (!calcIn) return;
          calcIn.value = '';
          calcIn.focus();
          updateCalc('');
        });
      }
  
      const btnCalcCopy = document.getElementById('btnCalcCopy');
      if (btnCalcCopy) {
        btnCalcCopy.addEventListener('click', () => {
          if (!calcIn) return;
          const res = evaluateSafeCalc(calcIn.value);
          if (!res.ok) {
            hooks.showToast('Masukkan hitungan yang valid terlebih dahulu.');
            return;
          }
          const line = `${calcIn.value.trim()} = ${res.value}`;
          notes[q.id] = notes[q.id] ? `${notes[q.id]}\n${line}` : line;
          const area = document.getElementById('miniScratchInput');
          if (area) area.value = notes[q.id];
          hooks.onStateChange();
          hooks.showToast(`Disalin ke Catatan Teks: ${line}`);
        });
      }
  
      // Sub-tab switcher: Papan Pena vs Catatan Teks
      const btnSubPen = document.getElementById('btnSubPen');
      const btnSubText = document.getElementById('btnSubText');
      if (btnSubPen) {
        btnSubPen.addEventListener('click', () => {
          scratchSubMode = 'pen';
          renderScratchDrawer(q);
        });
      }
      if (btnSubText) {
        btnSubText.addEventListener('click', () => {
          scratchSubMode = 'text';
          renderScratchDrawer(q);
        });
      }
  
      // Catatan Teks
      const area = document.getElementById('miniScratchInput');
      if (area) {
        area.addEventListener('input', () => {
          notes[q.id] = area.value;
          hooks.onStateChange();
        });
      }
      document.querySelectorAll('[data-tpl]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!area) return;
          const tpl = btn.dataset.tpl;
          area.value = area.value ? `${area.value}\n${tpl}` : tpl;
          notes[q.id] = area.value;
          area.focus();
          hooks.onStateChange();
        });
      });
  
      // Papan Pena Controls
      if (scratchSubMode === 'pen') {
        document.querySelectorAll('[data-pen-color]').forEach(btn => {
          btn.addEventListener('click', () => {
            penTool = 'pen';
            penColorKey = btn.dataset.penColor;
            syncPenToolbarUI();
          });
        });
  
        const btnThin = document.getElementById('btnPenThin');
        const btnBold = document.getElementById('btnPenBold');
        const btnEraser = document.getElementById('btnPenEraser');
        const btnUndo = document.getElementById('btnPenUndo');
        const btnExpand = document.getElementById('btnPenExpand');
        const btnClear = document.getElementById('btnPenClear');
  
        if (btnThin) {
          btnThin.addEventListener('click', () => {
            penTool = 'pen';
            penSize = 2.2;
            syncPenToolbarUI();
          });
        }
        if (btnBold) {
          btnBold.addEventListener('click', () => {
            penTool = 'pen';
            penSize = 5.0;
            syncPenToolbarUI();
          });
        }
        if (btnEraser) {
          btnEraser.addEventListener('click', () => {
            penTool = penTool === 'eraser' ? 'pen' : 'eraser';
            syncPenToolbarUI();
          });
        }
        if (btnUndo) {
          btnUndo.addEventListener('click', () => {
            const list = drawings[q.id];
            if (list && list.length > 0) {
              list.pop();
              redrawPenCanvas(q.id);
              hooks.onStateChange();
            }
          });
        }
        if (btnExpand) {
          btnExpand.addEventListener('click', () => {
            canvasExpanded = !canvasExpanded;
            renderScratchDrawer(q);
          });
        }
        if (btnClear) {
          btnClear.addEventListener('click', () => {
            drawings[q.id] = [];
            redrawPenCanvas(q.id);
            hooks.onStateChange();
          });
        }
  
        setupPenCanvas(q.id);
      }
    }
  
    function syncPenToolbarUI() {
      document.querySelectorAll('[data-pen-color]').forEach(btn => {
        const active = penTool === 'pen' && btn.dataset.penColor === penColorKey;
        btn.classList.toggle('active', active);
        if (btn.dataset.penColor === 'ink') {
          btn.style.background = resolveInkColor('ink');
        }
      });
      const btnThin = document.getElementById('btnPenThin');
      const btnBold = document.getElementById('btnPenBold');
      const btnEraser = document.getElementById('btnPenEraser');
      if (btnThin) btnThin.classList.toggle('active', penTool === 'pen' && penSize <= 2.5);
      if (btnBold) btnBold.classList.toggle('active', penTool === 'pen' && penSize > 2.5);
      if (btnEraser) btnEraser.classList.toggle('active', penTool === 'eraser');
      if (activeCanvas) activeCanvas.classList.toggle('eraser-mode', penTool === 'eraser');
    }
  
    // =========================================================
    // ENGINE KANVAS PENA VECTOR (RINGAN, HIGH-DPI & SENTUH MULUS)
    // =========================================================
    function setupPenCanvas(qId) {
      const canvas = document.getElementById('skdPenCanvas');
      if (!canvas) return;
  
      activeCanvas = canvas;
      activeCtx = canvas.getContext('2d');
  
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(260, Math.floor(rect.width || 320));
      const cssH = canvasExpanded ? 300 : 190;
  
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      activeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  
      redrawPenCanvas(qId);
  
      const getPos = e => {
        const r = canvas.getBoundingClientRect();
        return {
          x: Math.round((e.clientX - r.left) * 10) / 10,
          y: Math.round((e.clientY - r.top) * 10) / 10
        };
      };
  
      const onDown = e => {
        e.preventDefault();
        if (canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        }
        isDrawingStroke = true;
        const pt = getPos(e);
        activeStroke = {
          tool: penTool,
          colorKey: penColorKey,
          size: penTool === 'eraser' ? 16 : penSize,
          points: [pt]
        };
        if (!drawings[qId]) drawings[qId] = [];
        drawings[qId].push(activeStroke);
        // Batasi maksimal 90 goresan per soal agar penyimpanan lokal tetap super ringan
        if (drawings[qId].length > 90) drawings[qId].shift();
        drawSingleStrokeSegment(activeStroke, 0);
      };
  
      const onMove = e => {
        if (!isDrawingStroke || !activeStroke) return;
        e.preventDefault();
        const pt = getPos(e);
        const pts = activeStroke.points;
        const prev = pts[pts.length - 1];
        if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.8) return;
        pts.push(pt);
        drawSingleStrokeSegment(activeStroke, pts.length - 1);
      };
  
      const onUp = () => {
        if (!isDrawingStroke) return;
        isDrawingStroke = false;
        activeStroke = null;
        hooks.onStateChange();
      };
  
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
    }
  
    function drawSingleStrokeSegment(stroke, idx) {
      if (!activeCtx || !stroke || !stroke.points.length) return;
      const pts = stroke.points;
  
      activeCtx.save();
      activeCtx.lineCap = 'round';
      activeCtx.lineJoin = 'round';
      activeCtx.lineWidth = stroke.size;
  
      if (stroke.tool === 'eraser') {
        activeCtx.globalCompositeOperation = 'destination-out';
        activeCtx.strokeStyle = 'rgba(0,0,0,1)';
        activeCtx.fillStyle = 'rgba(0,0,0,1)';
      } else {
        activeCtx.globalCompositeOperation = 'source-over';
        const col = resolveInkColor(stroke.colorKey);
        activeCtx.strokeStyle = col;
        activeCtx.fillStyle = col;
      }
  
      if (pts.length === 1 || idx === 0) {
        activeCtx.beginPath();
        activeCtx.arc(pts[0].x, pts[0].y, stroke.size / 2, 0, Math.PI * 2);
        activeCtx.fill();
      } else {
        const p1 = pts[idx - 1];
        const p2 = pts[idx];
        activeCtx.beginPath();
        activeCtx.moveTo(p1.x, p1.y);
        activeCtx.lineTo(p2.x, p2.y);
        activeCtx.stroke();
      }
      activeCtx.restore();
    }
  
    function redrawPenCanvas(qId) {
      if (!activeCanvas || !activeCtx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      activeCtx.save();
      activeCtx.setTransform(1, 0, 0, 1, 0, 0);
      activeCtx.clearRect(0, 0, activeCanvas.width, activeCanvas.height);
      activeCtx.restore();
      activeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  
      const list = drawings[qId] || [];
      for (let s = 0; s < list.length; s++) {
        const stroke = list[s];
        if (!stroke || !stroke.points || stroke.points.length === 0) continue;
  
        activeCtx.save();
        activeCtx.lineCap = 'round';
        activeCtx.lineJoin = 'round';
        activeCtx.lineWidth = stroke.size;
  
        if (stroke.tool === 'eraser') {
          activeCtx.globalCompositeOperation = 'destination-out';
          activeCtx.strokeStyle = 'rgba(0,0,0,1)';
          activeCtx.fillStyle = 'rgba(0,0,0,1)';
        } else {
          activeCtx.globalCompositeOperation = 'source-over';
          const col = resolveInkColor(stroke.colorKey);
          activeCtx.strokeStyle = col;
          activeCtx.fillStyle = col;
        }
  
        if (stroke.points.length === 1) {
          activeCtx.beginPath();
          activeCtx.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
          activeCtx.fill();
        } else {
          activeCtx.beginPath();
          activeCtx.moveTo(stroke.points[0].x, stroke.points[0].y);
          for (let k = 1; k < stroke.points.length; k++) {
            activeCtx.lineTo(stroke.points[k].x, stroke.points[k].y);
          }
          activeCtx.stroke();
        }
        activeCtx.restore();
      }
    }
  
    function detachCanvas() {
      isDrawingStroke = false;
      activeStroke = null;
      activeCanvas = null;
      activeCtx = null;
    }
  
    function refreshCanvasTheme() {
      const q = hooks.getCurrentQuestion();
      if (q && activeCanvas) {
        syncPenToolbarUI();
        redrawPenCanvas(q.id);
      }
    }
  
    return {
      init,
      resetState,
      exportState,
      importState,
      setEnabled,
      formatMMSS,
      startStopwatch,
      stopStopwatch,
      updateStopwatchUI,
      getTimeSpent,
      getAverageTimeSpent,
      applyQuestionText,
      onQuestionChanged,
      getAutoEliminated,
      getManualStruck,
      toggleManualStrike,
      toggleTab,
      applyFiftyFifty,
      toggleKeywords,
      closeDrawer,
      updateButtonsUI,
      refreshCanvasTheme
    };
  })();