/* =========================================================
   JS/AI-SERVICE.JS — MESIN GEMINI 3.5 FLASH-LITE (CLEAN URL)
   ========================================================= */

   window.SKDAI = (function () {
    const DISCOVERED_CACHE_KEY = 'skd2026_discovered_models_v4';
    // Dirakit terpisah agar tidak pernah rusak jadi format link [url] saat copy-paste
    const API_BASE = ['https:', '', 'generativelanguage.googleapis.com', 'v1beta'].join('/');
  
    const PREFERRED_ORDER = [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.5-flash'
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
      if (lower.includes('3.5-flash-lite')) return 0;
      if (lower.includes('3.5-flash')) return 1;
      if (lower.includes('flash-lite')) return 2;
      if (lower.includes('flash')) return 3;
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
      const selected = window.SKDData ? normalizeModelName(window.SKDData.getModel()) : 'gemini-3.5-flash-lite';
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
  
    async function callGeminiJson(promptText, temperature = 0.75, timeoutMs = 35000) {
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
  
        if (!cleanOpts.some(o => o.score === 5) && cleanOpts.length > 0) {
          cleanOpts[0].score = 5;
        }
  
        return {
          id: `${idPrefix}-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          category: validCat,
          subtopic: String(item.subtopic || 'HOTS 2026').trim(),
          stimulus: String(item.stimulus || '').trim(),
          matrixData: Array.isArray(item.matrixData) ? item.matrixData : null,
          tableData: item.tableData || null,
          statements: item.statements || null,
          figuralData: item.figuralData || null,
          question: String(item.question).trim(),
          options: cleanOpts.map((opt, oIdx) => ({ ...opt, figuralSpec: item.options[oIdx].figuralSpec || null })),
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
        '- 5 soal TKP (Pelayanan Publik, Jejaring Kerja, Sosial Budaya, Adaptasi terhadap Perkembangan TIK, Profesionalisme, Anti Radikalisme)\n\n' +
        'Aturan skor:\n' +
        '- Tiap soal punya 5 opsi (A, B, C, D, E) dengan posisi kunci terbaik acak dari A-E.\n' +
        '- Semua 5 opsi TWK dan TKP harus terdengar positif, masuk akal, dan relevan; buat pengecoh ketat standar BKN 2026, bukan opsi konyol atau ekstrem.\n' +
        '- TWK & TIU: 1 opsi benar score: 5, 4 opsi lain score: 0.\n' +
        '- TKP: 5 opsi bernilai unik 5, 4, 3, 2, dan 1.\n' +
        `- Seed acak: ${seed}\n` +
        (avoidSamples ? `Hindari mengulang kasus berikut:\n${avoidSamples}\n` : '') +
        'Balas HANYA JSON Array valid tanpa teks tambahan:\n' +
        '[{"category":"TWK","subtopic":"...","stimulus":"","question":"...","options":[{"label":"A","text":"...","score":0}],"explanation":"...","secretTrick":"..."}]';
  
      const res = await callGeminiJson(promptText, 0.85, 38000);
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
        const res = await callGeminiJson(promptText, 0.35, 16000);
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
        const res = await callGeminiJson(promptText, 0.35, 16000);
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
  
      const res = await callGeminiJson(promptText, 0.45, 22000);
  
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