/* =========================================================
   JS/AI-SERVICE.JS — MESIN GEMINI 3.5 FLASH-LITE (FIXED)
   ========================================================= */

window.SKDAI = (function () {
  const SAFE_FALLBACKS = [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-2.5-flash'
  ];

  function getModelQueue() {
    const primary = window.SKDData ? window.SKDData.getModel() : 'gemini-3.5-flash-lite';
    if (primary === 'gemini-2.5-pro') {
      return ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash'];
    }
    return [primary, ...SAFE_FALLBACKS].filter((v, i, arr) => v && arr.indexOf(v) === i);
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
      // Coba ambil potongan JSON Array [...] atau Object {...} jika ada teks pembuka/penutup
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

  async function callGeminiJson(payload, timeoutMs = 30000) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Perangkat sedang Offline. Hubungkan internet untuk memakai fitur AI.');
    }

    const apiKey = window.SKDData ? window.SKDData.getApiKey() : '';
    if (!apiKey) {
      throw new Error('API Key Gemini belum diatur.');
    }

    const models = getModelQueue();
    let primaryError = null;
    let lastError = null;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const url =
        `[https://generativelanguage.googleapis.com/v1beta/models/](https://generativelanguage.googleapis.com/v1beta/models/)` +
        `${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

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
          const formattedErr = new Error(`[${model} • HTTP ${res.status}] ${rawMsg}`);

          if (isAuthError(res.status, rawMsg)) {
            throw new Error('API Key Gemini tidak valid atau belum aktif. Cek kembali di menu AI & Paket.');
          }

          if (i === 0) primaryError = formattedErr;
          lastError = formattedErr;
          continue;
        }

        const data = await res.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          const emptyErr = new Error(`[${model}] Respons AI kosong.`);
          if (i === 0) primaryError = emptyErr;
          lastError = emptyErr;
          continue;
        }

        const parsed = extractJsonPayload(rawText);
        return { data: parsed, modelUsed: model };
      } catch (err) {
        clearTimeout(timer);
        if (err && err.message && err.message.includes('API Key Gemini tidak valid')) {
          throw err;
        }
        const wrappedErr = err && err.name === 'AbortError'
          ? new Error(`[${model}] Waktu habis (${Math.round(timeoutMs / 1000)}d). Coba lagi.`)
          : err;

        if (i === 0) primaryError = wrappedErr;
        lastError = wrappedErr;
      }
    }

    // Prioritaskan error dari model pertama (yang dipilih user) agar diagnosanya akurat
    throw primaryError || lastError || new Error('Gagal terhubung ke Gemini AI.');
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

      if (!cleanOpts.some(o => o.score === 5) && cleanOpts.length > 0) {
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
    const avoidSamples = (existingBank || [])
      .slice(-6)
      .map(q => `- [${q.category}/${q.subtopic}] ${String(q.question || '').slice(0, 60)}...`)
      .join('\n');

    const promptText =
      'Anda adalah pembuat soal resmi SKD CPNS BKN 2026 tingkat HOTS.\n' +
      'Buat TEPAT 15 soal baru yang 100% orisinal dengan komposisi:\n' +
      '- 5 soal TWK (Nasionalisme, Integritas, Bela Negara, Empat Konsensus Kebangsaan, Bahasa Indonesia)\n' +
      '- 5 soal TIU (Silogisme 3 Premis, Penalaran Induktif, Penalaran Analitis, Perbandingan Kuantitatif 3 Data, Deret/Logika Pola)\n' +
      '- 5 soal TKP (Pelayanan Publik, Adaptasi terhadap Perkembangan TIK, Jejaring Kerja, Profesionalisme, Anti Radikalisme)\n\n' +
      'Aturan skor:\n' +
      '- Tiap soal punya 5 opsi (A, B, C, D, E) dengan posisi jawaban terbaik acak.\n' +
      '- TWK & TIU: 1 opsi benar score: 5, 4 opsi lain score: 0.\n' +
      '- TKP: 5 opsi bernilai unik 5, 4, 3, 2, dan 1.\n' +
      `- Seed acak: ${seed}\n` +
      (avoidSamples ? `Hindari mengulang kasus berikut:\n${avoidSamples}\n` : '') +
      'Balas HANYA JSON Array valid tanpa teks tambahan:\n' +
      '[{"category":"TWK","subtopic":"...","stimulus":"","question":"...","options":[{"label":"A","text":"...","score":0}],"explanation":"...","secretTrick":"..."}]';

    const payload = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.85,
        responseMimeType: 'application/json'
      }
    };

    const res = await callGeminiJson(payload, 35000);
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
    if (!window.SKDData || !window.SKDData.getApiKey()) return null;

    const promptText =
      'Kamu adalah mentor CAT SKD CPNS 2026. Berikan BANTUAN CARA MERUMUS / LANGKAH PENGERJAAN soal ini.\n' +
      'ATURAN MUTLAK: DILARANG menyebut huruf opsi (A-E), DILARANG menyebut angka hasil akhir atau jawaban final. ' +
      'Tulis rumus/prinsip dan 2-3 langkah singkat agar peserta menghitung sendiri (maksimal 80 kata).\n\n' +
      `Kategori: ${q.category} (${q.subtopic})\n` +
      (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
      `Soal: ${q.question}\n\n` +
      'Balas HANYA JSON valid: {"formula":"..."}';

    try {
      const res = await callGeminiJson(
        {
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.35, responseMimeType: 'application/json' }
        },
        15000
      );
      if (res?.data && typeof res.data.formula === 'string' && res.data.formula.trim()) {
        return { text: res.data.formula.trim(), modelUsed: res.modelUsed };
      }
    } catch (e) {}
    return null;
  }

  async function fetchSubtleSpoiler(q) {
    if (!window.SKDData || !window.SKDData.getApiKey()) return null;

    const optsText = (q.options || []).map(o => `${o.label}. ${o.text}`).join('\n');
    const promptText =
      'Kamu adalah mentor CAT SKD CPNS 2026. Berikan SPOILER HALUS / CLUE RINGAN untuk soal ini.\n' +
      'ATURAN MUTLAK: DILARANG menyebut huruf opsi (A-E) dan DILARANG menyebut jawaban akhir. ' +
      'Berikan maksimal 2 kalimat: arah konsep yang dicari dan ciri jebakan yang harus dihindari.\n\n' +
      `Kategori: ${q.category} (${q.subtopic})\nSoal: ${q.question}\nPilihan:\n${optsText}\n\n` +
      'Balas HANYA JSON valid: {"clue":"..."}';

    try {
      const res = await callGeminiJson(
        {
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.35, responseMimeType: 'application/json' }
        },
        15000
      );
      if (res?.data && typeof res.data.clue === 'string' && res.data.clue.trim()) {
        return { text: res.data.clue.trim(), modelUsed: res.modelUsed };
      }
    } catch (e) {}
    return null;
  }

  async function askMentorFollowup(q, userAnswerLabel, userQuestion) {
    const bestOpt = (q.options || []).reduce((a, b) => (a.score > b.score ? a : b));
    const userOpt = (q.options || []).find(o => o.label === userAnswerLabel);
    const optsSummary = (q.options || []).map(o => `${o.label}. ${o.text} [Skor: ${o.score}]`).join('\n');

    const promptText =
      'Kamu adalah mentor SKD CPNS BKN 2026. Jawab pertanyaan lanjutan peserta tentang soal berikut secara jelas dan ringkas (maksimal 130 kata), ' +
      'bandingkan kelemahan opsi peserta dengan kunci terbaik, lalu tutup dengan 1 kalimat "Poin Ingat BKN".\n\n' +
      `Kategori: ${q.category} (${q.subtopic})\n` +
      (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
      `Soal: ${q.question}\nOpsi:\n${optsSummary}\n` +
      `Pilihan Peserta: ${userOpt ? `${userOpt.label} (Skor ${userOpt.score})` : 'Kosong'}\n` +
      `Kunci Terbaik: ${bestOpt.label} (Skor ${bestOpt.score})\n` +
      `Pembahasan: ${q.explanation}\n\n` +
      `Pertanyaan Peserta: "${String(userQuestion || '').trim()}"\n\n` +
      'Balas HANYA JSON valid: {"answer":"..."}';

    const res = await callGeminiJson(
      {
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.45, responseMimeType: 'application/json' }
      },
      20000
    );

    if (res?.data && typeof res.data.answer === 'string' && res.data.answer.trim()) {
      return { text: res.data.answer.trim(), modelUsed: res.modelUsed };
    }
    throw new Error('Respons Mentor AI kosong, coba kirim ulang.');
  }

  function getManualGeneratorPrompt() {
    return (
      'Buatkan tepat 15 soal HOTS baru SKD CPNS 2026 (5 TWK, 5 TIU, dan 5 TKP) dalam format JSON Array murni:\n' +
      '[{"category":"TWK","subtopic":"Nasionalisme","stimulus":"","question":"...","options":[{"label":"A","text":"...","score":0},{"label":"B","text":"...","score":5},{"label":"C","text":"...","score":0},{"label":"D","text":"...","score":0},{"label":"E","text":"...","score":0}],"explanation":"...","secretTrick":"..."}]'
    );
  }

  return {
    getModelQueue,
    normalizeQuestionList,
    generateExamSet,
    fetchFormulaHint,
    fetchSubtleSpoiler,
    askMentorFollowup,
    getManualGeneratorPrompt
  };
})();
