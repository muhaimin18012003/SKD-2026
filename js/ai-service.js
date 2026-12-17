/* =========================================================
   JS/AI-SERVICE.JS — MESIN GEMINI (VERIFIED & VARIATIVE SKD)
   ========================================================= */

window.SKDAI = (function () {
  const DISCOVERED_CACHE_KEY = 'skd2026_discovered_models_v5';
  const API_BASE = ['https:', '', 'generativelanguage.googleapis.com', 'v1beta'].join('/');

  const PREFERRED_ORDER = [
    'gemini-3.5-flash',
    'gemini-2.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite'
  ];

  function getApiKey() {
    return window.SKDData ? window.SKDData.getApiKey() : '';
  }

  function normalizeModelName(rawName) {
    return String(rawName || '').replace(/^models\//i, '').trim();
  }

  function scoreModelCandidate(name) {
    const lower = name.toLowerCase();
    const idx = PREFERRED_ORDER.findIndex(p => lower === p || lower.startsWith(p + '-'));
    if (idx !== -1) return idx;
    if (lower.includes('3.5-flash') && !lower.includes('lite')) return 0;
    if (lower.includes('2.5-flash') && !lower.includes('lite')) return 1;
    if (lower.includes('3.5-flash-lite')) return 2;
    if (lower.includes('flash-lite')) return 3;
    if (lower.includes('flash')) return 4;
    return 99;
  }

  async function discoverAvailableModels(apiKey, forceRefresh = false) {
    if (!forceRefresh) {
      try {
        const cached = JSON.parse(sessionStorage.getItem(DISCOVERED_CACHE_KEY) || 'null');
        if (cached && cached.keyTail === apiKey.slice(-6) && Array.isArray(cached.models) && cached.models.length > 0) {
          return cached.models;
        }
      } catch (e) {}
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(`${API_BASE}/models?key=${encodeURIComponent(apiKey)}`, {
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `HTTP ${res.status}`);
      }

      const json = await res.json();
      const list = Array.isArray(json.models) ? json.models : [];

      const supported = list
        .filter(m => {
          const methods = m.supportedGenerationMethods || [];
          const name = normalizeModelName(m.name).toLowerCase();
          const hasGenerate = methods.length === 0 || methods.includes('generateContent');
          return (
            hasGenerate &&
            name.includes('gemini') &&
            !name.includes('embedding') &&
            !name.includes('imagen') &&
            !name.includes('image') &&
            !name.includes('tts') &&
            !name.includes('transcribe') &&
            !name.includes('veo') &&
            !name.includes('robotics')
          );
        })
        .map(m => normalizeModelName(m.name))
        .sort((a, b) => scoreModelCandidate(a) - scoreModelCandidate(b));

      const unique = Array.from(new Set(supported));
      try {
        sessionStorage.setItem(
          DISCOVERED_CACHE_KEY,
          JSON.stringify({ keyTail: apiKey.slice(-6), models: unique })
        );
      } catch (e) {}

      return unique;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async function getModelQueue() {
    const selected = window.SKDData ? normalizeModelName(window.SKDData.getModel()) : 'gemini-2.5-flash';
    const apiKey = getApiKey();
    let available = [];

    if (apiKey && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      try {
        available = await discoverAvailableModels(apiKey, false);
      } catch (e) {}
    }

    const queue = [];
    if (available.length > 0) {
      if (selected && available.includes(selected)) {
        queue.push(selected);
      }
      available.forEach(m => {
        if (!queue.includes(m)) queue.push(m);
      });
    } else {
      if (selected) queue.push(selected);
      PREFERRED_ORDER.forEach(m => {
        if (!queue.includes(m)) queue.push(m);
      });
    }

    return queue.slice(0, 4);
  }

  function stripMarkdownFences(rawText) {
    return String(rawText || '')
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();
  }

  function extractJsonPayload(rawText) {
    const clean = stripMarkdownFences(rawText);
    try {
      return JSON.parse(clean);
    } catch (e) {
      const firstArr = clean.indexOf('[');
      const lastArr = clean.lastIndexOf(']');
      if (firstArr !== -1 && lastArr > firstArr) {
        return JSON.parse(clean.slice(firstArr, lastArr + 1));
      }
      const firstObj = clean.indexOf('{');
      const lastObj = clean.lastIndexOf('}');
      if (firstObj !== -1 && lastObj > firstObj) {
        return JSON.parse(clean.slice(firstObj, lastObj + 1));
      }
      throw e;
    }
  }

  function isAuthError(status, message) {
    const msg = String(message || '').toLowerCase();
    return (
      status === 401 ||
      status === 403 ||
      msg.includes('api key not valid') ||
      msg.includes('api_key_invalid') ||
      msg.includes('permission_denied')
    );
  }

  async function callGeminiJson(promptText, temperature = 0.45, timeoutMs = 42000) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Perangkat sedang Offline. Hubungkan internet untuk memakai fitur AI.');
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      throw new Error('API Key Gemini belum diatur.');
    }

    const models = await getModelQueue();
    const payload = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json'
      }
    };

    let lastError = null;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const url = `${API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify(payload)
        });
        clearTimeout(timer);

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          const rawMsg = errBody?.error?.message || `HTTP ${res.status}`;
          lastError = new Error(`[${model} • HTTP ${res.status}] ${rawMsg}`);

          if (isAuthError(res.status, rawMsg)) {
            throw new Error('API Key Gemini tidak valid atau belum aktif. Cek kembali di menu AI & Paket.');
          }
          continue;
        }

        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts
          ?.map(p => p.text || '')
          .join('')
          .trim();

        if (!rawText) {
          lastError = new Error(`[${model}] Respons AI kosong.`);
          continue;
        }

        const parsed = extractJsonPayload(rawText);
        if (window.SKDData && window.SKDData.getModel() !== model) {
          window.SKDData.saveModel(model);
        }
        return { data: parsed, modelUsed: model };
      } catch (err) {
        clearTimeout(timer);
        if (err && err.message && err.message.includes('API Key Gemini tidak valid')) {
          throw err;
        }
        lastError = err && err.name === 'AbortError'
          ? new Error(`[${model}] Waktu habis (${Math.round(timeoutMs / 1000)}d). Coba lagi.`)
          : err;
      }
    }

    throw lastError || new Error('Gagal terhubung ke Gemini AI.');
  }

  function normalizeQuestionList(rawArray, idPrefix = 'ai') {
    const arr = Array.isArray(rawArray)
      ? rawArray
      : (rawArray && Array.isArray(rawArray.questions) ? rawArray.questions : null);

    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error('Format soal harus berupa array JSON berisi minimal 1 soal.');
    }

    const letters = ['A', 'B', 'C', 'D', 'E'];

    return arr.map((item, idx) => {
      if (!item || !item.category || !item.question || !Array.isArray(item.options) || item.options.length < 4) {
        throw new Error(`Soal ke-${idx + 1} tidak lengkap (wajib punya category, question, dan options).`);
      }

      const cat = String(item.category).toUpperCase().trim();
      const validCat = ['TWK', 'TIU', 'TKP'].includes(cat) ? cat : 'TWK';

      const cleanOpts = item.options.slice(0, 5).map((opt, oIdx) => ({
        label: String(opt.label || letters[oIdx]).toUpperCase().trim().charAt(0) || letters[oIdx],
        text: String(opt.text || '').trim(),
        score: Number.isFinite(Number(opt.score)) ? Number(opt.score) : 0
      }));

      // Pastikan TWK & TIU hanya punya tepat 1 opsi bernilai 5 dan 4 opsi bernilai 0
      if (validCat === 'TWK' || validCat === 'TIU') {
        let foundFive = false;
        cleanOpts.forEach(o => {
          if (o.score === 5 && !foundFive) {
            foundFive = true;
          } else {
            o.score = 0;
          }
        });
        if (!foundFive && cleanOpts.length > 0) {
          cleanOpts[0].score = 5;
        }
      } else if (!cleanOpts.some(o => o.score === 5) && cleanOpts.length > 0) {
        cleanOpts[0].score = 5;
      }

      return {
        id: `${idPrefix}-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        category: validCat,
        subtopic: String(item.subtopic || 'HOTS 2026').trim(),
        stimulus: String(item.stimulus || '').trim(),
        matrixData: Array.isArray(item.matrixData) ? item.matrixData : null,
        question: String(item.question).trim(),
        options: cleanOpts,
        explanation: String(item.explanation || 'Pembahasan konsep belum tersedia.').trim(),
        secretTrick: String(item.secretTrick || 'Identifikasi kata kunci inti dan eliminasi opsi ekstrem.').trim()
      };
    });
  }

  async function generateExamSet(existingBank = []) {
    const seed = Math.floor(Math.random() * 999999);

    // Bank variasi subtopik agar setiap generate memakai rumus & tipe soal yang berbeda
    const twkPool = [
      'Nasionalisme dalam Kasus Globalisasi',
      'Integritas & Konflik Kepentingan ASN',
      'Bela Negara Non-Militer & Siber',
      'Empat Konsensus: Pancasila & UUD 1945',
      'Bahasa Indonesia: Kalimat Efektif & Paragraf Padu',
      'Bhineka Tunggal Ika & Moderasi Sosial',
      'Sejarah Pergerakan & Ketatanegaraan RI',
      'Etika Publik & Anti Korupsi'
    ];
    const tiuPool = [
      'Aritmatika Sosial (Diskon/Untung-Rugi/Bunga)',
      'Perbandingan Senilai & Berbalik Nilai (Pekerja-Waktu)',
      'Kecepatan, Jarak, dan Waktu Berpapasan/Menyusul',
      'Deret Angka & Huruf Pola Bertingkat',
      'Silogisme Kategorik 3 Premis',
      'Penalaran Analitis (Jadwal/Urutan/Posisi)',
      'Peluang, Permutasi, atau Kombinasi Dasar',
      'Interpretasi Data Tabel/Persentase',
      'Operasi Aljabar & Pecahan Campuran'
    ];
    const tkpPool = [
      'Pelayanan Publik di Loket & Keluhan Warga',
      'Adaptasi TIK, Keamanan Data & AI Kerja',
      'Jejaring Kerja Lintas Instansi',
      'Profesionalisme & Manajemen Konflik Tim',
      'Anti Radikalisme & Wawasan Kebangsaan Digital',
      'Sosial Budaya & Layanan Daerah Terpencil'
    ];

    const pickRandom = (arr, n) => {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, n);
    };

    const chosenTwk = pickRandom(twkPool, 5);
    const chosenTiu = pickRandom(tiuPool, 5);
    const chosenTkp = pickRandom(tkpPool, 5);

    const avoidSamples = (existingBank || [])
      .slice(-15)
      .map(q => `- [${q.category}/${q.subtopic}] ${String(q.question || '').slice(0, 100)}`)
      .join('\n');

    const promptText =
      'Anda adalah pembuat soal resmi SKD CPNS BKN 2026 tingkat HOTS yang sangat teliti dan kreatif.\n' +
      'Buat TEPAT 15 soal baru yang 100% orisinal dengan subtopik dan rumus berbeda sesuai daftar berikut:\n' +
      `- 5 soal TWK: ${chosenTwk.join('; ')}\n` +
      `- 5 soal TIU: ${chosenTiu.join('; ')}\n` +
      `- 5 soal TKP: ${chosenTkp.join('; ')}\n\n` +
      'ATURAN VARIASI & ANTI DUPLIKAT:\n' +
      '1. Gunakan konteks cerita, nama tokoh, skenario, angka, dan rumus matematika yang SEPENUHNYA BARU. Jangan mengulang pola soal X/Y/Z atau posisi duduk P-Q-R-S-T jika tidak ada di daftar subtopik di atas.\n' +
      (avoidSamples ? `2. DILARANG membuat soal yang mirip atau menggunakan rumus/angka sama dengan soal berikut:\n${avoidSamples}\n\n` : '\n') +
      'ATURAN VERIFIKASI WAJIB (ANTI KUNCI SALAH):\n' +
      '1. Untuk setiap soal TIU, hitung nilainya terlebih dahulu secara matematis, lalu UJI SATU PER SATU seluruh opsi A, B, C, D, dan E terhadap semua syarat soal sebelum menetapkan score: 5.\n' +
      '2. Pastikan untuk TWK dan TIU hanya ada TEPAT 1 opsi yang 100% benar (score: 5) dan 4 opsi lainnya PASTI salah/melanggar minimal satu syarat (score: 0).\n' +
      '3. Untuk TKP, berikan skor unik 5, 4, 3, 2, dan 1 pada kelima opsi berdasarkan integritas, pelayanan publik, dan profesionalisme ASN.\n' +
      '4. Kolom "explanation" harus berisi langkah penyelesaian akhir yang bersih, runtut, dan pasti tanpa monolog ragu-ragu.\n' +
      `- Seed acak: ${seed}\n` +
      'Balas HANYA JSON Array valid tanpa teks tambahan:\n' +
      '[{"category":"TWK","subtopic":"...","stimulus":"","question":"...","options":[{"label":"A","text":"...","score":0}],"explanation":"...","secretTrick":"..."}]';

    const res = await callGeminiJson(promptText, 0.78, 45000);
    const normalized = normalizeQuestionList(res.data, 'ai');

    const twk = normalized.filter(q => q.category === 'TWK').slice(0, 5);
    const tiu = normalized.filter(q => q.category === 'TIU').slice(0, 5);
    const tkp = normalized.filter(q => q.category === 'TKP').slice(0, 5);
    const balanced = [...twk, ...tiu, ...tkp];

    return {
      questions: balanced.length >= 10 ? balanced : normalized,
      counts: { twk: twk.length, tiu: tiu.length, tkp: tkp.length },
      modelUsed: res.modelUsed
    };
  }

  async function fetchFormulaHint(q) {
    if (!getApiKey()) return null;

    const promptText =
      'Kamu adalah mentor CAT SKD CPNS 2026. Berikan BANTUAN CARA MERUMUS / LANGKAH PENGERJAAN soal ini.\n' +
      'ATURAN MUTLAK: DILARANG menyebut huruf opsi (A-E), DILARANG menyebut angka hasil akhir atau jawaban final. ' +
      'Tulis rumus/prinsip dan 2-3 langkah singkat agar peserta menghitung sendiri (maksimal 80 kata).\n\n' +
      `Kategori: ${q.category} (${q.subtopic})\n` +
      (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
      `Soal: ${q.question}\n\n` +
      'Balas HANYA JSON valid: {"formula":"..."}';

    try {
      const res = await callGeminiJson(promptText, 0.3, 16000);
      if (res?.data && typeof res.data.formula === 'string' && res.data.formula.trim()) {
        return { text: res.data.formula.trim(), modelUsed: res.modelUsed };
      }
    } catch (e) {}
    return null;
  }

  async function fetchSubtleSpoiler(q) {
    if (!getApiKey()) return null;

    const optsText = (q.options || []).map(o => `${o.label}. ${o.text}`).join('\n');
    const promptText =
      'Kamu adalah mentor CAT SKD CPNS 2026. Berikan SPOILER HALUS / CLUE RINGAN untuk soal ini.\n' +
      'ATURAN MUTLAK: DILARANG menyebut huruf opsi (A-E) dan DILARANG menyebut jawaban akhir. ' +
      'Berikan maksimal 2 kalimat: arah konsep yang dicari dan ciri jebakan yang harus dihindari.\n\n' +
      `Kategori: ${q.category} (${q.subtopic})\nSoal: ${q.question}\nPilihan:\n${optsText}\n\n` +
      'Balas HANYA JSON valid: {"clue":"..."}';

    try {
      const res = await callGeminiJson(promptText, 0.3, 16000);
      if (res?.data && typeof res.data.clue === 'string' && res.data.clue.trim()) {
        return { text: res.data.clue.trim(), modelUsed: res.modelUsed };
      }
    } catch (e) {}
    return null;
  }

  async function askMentorFollowup(q, userAnswerLabel, userQuestion) {
    const bestOpt = (q.options || []).reduce((a, b) => (a.score > b.score ? a : b));
    const userOpt = (q.options || []).find(o => o.label === userAnswerLabel);
    const optsSummary = (q.options || []).map(o => `${o.label}. ${o.text}`).join('\n');

    const promptText =
      'Kamu adalah Mentor SKD CPNS BKN 2026 yang objektif, jujur, dan teliti.\n\n' +
      'ATURAN WAJIB:\n' +
      '1. Hitung dan verifikasi soal ini secara MANDIRI dari nol tanpa memihak kunci tersimpan maupun pilihan peserta.\n' +
      '2. DILARANG membela kunci tersimpan jika ternyata salah hitung atau melanggar syarat soal. DILARANG mengarang alasan palsu seperti "ralat soal BKN" atau mengubah angka/syarat pada soal.\n' +
      '3. Jika kunci tersimpan di bank soal keliru atau tidak ada opsi yang memenuhi semua syarat soal, akui secara jujur di awal kalimat ("Koreksi: hitungan/analisis kamu tepat, kunci di bank soal ini memang keliru..."), lalu tunjukkan hasil perhitungan yang sebenarnya.\n' +
      '4. Jika kunci tersimpan memang benar, jelaskan pembuktiannya secara singkat, jelas, dan sopan dalam Bahasa Indonesia (maksimal 130 kata), lalu tutup dengan 1 kalimat "Poin Ingat BKN".\n\n' +
      `Kategori: ${q.category} (${q.subtopic})\n` +
      (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
      `Soal: ${q.question}\n` +
      `Pilihan Opsi:\n${optsSummary}\n` +
      `Pilihan Peserta: ${userOpt ? `${userOpt.label}. ${userOpt.text}` : 'Kosong'}\n` +
      `Kunci Tersimpan di Bank Soal: ${bestOpt.label}. ${bestOpt.text}\n` +
      `Pertanyaan/Sanggahan Peserta: "${String(userQuestion || '').trim()}"\n\n` +
      'Balas HANYA JSON valid: {"answer":"..."}';

    const res = await callGeminiJson(promptText, 0.25, 24000);

    if (res?.data && typeof res.data.answer === 'string' && res.data.answer.trim()) {
      return { text: res.data.answer.trim(), modelUsed: res.modelUsed };
    }
    throw new Error('Respons Mentor AI kosong, coba kirim ulang.');
  }

  function getManualGeneratorPrompt() {
    return (
      'Buatkan tepat 15 soal HOTS baru SKD CPNS 2026 (5 TWK, 5 TIU, dan 5 TKP) dalam format JSON Array murni. ' +
      'Pastikan setiap soal TIU sudah dihitung dan diuji semua opsinya agar hanya ada tepat 1 jawaban benar (score: 5) dan penjelasan akhir yang rapi tanpa monolog ragu-ragu:\n' +
      '[{"category":"TWK","subtopic":"Nasionalisme","stimulus":"","question":"...","options":[{"label":"A","text":"...","score":0},{"label":"B","text":"...","score":5},{"label":"C","text":"...","score":0},{"label":"D","text":"...","score":0},{"label":"E","text":"...","score":0}],"explanation":"...","secretTrick":"..."}]'
    );
  }

  return {
    discoverAvailableModels,
    getModelQueue,
    normalizeQuestionList,
    generateExamSet,
    fetchFormulaHint,
    fetchSubtleSpoiler,
    askMentorFollowup,
    getManualGeneratorPrompt
  };
})();
