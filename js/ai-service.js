/* =========================================================
   JS/AI-SERVICE.JS — MESIN GEMINI 3.5 FLASH-LITE + FALLBACK
   Menangani:
   1. Auto-Generate 15 Soal SKD HOTS 2026 (anti-duplikat bank)
   2. Analisis "Cara Merumus" (anti-bocor jawaban)
   3. Analisis "Spoiler Halus" (anti-bocor jawaban)
   4. 💬 "Tanya Mentor AI" di halaman Review/Pembahasan
   5. Deteksi Mode Offline otomatis
   ========================================================= */

   window.SKDAI = (function () {
    const FALLBACK_MODELS = [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-2.5-flash',
      'gemini-2.5-pro'
    ];
  
    function getModelQueue() {
      const primary = window.SKDData ? window.SKDData.getModel() : 'gemini-3.5-flash-lite';
      return [primary, ...FALLBACK_MODELS].filter((v, i, arr) => v && arr.indexOf(v) === i);
    }
  
    function stripMarkdownFences(rawText) {
      return String(rawText || '')
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
    }
  
    function isInvalidKeyError(status, message) {
      const msg = String(message || '').toLowerCase();
      return (
        status === 401 ||
        status === 403 ||
        msg.includes('api key not valid') ||
        msg.includes('api_key_invalid') ||
        msg.includes('permission_denied')
      );
    }
  
    // =========================================================
    // CORE FETCH ENGINE (OFFLINE GUARD + TIMEOUT + FALLBACK)
    // =========================================================
    async function callGeminiJson(payload, timeoutMs = 28000) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Perangkat sedang Offline. Fitur AI membutuhkan koneksi internet (bank soal lokal tetap bisa dikerjakan).');
      }
  
      const apiKey = window.SKDData ? window.SKDData.getApiKey() : '';
      if (!apiKey) {
        throw new Error('API Key Gemini belum diatur.');
      }
  
      const models = getModelQueue();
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
            const errMsg = errBody?.error?.message || `HTTP ${res.status}`;
            lastError = new Error(`[${model}] ${errMsg}`);
  
            if (isInvalidKeyError(res.status, errMsg)) {
              throw new Error('API Key Gemini tidak valid atau belum aktif. Periksa kembali di menu AI & Paket.');
            }
            continue;
          }
  
          const data = await res.json();
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!rawText) {
            lastError = new Error(`[${model}] Respons AI kosong.`);
            continue;
          }
  
          const parsed = JSON.parse(stripMarkdownFences(rawText));
          return { data: parsed, modelUsed: model };
        } catch (err) {
          clearTimeout(timer);
          if (err && err.message && err.message.includes('API Key Gemini tidak valid')) {
            throw err;
          }
          lastError = err.name === 'AbortError'
            ? new Error(`[${model}] Koneksi timeout (${Math.round(timeoutMs / 1000)}d).`)
            : err;
        }
      }
  
      throw lastError || new Error('Gagal terhubung ke seluruh model Gemini AI.');
    }
  
    // =========================================================
    // NORMALISASI & VALIDASI SOAL HASIL AI / JSON MANUAL
    // =========================================================
    function normalizeQuestionList(rawArray, idPrefix = 'ai') {
      if (!Array.isArray(rawArray) || rawArray.length === 0) {
        throw new Error('Format soal harus berupa array JSON berisi minimal 1 soal.');
      }
  
      const letters = ['A', 'B', 'C', 'D', 'E'];
  
      return rawArray.map((item, idx) => {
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
  
        const hasScore5 = cleanOpts.some(o => o.score === 5);
        if (!hasScore5 && cleanOpts.length > 0) {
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
  
    // =========================================================
    // 1. AUTO-GENERATE 15 SOAL SKD HOTS BARU (5 TWK • 5 TIU • 5 TKP)
    // =========================================================
    async function generateExamSet(existingBank = []) {
      const seed = Math.floor(Math.random() * 999999);
  
      // Kirim sampel singkat soal lama agar AI tidak mengulang skenario yang sudah ada di bank
      const avoidSamples = (existingBank || [])
        .slice(-8)
        .map(q => `- [${q.category}/${q.subtopic}] ${String(q.question || '').slice(0, 65)}...`)
        .join('\n');
  
      const systemPrompt =
        'Anda adalah pembuat soal resmi SKD CPNS BKN 2026 tingkat HOTS (Higher Order Thinking Skills).\n' +
        'Buat TEPAT 15 soal baru yang 100% orisinal dengan komposisi wajib:\n' +
        '1. 5 soal TWK (masing-masing 1 soal: Nasionalisme, Integritas, Bela Negara, Empat Konsensus Kebangsaan, dan Bahasa Indonesia; semua opsi bernuansa etis/positif agar menantang).\n' +
        '2. 5 soal TIU (masing-masing 1 soal: Silogisme 3 Premis, Penalaran Induktif, Penalaran Analitis, Perbandingan Kuantitatif 3 Data, dan Deret/Logika Pola).\n' +
        '3. 5 soal TKP (masing-masing 1 soal: Pelayanan Publik, Adaptasi terhadap Perkembangan TIK, Jejaring Kerja, Profesionalisme, dan Anti Radikalisme).\n\n' +
        'Aturan skor mutlak:\n' +
        '- Setiap soal wajib punya 5 opsi berlabel A, B, C, D, E dengan posisi jawaban benar yang diacak (jangan selalu A atau B).\n' +
        '- TWK & TIU: tepat 1 opsi benar bernilai score: 5, dan 4 opsi salah bernilai score: 0.\n' +
        '- TKP: kelima opsi bernilai unik yaitu 5, 4, 3, 2, dan 1.\n' +
        '- Sertakan field "explanation" (pembahasan konsep) dan "secretTrick" (trik eliminasi cepat BKN).';
  
      const userText =
        `Buatkan tepat 15 soal simulasi SKD CPNS 2026 HOTS terbaru (5 TWK, 5 TIU, 5 TKP) ` +
        `dengan variasi tema studi kasus segar (Seed acak: ${seed}).\n` +
        (avoidSamples ? `Hindari mengulang skenario/kasus berikut yang sudah ada di bank:\n${avoidSamples}\n` : '') +
        'Balas HANYA berupa JSON Array valid.';
  
      const payload = {
        contents: [{ parts: [{ text: userText }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          temperature: 0.92,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                category: { type: 'STRING', enum: ['TWK', 'TIU', 'TKP'] },
                subtopic: { type: 'STRING' },
                stimulus: { type: 'STRING' },
                question: { type: 'STRING' },
                options: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      label: { type: 'STRING' },
                      text: { type: 'STRING' },
                      score: { type: 'INTEGER' }
                    },
                    required: ['label', 'text', 'score']
                  }
                },
                explanation: { type: 'STRING' },
                secretTrick: { type: 'STRING' }
              },
              required: ['category', 'subtopic', 'question', 'options', 'explanation', 'secretTrick']
            }
          }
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
  
    // =========================================================
    // 2. BANTUAN "CARA MERUMUS" (ANTI-BOCOR JAWABAN)
    // =========================================================
    async function fetchFormulaHint(q) {
      if (!window.SKDData || !window.SKDData.getApiKey()) return null;
  
      const promptText =
        'Kamu adalah mentor CAT SKD CPNS 2026. Peserta sedang mengerjakan soal ini dan meminta BANTUAN CARA MERUMUS / LANGKAH PENGERJAAN.\n' +
        'ATURAN MUTLAK:\n' +
        '1. DILARANG menyebutkan huruf opsi jawaban (A, B, C, D, atau E).\n' +
        '2. DILARANG menyebutkan angka hasil akhir, nama akhir, atau kesimpulan final.\n' +
        '3. Berikan HANYA: rumus/prinsip/nilai yang relevan dan 2-3 langkah pendek cara mengerjakannya agar peserta menghitung/menganalisis sendiri.\n' +
        '4. Maksimal 80 kata, ringkas, bahasa Indonesia.\n\n' +
        `Kategori: ${q.category} (${q.subtopic})\n` +
        (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
        `Soal: ${q.question}\n\n` +
        'Balas HANYA JSON valid: {"formula": "isi langkah cara merumus"}';
  
      try {
        const res = await callGeminiJson(
          {
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.35,
              responseMimeType: 'application/json'
            }
          },
          12000
        );
  
        if (res?.data && typeof res.data.formula === 'string' && res.data.formula.trim()) {
          return { text: res.data.formula.trim(), modelUsed: res.modelUsed };
        }
      } catch (e) {}
      return null;
    }
  
    // =========================================================
    // 3. BANTUAN "SPOILER HALUS" (ANTI-BOCOR JAWABAN)
    // =========================================================
    async function fetchSubtleSpoiler(q) {
      if (!window.SKDData || !window.SKDData.getApiKey()) return null;
  
      const optsText = (q.options || []).map(o => `${o.label}. ${o.text}`).join('\n');
      const promptText =
        'Kamu adalah mentor CAT SKD CPNS 2026. Peserta meminta SPOILER SEDIKIT / CLUE RINGAN untuk soal ini.\n' +
        'ATURAN MUTLAK:\n' +
        '1. DILARANG KERAS menyebut huruf pilihan (A/B/C/D/E).\n' +
        '2. DILARANG KERAS menyebut angka hasil akhir atau potongan kata persis dari jawaban benarnya.\n' +
        '3. Berikan maksimal 2 kalimat singkat: (a) arah konsep/ciri jawaban yang dicari, dan (b) ciri opsi jebakan yang harus dihindari.\n\n' +
        `Kategori: ${q.category} (${q.subtopic})\n` +
        (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
        `Soal: ${q.question}\nPilihan:\n${optsText}\n\n` +
        'Balas HANYA JSON valid: {"clue": "isi spoiler halus"}';
  
      try {
        const res = await callGeminiJson(
          {
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.35,
              responseMimeType: 'application/json'
            }
          },
          12000
        );
  
        if (res?.data && typeof res.data.clue === 'string' && res.data.clue.trim()) {
          return { text: res.data.clue.trim(), modelUsed: res.modelUsed };
        }
      } catch (e) {}
      return null;
    }
  
    // =========================================================
    // 4. 💬 TANYA MENTOR AI (KHUSUS DI HALAMAN REVIEW / PEMBAHASAN)
    // =========================================================
    async function askMentorFollowup(q, userAnswerLabel, userQuestion) {
      const bestOpt = (q.options || []).reduce((a, b) => (a.score > b.score ? a : b));
      const userOpt = (q.options || []).find(o => o.label === userAnswerLabel);
  
      const optsSummary = (q.options || [])
        .map(o => `${o.label}. ${o.text} [Skor: ${o.score}]`)
        .join('\n');
  
      const promptText =
        'Kamu adalah mentor ahli CPNS SKD BKN 2026 yang ramah, logis, dan to the point.\n' +
        'Peserta SUDAH SELESAI ujian dan sedang mempelajari pembahasan soal berikut, lalu mengajukan pertanyaan lanjutan.\n' +
        'Tugasmu:\n' +
        '1. Jawab pertanyaan peserta secara langsung, jelas, dan mudah dicerna.\n' +
        '2. Jika peserta menanyakan kenapa pilihannya salah/kurang maksimal, bandingkan langsung letak kelemahan pilihannya vs keunggulan kunci jawaban.\n' +
        '3. Tutup dengan 1 kalimat singkat "Poin Ingat BKN" agar tidak terjebak soal serupa lagi.\n' +
        '4. Maksimal 130 kata, bahasa Indonesia natural.\n\n' +
        `Kategori: ${q.category} (${q.subtopic})\n` +
        (q.stimulus ? `Stimulus: ${q.stimulus}\n` : '') +
        `Soal: ${q.question}\n` +
        `Opsi & Skor:\n${optsSummary}\n` +
        `Pilihan Peserta: ${userOpt ? `${userOpt.label} (Skor ${userOpt.score})` : 'Kosong / Tidak dijawab'}\n` +
        `Kunci Terbaik: ${bestOpt.label} (Skor ${bestOpt.score})\n` +
        `Pembahasan Ringkas: ${q.explanation}\n\n` +
        `Pertanyaan Peserta: "${String(userQuestion || '').trim()}"\n\n` +
        'Balas HANYA JSON valid: {"answer": "isi jawaban mentor di sini"}';
  
      const res = await callGeminiJson(
        {
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.45,
            responseMimeType: 'application/json'
          }
        },
        16000
      );
  
      if (res?.data && typeof res.data.answer === 'string' && res.data.answer.trim()) {
        return { text: res.data.answer.trim(), modelUsed: res.modelUsed };
      }
      throw new Error('Respons Mentor AI kosong, coba kirim ulang.');
    }
  
    // =========================================================
    // 5. PROMPT SALIN MANUAL UNTUK IMPORT JSON
    // =========================================================
    function getManualGeneratorPrompt() {
      return (
        'Buatkan tepat 15 soal HOTS baru SKD CPNS 2026 (5 TWK, 5 TIU, dan 5 TKP sesuai kisi-kisi terbaru) ' +
        'dalam format JSON Array murni tanpa teks tambahan di luar JSON, mengikuti struktur persis berikut:\n' +
        '[\n' +
        '  {\n' +
        '    "category": "TWK",\n' +
        '    "subtopic": "Nasionalisme",\n' +
        '    "stimulus": "",\n' +
        '    "question": "Teks studi kasus HOTS...",\n' +
        '    "options": [\n' +
        '      { "label": "A", "text": "Opsi A", "score": 0 },\n' +
        '      { "label": "B", "text": "Opsi B", "score": 5 },\n' +
        '      { "label": "C", "text": "Opsi C", "score": 0 },\n' +
        '      { "label": "D", "text": "Opsi D", "score": 0 },\n' +
        '      { "label": "E", "text": "Opsi E", "score": 0 }\n' +
        '    ],\n' +
        '    "explanation": "Pembahasan detail...",\n' +
        '    "secretTrick": "Trik cepat menjawab BKN..."\n' +
        '  }\n' +
        ']\n' +
        'Catatan: Untuk kategori TKP, berikan bobot skor 5, 4, 3, 2, dan 1 pada kelima opsinya.'
      );
    }
  
    return {
      FALLBACK_MODELS,
      getModelQueue,
      normalizeQuestionList,
      generateExamSet,
      fetchFormulaHint,
      fetchSubtleSpoiler,
      askMentorFollowup,
      getManualGeneratorPrompt
    };
  })();