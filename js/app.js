/* =========================================================
   JS/APP.JS — PENGENDALI UTAMA CAT SKD CPNS 2026 (MODULAR v3)
   Fitur Lengkap:
   - Acak Urutan Soal & Posisi Opsi A-E (Shuffle)
   - Tambah ke Bank Anti-Duplikat + Pemilih Jumlah Soal (15..110 BKN)
   - 💬 Tanya Mentor AI di Pembahasan & Arsip Riwayat
   - 📈 Grafik Tren Proyeksi SKD 550 (SVG Murni)
   - 📲 Installable PWA + Service Worker Full Offline
   ========================================================= */

   (function () {
    const Data = window.SKDData;
    const AI = window.SKDAI;
    const Helper = window.SKDHelper;
    const Cloud = window.SKDCloud;
  
    // =========================================================
    // APPLICATION STATE
    // =========================================================
    let questionBank = [];
    let rpgStats = null;
    let examHistory = [];
    let mistakesBank = [];
    let prefs = null;
  
    // Active Exam State
    let activeQuestions = [];
    let activeExamType = 'ALL';    // 'ALL' | 'TWK' | 'TIU' | 'TKP' | 'MISTAKES'
    let activeSimMode = 'LATIHAN'; // 'LATIHAN' | 'CAT'
    let activeTimerEnabled = true;
    let currentIndex = 0;
    let userAnswers = {};
    let doubtFlags = {};
    let examTimerInterval = null;
    let timeRemaining = 900;
    let isExamActive = false;
    let showStatusPanel = true;
  
    // UI, Mentor & PWA State
    let currentReviewFilter = 'ALL';
    let selectedHistoryIndex = 0;
    let isGeneratingAi = false;
    let finishConfirmTimer = null;
    let toastTimer = null;
    let swipeStart = null;
    let deferredInstallPrompt = null;
    const reviewMentorMap = new Map(); // cardId -> { q, userAns }
  
    const esc = str => Data.escapeHtml(str);
  
    // =========================================================
    // INITIALIZATION
    // =========================================================
    function init() {
      questionBank = Data.getQuestionBank();
      rpgStats = Data.getRpgStats();
      examHistory = Data.getHistory();
      mistakesBank = Data.getMistakes();
      prefs = Data.getPrefs();
  
      Helper.init({
        getCurrentQuestion: () => activeQuestions[currentIndex] || null,
        getCurrentIndex: () => currentIndex,
        onStateChange: persistActiveSession,
        onOptionsChanged: eliminatedLabels => {
          const q = activeQuestions[currentIndex];
          if (q && Array.isArray(eliminatedLabels) && eliminatedLabels.includes(userAnswers[q.id])) {
            delete userAnswers[q.id];
          }
          renderOptions();
          renderNavGrid();
          updateSessionStatusWidget();
          persistActiveSession();
        },
        onStopwatchTick: () => {
          updateSessionStatusWidget();
        },
        showToast
      });
  
      applyTheme(prefs.theme);
      applyFontScale(prefs.fontScale);
      applyLobbyPrefsUI();
      updateRpgHeader();
      updateLobbyCounts();
      updateApiKeyStatusUI();
      renderResumeBanner();
      initPwaAndOfflineSupport();
      initCloudSyncUI();
  
      bindEvents();
    }
  
    // =========================================================
    // PWA INSTALLABLE & FULL OFFLINE SUPPORT
    // =========================================================
    function initPwaAndOfflineSupport() {
      // 1. Daftarkan Service Worker untuk Full Offline (aktif di http/https)
      if ('serviceWorker' in navigator && /^https?:$/i.test(window.location.protocol)) {
        window.addEventListener('load', () => {
          navigator.serviceWorker.register('./sw.js').catch(() => {});
        });
      }
  
      // 2. Tangkap event Install App (Chrome/Edge/Android)
      const btnInstall = document.getElementById('btnInstallApp');
      window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (btnInstall) btnInstall.classList.remove('hidden');
      });
  
      window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        if (btnInstall) btnInstall.classList.add('hidden');
        showToast('📲 Aplikasi CAT SKD 2026 berhasil di-install! Siap dipakai offline.');
      });
  
      // 3. Pantau status jaringan Online / Offline
      const syncNetworkBadge = showNotice => {
        const badge = document.getElementById('offlineStatusBadge');
        const isOffline = navigator.onLine === false;
        if (badge) badge.classList.toggle('hidden', !isOffline);
        if (showNotice) {
          showToast(
            isOffline
              ? '📡 Mode Offline aktif — seluruh bank soal tersimpan, papan pena & riwayat tetap jalan!'
              : '🌐 Kembali Online — fitur Gemini AI siap digunakan.'
          );
        }
      };
  
      syncNetworkBadge(false);
      window.addEventListener('offline', () => syncNetworkBadge(true));
      window.addEventListener('online', () => syncNetworkBadge(true));
    }
  
    async function triggerInstallApp() {
      if (!deferredInstallPrompt) {
        showToast('Buka menu browser lalu pilih "Add to Home Screen / Install App".');
        return;
      }
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice.catch(() => null);
      if (choice && choice.outcome === 'accepted') {
        deferredInstallPrompt = null;
        const btn = document.getElementById('btnInstallApp');
        if (btn) btn.classList.add('hidden');
      }
    }
  
    // =========================================================
    // THEME & FONT SIZE (A- / A+)
    // =========================================================
    function applyTheme(theme) {
      const t = theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', t);
      const btn = document.getElementById('btnToggleTheme');
      if (btn) btn.textContent = t === 'dark' ? '☀️' : '🌙';
      prefs = Data.savePrefs({ theme: t });
      Helper.refreshCanvasTheme();
    }
  
    function applyFontScale(scale) {
      const clamped = Math.max(0.85, Math.min(1.3, Math.round(scale * 100) / 100));
      document.documentElement.style.setProperty('--q-font-scale', String(clamped));
      prefs = Data.savePrefs({ fontScale: clamped });
    }
  
    // =========================================================
    // UTILITAS ACAK SOAL & OPSI + SELEKSI PROPORSIONAL
    // =========================================================
    function shuffleArray(list) {
      const arr = list.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    }
  
    function cloneQuestionForExam(q, doShuffleOptions) {
      const letters = ['A', 'B', 'C', 'D', 'E'];
      const rawOpts = (q.options || []).map(o => ({ ...o }));
      const finalOpts = doShuffleOptions
        ? shuffleArray(rawOpts).map((o, idx) => ({ ...o, label: letters[idx] || o.label }))
        : rawOpts;
  
      return {
        ...q,
        options: finalOpts
      };
    }
  
    function buildExamPool(type, customPool) {
      const doShuffle = Boolean(prefs.shuffleEnabled);
      const limitVal = prefs.examLimit || 'ALL';
      const limitNum = limitVal === 'ALL' ? Infinity : parseInt(limitVal, 10);
  
      let selected = [];
  
      if (Array.isArray(customPool)) {
        selected = customPool.slice();
      } else if (type === 'MISTAKES') {
        mistakesBank = Data.getMistakes();
        selected = mistakesBank.slice();
      } else if (type === 'ALL') {
        const all = questionBank.slice();
        if (Number.isFinite(limitNum) && all.length > limitNum) {
          // Ambil proporsi BKN (~27% TWK, ~32% TIU, ~41% TKP; untuk 15/30 seimbang 1/3)
          let twkList = all.filter(q => q.category === 'TWK');
          let tiuList = all.filter(q => q.category === 'TIU');
          let tkpList = all.filter(q => q.category === 'TKP');
  
          if (doShuffle) {
            twkList = shuffleArray(twkList);
            tiuList = shuffleArray(tiuList);
            tkpList = shuffleArray(tkpList);
          }
  
          let quotaTwk, quotaTiu, quotaTkp;
          if (limitNum === 15) {
            quotaTwk = 5; quotaTiu = 5; quotaTkp = 5;
          } else if (limitNum === 30) {
            quotaTwk = 10; quotaTiu = 10; quotaTkp = 10;
          } else if (limitNum === 55) {
            quotaTwk = 15; quotaTiu = 18; quotaTkp = 22;
          } else if (limitNum === 110) {
            quotaTwk = 30; quotaTiu = 35; quotaTkp = 45;
          } else {
            quotaTwk = Math.round(limitNum * 0.27);
            quotaTiu = Math.round(limitNum * 0.32);
            quotaTkp = limitNum - quotaTwk - quotaTiu;
          }
  
          const pickedTwk = twkList.slice(0, quotaTwk);
          const pickedTiu = tiuList.slice(0, quotaTiu);
          const pickedTkp = tkpList.slice(0, quotaTkp);
          selected = [...pickedTwk, ...pickedTiu, ...pickedTkp];
  
          // Jika salah satu kategori kurang dari kuota, genapi dari sisa bank
          if (selected.length < limitNum) {
            const pickedIds = new Set(selected.map(q => q.id));
            let leftovers = all.filter(q => !pickedIds.has(q.id));
            if (doShuffle) leftovers = shuffleArray(leftovers);
            selected = selected.concat(leftovers.slice(0, limitNum - selected.length));
          }
        } else {
          selected = all;
        }
      } else {
        selected = questionBank.filter(q => q.category === type);
        if (doShuffle) selected = shuffleArray(selected);
        if (Number.isFinite(limitNum) && selected.length > limitNum) {
          selected = selected.slice(0, limitNum);
        }
      }
  
      // Acak urutan soal + acak posisi opsi A-E jika sakelar Acak Soal aktif
      if (doShuffle) {
        selected = shuffleArray(selected);
      }
  
      return selected.map(q => cloneQuestionForExam(q, doShuffle));
    }
  
    function computeExamDurationSec(questionCount) {
      // Standar BKN asli: 110 soal = 100 menit (6000 detik)
      if (questionCount >= 110) return 100 * 60;
      return questionCount * 60;
    }
  
    // =========================================================
    // LOBBY UI, RPG HEADER & RESUME BANNER
    // =========================================================
    function applyLobbyPrefsUI() {
      const isLatihan = prefs.simMode !== 'CAT';
      const btnLat = document.getElementById('modeLatihanBtn');
      const btnCat = document.getElementById('modeCatBtn');
      const hint = document.getElementById('simModeHint');
  
      if (btnLat) btnLat.classList.toggle('active', isLatihan);
      if (btnCat) btnCat.classList.toggle('active', !isLatihan);
      if (hint) {
        hint.innerHTML = isLatihan
          ? '<strong>Mode Latihan aktif:</strong> Stopwatch per soal, Cara Rumus, Spoiler Halus, 50:50, Sorot Kata Kunci &amp; Papan Pena/Kalkulator Mini tersedia tanpa bocor jawaban.'
          : '<strong>Mode Ujian CAT aktif:</strong> Seluruh bantuan dikunci rapat agar menyerupai suasana ujian BKN asli. Nilai &amp; pembahasan terbuka setelah selesai.';
      }
  
      const shuffleCb = document.getElementById('shuffleToggleCheckbox');
      if (shuffleCb) shuffleCb.checked = Boolean(prefs.shuffleEnabled);
  
      const timerCb = document.getElementById('timerToggleCheckbox');
      if (timerCb) timerCb.checked = Boolean(prefs.isTimerEnabled);
  
      const limitSel = document.getElementById('examLimitSelect');
      if (limitSel) limitSel.value = prefs.examLimit || 'ALL';
  
      const pgSel = document.getElementById('pgCategorySelect');
      if (pgSel) pgSel.value = prefs.pgCategory || 'UMUM';
    }
  
    function updateRpgHeader() {
      const xp = rpgStats.xp || 0;
      let rank = Data.RANKS[0];
      for (const r of Data.RANKS) {
        if (xp >= r.minXp) rank = r;
      }
  
      const pct = Math.min(100, Math.round(((xp - rank.minXp) / Math.max(1, rank.nextXp - rank.minXp)) * 100));
      document.getElementById('rankBadge').textContent = rank.name;
      document.getElementById('xpText').textContent = `${xp} XP`;
      document.getElementById('xpBar').style.width = `${pct}%`;
  
      const mult = rpgStats.streak >= 5 ? 'x3' : (rpgStats.streak >= 3 ? 'x2' : 'x1');
      const comboEl = document.getElementById('comboBadge');
      comboEl.textContent = `${mult} Combo`;
      comboEl.classList.toggle('hot', mult !== 'x1');
  
      document.getElementById('headerTotalScore').textContent = `${rpgStats.totalScore || 0} Poin`;
      document.getElementById('headerTwkStats').textContent = `TWK ${rpgStats.twk.correct}B/${rpgStats.twk.wrong}S`;
      document.getElementById('headerTiuStats').textContent = `TIU ${rpgStats.tiu.correct}B/${rpgStats.tiu.wrong}S`;
      document.getElementById('headerTkpStats').textContent = `TKP ${rpgStats.tkp.max}Max/${rpgStats.tkp.sub}Kur`;
    }
  
    function updateLobbyCounts() {
      const twk = questionBank.filter(q => q.category === 'TWK').length;
      const tiu = questionBank.filter(q => q.category === 'TIU').length;
      const tkp = questionBank.filter(q => q.category === 'TKP').length;
      const total = questionBank.length;
  
      const limitVal = prefs.examLimit || 'ALL';
      const plannedAll = limitVal === 'ALL' ? total : Math.min(total, parseInt(limitVal, 10));
      const plannedMins = Math.round(computeExamDurationSec(plannedAll) / 60);
  
      document.getElementById('countAllBadge').textContent = prefs.isTimerEnabled
        ? `${plannedAll} Soal • ${plannedMins} Menit`
        : `${plannedAll} Soal • Tanpa Timer`;
      document.getElementById('countTwkBadge').textContent = `${twk} Soal`;
      document.getElementById('countTiuBadge').textContent = `${tiu} Soal`;
      document.getElementById('countTkpBadge').textContent = `${tkp} Soal`;
      document.getElementById('totalBankInfo').textContent = `${total} Soal (${twk}•${tiu}•${tkp})`;
  
      const modelEl = document.getElementById('activeModelLabel');
      if (modelEl) modelEl.textContent = Data.getModel();
  
      mistakesBank = Data.getMistakes();
      const mCount = mistakesBank.length;
      const mBadge = document.getElementById('mistakeBadgeCount');
      const mDesc = document.getElementById('mistakeCountDesc');
      if (mBadge) mBadge.textContent = `${mCount} Soal`;
      if (mDesc) {
        mDesc.textContent = mCount > 0
          ? `Ada ${mCount} soal belum sempurna yang siap diulang dengan opsi diacak.`
          : 'Belum ada soal salah. Soal yang belum skor 5 akan otomatis masuk ke sini.';
      }
    }
  
    function renderResumeBanner() {
      const banner = document.getElementById('resumeSessionBanner');
      const desc = document.getElementById('resumeSessionDesc');
      if (!banner || !desc) return;
  
      const saved = Data.getActiveSession();
      if (!saved) {
        banner.classList.add('hidden');
        return;
      }
  
      const total = saved.activeQuestions.length;
      const answered = Object.keys(saved.userAnswers || {}).length;
      const modeTxt = saved.activeSimMode === 'CAT' ? 'Mode Ujian CAT' : 'Mode Latihan';
      const timeTxt = saved.activeTimerEnabled
        ? `Sisa ${Helper.formatMMSS(saved.timeRemaining || 0)}`
        : 'Tanpa Timer';
  
      desc.textContent = `${modeTxt} (${saved.activeExamType || 'ALL'}) • Terjawab ${answered}/${total} soal • ${timeTxt}`;
      banner.classList.remove('hidden');
    }
  
    function switchView(viewId) {
      ['lobbyView', 'examView', 'resultView'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', id !== viewId);
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  
    // =========================================================
    // AUTO-SAVE ACTIVE EXAM SESSION
    // =========================================================
    function persistActiveSession() {
      if (!isExamActive || activeQuestions.length === 0) return;
      Data.saveActiveSession({
        activeQuestions,
        activeExamType,
        activeSimMode,
        activeTimerEnabled,
        currentIndex,
        userAnswers,
        doubtFlags,
        timeRemaining,
        helperState: Helper.exportState()
      });
    }
  
    // =========================================================
    // EXAM ENGINE (START, RESUME, TIMER, RENDER, NAVIGATE)
    // =========================================================
    function startExam(type, customPool = null) {
      const pool = buildExamPool(type, customPool);
  
      if (pool.length === 0) {
        showToast(
          type === 'MISTAKES'
            ? 'Belum ada soal di daftar Mistake Drill. Selesaikan sesi latihan dulu!'
            : 'Belum ada soal untuk kategori ini.'
        );
        return;
      }
  
      activeQuestions = pool;
      activeExamType = type;
      activeSimMode = prefs.simMode === 'CAT' ? 'CAT' : 'LATIHAN';
      activeTimerEnabled = Boolean(prefs.isTimerEnabled);
      currentIndex = 0;
      userAnswers = {};
      doubtFlags = {};
      timeRemaining = computeExamDurationSec(activeQuestions.length);
      isExamActive = true;
  
      Helper.resetState();
      Helper.setEnabled(activeSimMode === 'LATIHAN');
  
      enterExamScreen();
      persistActiveSession();
  
      if (prefs.shuffleEnabled) {
        showToast(`🔀 ${activeQuestions.length} soal & posisi opsi A–E telah diacak!`);
      }
    }
  
    function resumeSavedSession() {
      const saved = Data.getActiveSession();
      if (!saved) {
        renderResumeBanner();
        showToast('Tidak ada sesi tersimpan.');
        return;
      }
  
      activeQuestions = saved.activeQuestions;
      activeExamType = saved.activeExamType || 'ALL';
      activeSimMode = saved.activeSimMode === 'CAT' ? 'CAT' : 'LATIHAN';
      activeTimerEnabled = Boolean(saved.activeTimerEnabled);
      currentIndex = Math.min(Math.max(0, saved.currentIndex || 0), activeQuestions.length - 1);
      userAnswers = saved.userAnswers || {};
      doubtFlags = saved.doubtFlags || {};
      timeRemaining = typeof saved.timeRemaining === 'number'
        ? saved.timeRemaining
        : computeExamDurationSec(activeQuestions.length);
      isExamActive = true;
  
      Helper.importState(saved.helperState || {});
      Helper.setEnabled(activeSimMode === 'LATIHAN');
  
      enterExamScreen();
      showToast('Sesi ujian dilanjutkan tepat dari posisi terakhir!');
    }
  
    function enterExamScreen() {
      switchView('examView');
  
      const modeTag = document.getElementById('qModeTag');
      if (modeTag) {
        modeTag.textContent = activeSimMode === 'CAT' ? '🔒 Mode Ujian CAT' : '🧭 Mode Latihan';
      }
  
      const timerBox = document.getElementById('timerBox');
      timerBox.classList.remove('hidden');
  
      if (activeTimerEnabled) {
        startExamTimer();
      } else {
        stopExamTimer();
        timerBox.classList.remove('urgent');
        document.getElementById('timerDisplay').textContent = '∞ Santai';
      }
  
      updateSessionStatusWidget();
      renderQuestion();
      Helper.startStopwatch();
    }
  
    function startExamTimer() {
      stopExamTimer();
      updateExamTimerDisplay();
      examTimerInterval = setInterval(() => {
        timeRemaining--;
        updateExamTimerDisplay();
        if (timeRemaining % 5 === 0) persistActiveSession();
        if (timeRemaining <= 0) {
          stopExamTimer();
          showToast('Waktu ujian habis! Sistem otomatis memproses rapor Anda.');
          finishExam();
        }
      }, 1000);
    }
  
    function stopExamTimer() {
      if (examTimerInterval) {
        clearInterval(examTimerInterval);
        examTimerInterval = null;
      }
    }
  
    function updateExamTimerDisplay() {
      const display = document.getElementById('timerDisplay');
      const box = document.getElementById('timerBox');
      if (!display || !box) return;
      display.textContent = Helper.formatMMSS(timeRemaining);
      box.classList.toggle('urgent', timeRemaining <= 60);
    }
  
    function renderQuestion() {
      const q = activeQuestions[currentIndex];
      if (!q) return;
  
      document.getElementById('qNumberLabel').textContent = `Soal No. ${currentIndex + 1} dari ${activeQuestions.length}`;
      document.getElementById('qCategoryLabel').textContent = `${q.category} • ${q.subtopic}`;
      document.getElementById('qPointsLabel').textContent = q.category === 'TKP'
        ? 'TKP: Skala 1 – 5'
        : 'Benar +5, Salah 0';
  
      Helper.onQuestionChanged(q);
  
      const matrixEl = document.getElementById('qMatrixContainer');
      let parsedMatrix = q.matrixData;
      if (typeof parsedMatrix === 'string' && parsedMatrix.trim().startsWith('[')) {
        try { parsedMatrix = JSON.parse(parsedMatrix); } catch (e) { parsedMatrix = null; }
      }
      if (parsedMatrix && Array.isArray(parsedMatrix)) {
        matrixEl.classList.remove('hidden');
        let cells = '';
        parsedMatrix.forEach(row => {
          row.forEach(cell => {
            const isTarget = String(cell).includes('?');
            cells += `<div class="matrix-cell ${isTarget ? 'target' : ''}">${esc(cell)}</div>`;
          });
        });
        matrixEl.innerHTML = `<div class="matrix-box"><div class="matrix-grid">${cells}</div></div>`;
      } else {
        matrixEl.classList.add('hidden');
        matrixEl.innerHTML = '';
      }
  
      renderOptions();
  
      document.getElementById('btnPrev').disabled = currentIndex === 0;
      const doubtBtn = document.getElementById('btnDoubt');
      if (doubtBtn) doubtBtn.classList.toggle('active', Boolean(doubtFlags[q.id]));
  
      const nextBtn = document.getElementById('btnSaveNext');
      if (nextBtn) {
        nextBtn.textContent = currentIndex === activeQuestions.length - 1
          ? 'Simpan & Cek Nomor 1'
          : 'Simpan & Lanjutkan →';
      }
  
      renderNavGrid();
      updateSessionStatusWidget();
    }
  
    function renderOptions() {
      const q = activeQuestions[currentIndex];
      const container = document.getElementById('qOptions');
      if (!q || !container) return;
  
      const selectedLabel = userAnswers[q.id];
      const autoElim = activeSimMode === 'LATIHAN' ? Helper.getAutoEliminated(q.id) : [];
      const manualMap = activeSimMode === 'LATIHAN' ? Helper.getManualStruck(q.id) : {};
      const allowManualStrike = activeSimMode === 'LATIHAN';
  
      container.innerHTML = q.options.map(opt => {
        const isSelected = selectedLabel === opt.label;
        const isAutoElim = autoElim.includes(opt.label);
        const isManual = Boolean(manualMap[opt.label]);
  
        if (isAutoElim) {
          return `
            <div class="opt-card auto-elim">
              <span class="opt-letter">${esc(opt.label)}</span>
              <span class="opt-text">${esc(opt.text)}</span>
              <span class="tag tag-rose">50:50</span>
            </div>
          `;
        }
  
        const cls = ['opt-card'];
        if (isSelected) cls.push('selected');
        if (isManual && !isSelected) cls.push('manual-struck');
  
        const strikeBtn = allowManualStrike
          ? `<button type="button" class="opt-strike-btn ${isManual ? 'active' : ''}" data-strike-label="${esc(opt.label)}" title="${isManual ? 'Batalkan coretan' : 'Coret manual opsi ini'}">${isManual ? '↩' : '✂'}</button>`
          : '';
  
        return `
          <div role="button" tabindex="0" class="${cls.join(' ')}" data-opt-label="${esc(opt.label)}">
            <span class="opt-letter">${esc(opt.label)}</span>
            <span class="opt-text">${esc(opt.text)}</span>
            ${strikeBtn}
          </div>
        `;
      }).join('');
    }
  
    function selectOption(label) {
      const q = activeQuestions[currentIndex];
      if (!q) return;
  
      if (activeSimMode === 'LATIHAN' && Helper.getAutoEliminated(q.id).includes(label)) {
        return;
      }
  
      userAnswers[q.id] = label;
  
      const manualMap = Helper.getManualStruck(q.id);
      if (manualMap && manualMap[label]) {
        Helper.toggleManualStrike(label);
      }
  
      renderOptions();
      renderNavGrid();
      updateSessionStatusWidget();
      persistActiveSession();
    }
  
    function navigateTo(index) {
      if (index < 0 || index >= activeQuestions.length) return;
      currentIndex = index;
      renderQuestion();
      persistActiveSession();
    }
  
    function renderNavGrid() {
      const grid = document.getElementById('navGrid');
      if (!grid) return;
  
      let answeredCount = 0;
      grid.innerHTML = activeQuestions.map((q, idx) => {
        const hasAns = Boolean(userAnswers[q.id]);
        const isDoubt = Boolean(doubtFlags[q.id]);
        if (hasAns) answeredCount++;
  
        let cls = 'empty';
        if (isDoubt) cls = 'doubt';
        else if (hasAns) cls = 'answered';
  
        return `<button type="button" class="nav-num ${cls} ${idx === currentIndex ? 'current' : ''}" data-jump-idx="${idx}">${idx + 1}</button>`;
      }).join('');
  
      document.getElementById('answeredCounter').textContent = `${answeredCount}/${activeQuestions.length} Dijawab`;
    }
  
    // =========================================================
    // ANTI-SPOILER SIDEBAR: COMPLETION & PACING ONLY
    // =========================================================
    function updateSessionStatusWidget() {
      const total = activeQuestions.length || 1;
      let answered = 0;
      const cat = {
        TWK: { a: 0, t: 0 },
        TIU: { a: 0, t: 0 },
        TKP: { a: 0, t: 0 }
      };
  
      activeQuestions.forEach(q => {
        if (cat[q.category]) cat[q.category].t++;
        if (userAnswers[q.id]) {
          answered++;
          if (cat[q.category]) cat[q.category].a++;
        }
      });
  
      const pct = Math.round((answered / total) * 100);
      document.getElementById('statusProgressPct').textContent = `${pct}% (${answered}/${total})`;
      document.getElementById('statusProgressBar').style.width = `${pct}%`;
  
      const fmt = obj => (obj.t > 0 ? `${obj.a}/${obj.t}` : '-');
      document.getElementById('statusTwkCount').textContent = fmt(cat.TWK);
      document.getElementById('statusTiuCount').textContent = fmt(cat.TIU);
      document.getElementById('statusTkpCount').textContent = fmt(cat.TKP);
  
      const avgSec = Helper.getAverageTimeSpent(activeQuestions, userAnswers);
      const avgEl = document.getElementById('statusAvgPacing');
      if (avgEl) {
        avgEl.textContent = Helper.formatMMSS(avgSec);
        avgEl.classList.remove('text-ok', 'text-warn', 'text-danger');
        if (avgSec <= 35) avgEl.classList.add('text-ok');
        else if (avgSec <= 54) avgEl.classList.add('text-warn');
        else avgEl.classList.add('text-danger');
      }
  
      const pgKey = prefs.pgCategory || 'UMUM';
      const pg = Data.PG_CONFIGS[pgKey] || Data.PG_CONFIGS.UMUM;
      document.getElementById('statusPgTargetRef').textContent = pgKey === 'UMUM'
        ? `🎯 Target Umum: TWK ≥${pg.twk} • TIU ≥${pg.tiu} • TKP ≥${pg.tkp}`
        : `🎯 Target ${pg.label}: Total ≥${pg.total} • TIU ≥${pg.tiu}`;
    }
  
    function pauseExamToLobby() {
      persistActiveSession();
      stopExamTimer();
      Helper.stopStopwatch();
      isExamActive = false;
      document.getElementById('timerBox').classList.add('hidden');
      switchView('lobbyView');
      renderResumeBanner();
      updateLobbyCounts();
      showToast('Sesi disimpan otomatis! Kamu bisa lanjutkan kapan saja dari Lobi.');
    }
  
    function abortExam() {
      if (!confirm('Batalkan sesi ini? Jawaban pada sesi aktif akan dihapus.')) return;
      stopExamTimer();
      Helper.stopStopwatch();
      Helper.resetState();
      Data.clearActiveSession();
      isExamActive = false;
      document.getElementById('timerBox').classList.add('hidden');
      switchView('lobbyView');
      renderResumeBanner();
      updateLobbyCounts();
      showToast('Sesi ujian dibatalkan.');
    }
  
    // =========================================================
    // FINISH EXAM, SKD 550 PROJECTION & RESULT REPORT
    // =========================================================
    function handleFinishExamClick() {
      const unanswered = activeQuestions.filter(q => !userAnswers[q.id]).length;
      const btn = document.getElementById('btnFinishExam');
  
      if (unanswered > 0 && btn && btn.dataset.confirmed !== 'true') {
        btn.dataset.confirmed = 'true';
        showToast(`Masih ada ${unanswered} soal kosong. Klik Selesai sekali lagi untuk mengakhiri.`);
        if (finishConfirmTimer) clearTimeout(finishConfirmTimer);
        finishConfirmTimer = setTimeout(() => {
          btn.dataset.confirmed = 'false';
        }, 4500);
        return;
      }
  
      if (btn) btn.dataset.confirmed = 'false';
      finishExam();
    }
  
    function computeFinalProjection() {
      const pgKey = prefs.pgCategory || 'UMUM';
      const pg = Data.PG_CONFIGS[pgKey] || Data.PG_CONFIGS.UMUM;
  
      const stats = {
        TWK: { score: 0, max: 0, count: 0, correct: 0, fullMax: 150, pg: pg.twk },
        TIU: { score: 0, max: 0, count: 0, correct: 0, fullMax: 175, pg: pg.tiu },
        TKP: { score: 0, max: 0, count: 0, maxCount: 0, fullMax: 225, pg: pg.tkp }
      };
  
      activeQuestions.forEach(q => {
        const cat = stats[q.category];
        if (!cat) return;
        cat.count += 1;
        cat.max += 5;
  
        const ans = userAnswers[q.id];
        const chosen = q.options.find(o => o.label === ans);
        const pts = chosen ? chosen.score : 0;
        cat.score += pts;
        if (pts === 5) {
          if (q.category === 'TKP') cat.maxCount += 1;
          else cat.correct += 1;
        }
      });
  
      const projTwk = stats.TWK.max > 0 ? Math.round((stats.TWK.score / stats.TWK.max) * 150) : null;
      const projTiu = stats.TIU.max > 0 ? Math.round((stats.TIU.score / stats.TIU.max) * 175) : null;
      const projTkp = stats.TKP.max > 0 ? Math.round((stats.TKP.score / stats.TKP.max) * 225) : null;
  
      stats.TWK.proj = projTwk;
      stats.TIU.proj = projTiu;
      stats.TKP.proj = projTkp;
  
      stats.TWK.pass = projTwk !== null && projTwk >= pg.twk;
      stats.TIU.pass = projTiu !== null && projTiu >= pg.tiu;
      stats.TKP.pass = projTkp !== null && projTkp >= pg.tkp;
  
      const totalProj = (projTwk || 0) + (projTiu || 0) + (projTkp || 0);
      const allSubtestsPresent = stats.TWK.count > 0 && stats.TIU.count > 0 && stats.TKP.count > 0;
  
      let overallPass = false;
      if (allSubtestsPresent) {
        overallPass = pgKey === 'UMUM'
          ? (stats.TWK.pass && stats.TIU.pass && stats.TKP.pass)
          : (stats.TIU.pass && totalProj >= pg.total);
      } else {
        const activeCats = ['TWK', 'TIU', 'TKP'].filter(k => stats[k].count > 0);
        overallPass = activeCats.every(k => stats[k].pass);
      }
  
      return { stats, totalProj, pg, pgKey, overallPass, allSubtestsPresent };
    }
  
    function finishExam() {
      stopExamTimer();
      Helper.stopStopwatch();
      Helper.closeDrawer();
      isExamActive = false;
      Data.clearActiveSession();
  
      document.getElementById('timerBox').classList.add('hidden');
  
      const proj = computeFinalProjection();
      let totalScore = 0;
      let earnedXp = 0;
      let sessionWrongCount = 0;
      const subtopicStats = {};
  
      activeQuestions.forEach(q => {
        const ans = userAnswers[q.id];
        const chosen = q.options.find(o => o.label === ans);
        const pts = chosen ? chosen.score : 0;
  
        totalScore += pts;
        if (pts < 5) sessionWrongCount++;
  
        if (!subtopicStats[q.subtopic]) {
          subtopicStats[q.subtopic] = { category: q.category, score: 0, max: 0 };
        }
        subtopicStats[q.subtopic].score += pts;
        subtopicStats[q.subtopic].max += 5;
  
        const modeBoost = activeSimMode === 'CAT' ? 1.25 : 1;
        if (pts === 5) {
          rpgStats.streak += 1;
          const mult = rpgStats.streak >= 5 ? 3 : (rpgStats.streak >= 3 ? 2 : 1);
          earnedXp += Math.round(20 * mult * modeBoost);
        } else {
          rpgStats.streak = 0;
          earnedXp += Math.round(pts * 2 * modeBoost);
        }
  
        if (q.category === 'TWK') {
          if (pts === 5) rpgStats.twk.correct++;
          else rpgStats.twk.wrong++;
        } else if (q.category === 'TIU') {
          if (pts === 5) rpgStats.tiu.correct++;
          else rpgStats.tiu.wrong++;
        } else if (q.category === 'TKP') {
          if (pts === 5) rpgStats.tkp.max++;
          else rpgStats.tkp.sub++;
        }
      });
  
      rpgStats.xp += earnedXp;
      rpgStats.totalScore = (rpgStats.totalScore || 0) + totalScore;
      Data.saveRpgStats(rpgStats);
  
      mistakesBank = Data.recordMistakesFromSession(activeQuestions, userAnswers);
  
      const snapshot = {
        id: `sesi-${Date.now()}`,
        timestamp: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
        examType: activeExamType,
        simMode: activeSimMode,
        totalScore,
        maxSessionScore: activeQuestions.length * 5,
        projectedTotal: proj.totalProj,
        overallPass: proj.overallPass,
        pgLabel: proj.pg.label,
        earnedXp,
        subtestBreakdown: {
          TWK: { score: proj.stats.TWK.score, max: proj.stats.TWK.max, correct: proj.stats.TWK.correct, count: proj.stats.TWK.count },
          TIU: { score: proj.stats.TIU.score, max: proj.stats.TIU.max, correct: proj.stats.TIU.correct, count: proj.stats.TIU.count },
          TKP: { score: proj.stats.TKP.score, max: proj.stats.TKP.max, maxCount: proj.stats.TKP.maxCount, count: proj.stats.TKP.count }
        },
        questions: activeQuestions.map(q => ({
          ...q,
          userAnswer: userAnswers[q.id] || null,
          timeSpentSec: Helper.getTimeSpent(q.id)
        }))
      };
      examHistory = Data.addHistorySession(snapshot);
      if (Cloud) Cloud.scheduleSync(1500);
  
      updateRpgHeader();
      updateLobbyCounts();
      renderResumeBanner();
      renderResultView(proj, totalScore, earnedXp, subtopicStats, sessionWrongCount);
      switchView('resultView');
    }
  
    function renderResultView(proj, totalScore, earnedXp, subtopicStats, sessionWrongCount) {
      const maxSessionScore = activeQuestions.length * 5;
      document.getElementById('projectedTotalDisplay').textContent = proj.allSubtestsPresent
        ? `${proj.totalProj} / 550`
        : `${proj.totalProj}`;
      document.getElementById('totalScoreDisplay').textContent = `${totalScore} / ${maxSessionScore}`;
      document.getElementById('earnedXpDisplay').textContent = `+${earnedXp} XP`;
  
      const badge = document.getElementById('finalVerdictBadge');
      const headline = document.getElementById('resultHeadline');
      const subhead = document.getElementById('resultSubheadline');
  
      if (proj.overallPass) {
        badge.textContent = `LULUS PG (${proj.pg.label.toUpperCase()})`;
        badge.className = 'verdict-badge';
        headline.textContent = 'Selamat! Proyeksi SKD Anda Tembus Ambang Batas';
      } else {
        badge.textContent = `BELUM LULUS PG (${proj.pg.label.toUpperCase()})`;
        badge.className = 'verdict-badge fail';
        headline.textContent = 'Perlu Peningkatan pada Subtes Kritis';
      }
  
      subhead.textContent = activeSimMode === 'CAT'
        ? 'Diselesaikan dalam Mode Ujian CAT Murni (+25% bonus XP).'
        : 'Diselesaikan dalam Mode Latihan Terpandu • Konversi skala penuh 110 soal BKN.';
  
      document.getElementById('subtestCards').innerHTML = ['TWK', 'TIU', 'TKP'].map(cat => {
        const d = proj.stats[cat];
        if (d.count === 0) {
          return `
            <div class="subtest-card inactive">
              <span class="tag tag-soft">${cat}</span>
              <p class="card-sub mt-sm">Tidak diujikan pada sesi ini.</p>
            </div>
          `;
        }
        const pct = Math.round((d.score / d.max) * 100);
        const passText = d.pg > 0
          ? (d.pass ? `Lulus PG (≥${d.pg})` : `Di Bawah PG (<${d.pg})`)
          : `Akurasi ${pct}%`;
  
        return `
          <div class="subtest-card ${d.pass ? 'pass' : 'fail'}">
            <div class="subtest-top">
              <span class="tag tag-navy">${cat}</span>
              <span class="tag ${d.pass ? 'tag-ok' : 'tag-rose'}">${passText}</span>
            </div>
            <div class="subtest-mid">
              <div>
                <div class="card-sub">Proyeksi Skala BKN</div>
                <strong style="font-size:1.5rem;font-weight:900;">${d.proj}</strong>
                <span class="meta-count">/ ${d.fullMax}</span>
              </div>
              <div style="text-align:right;">
                <div class="card-sub">Skor Sesi</div>
                <strong class="mono">${d.score}/${d.max} (${pct}%)</strong>
              </div>
            </div>
            <div class="chart-track" style="margin-top:8px;">
              <div class="chart-bar ${d.pass ? 'bar-ok' : 'bar-bad'}" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
  
      const weakTopics = [];
      document.getElementById('subtopicChart').innerHTML = Object.entries(subtopicStats).map(([topic, info]) => {
        const pct = Math.round((info.score / info.max) * 100);
        if (pct < 80) weakTopics.push({ topic, category: info.category, pct });
        const barCls = pct >= 80 ? 'bar-ok' : (pct >= 60 ? 'bar-warn' : 'bar-bad');
        return `
          <div>
            <div class="chart-head">
              <span><span class="meta-count">[${esc(info.category)}]</span> ${esc(topic)}</span>
              <span class="mono">${info.score}/${info.max} (${pct}%)</span>
            </div>
            <div class="chart-track">
              <div class="chart-bar ${barCls}" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
  
      const avgSec = activeQuestions.length > 0
        ? Math.round(activeQuestions.reduce((acc, q) => acc + Helper.getTimeSpent(q.id), 0) / activeQuestions.length)
        : 0;
      const pacingClass = avgSec <= 54 ? 'sw-fast' : 'sw-warn';
      const pacingBlock = `<div class="pacing-summary-pill ${pacingClass}">⏱️ Rata-rata kecepatan: <strong>${avgSec} detik/soal</strong> (Target CAT BKN ≤ 54 detik).</div>`;
  
      const recBox = document.getElementById('recommendationBox');
      if (weakTopics.length === 0) {
        recBox.innerHTML = `
          ${pacingBlock}
          <p><strong class="text-ok">Performa Luar Biasa!</strong> Seluruh sub-materi mencapai akurasi ≥ 80%.</p>
          <p>Tambahkan 15 soal baru ke bank untuk mengumpulkan paket tryout stamina 30, 55, hingga 110 soal BKN!</p>
        `;
      } else {
        weakTopics.sort((a, b) => a.pct - b.pct);
        const itemsHtml = weakTopics.map(w => `<li><strong>${esc(w.topic)} (${esc(w.category)})</strong> — Akurasi ${w.pct}%</li>`).join('');
        recBox.innerHTML = `
          ${pacingBlock}
          <p>Sub-materi prioritas yang perlu segera diperkuat:</p>
          <ul>${itemsHtml}</ul>
          <p>Gunakan tombol <strong>💬 Tanya Mentor AI</strong> di bawah untuk membedah kenapa pilihanmu kurang maksimal.</p>
        `;
      }
  
      const drillBtn = document.getElementById('btnResultDrillMistakes');
      if (drillBtn) {
        drillBtn.classList.toggle('hidden', sessionWrongCount === 0);
        drillBtn.textContent = `🎯 Latih Ulang ${sessionWrongCount} Soal Belum Maksimal`;
      }
  
      currentReviewFilter = 'ALL';
      syncReviewFilterButtons();
      renderReviewList();
    }
  
    function syncReviewFilterButtons() {
      document.querySelectorAll('#reviewFilters .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === currentReviewFilter);
      });
    }
  
    function renderReviewList() {
      const container = document.getElementById('reviewList');
      if (!container) return;
  
      const list = activeQuestions.map((q, idx) => {
        const ans = userAnswers[q.id] || null;
        const chosen = q.options.find(o => o.label === ans);
        const pts = chosen ? chosen.score : 0;
        return { q, idx, ans, pts, isMax: pts === 5, spent: Helper.getTimeSpent(q.id) };
      }).filter(item => {
        if (currentReviewFilter === 'WRONG') return !item.isMax;
        if (currentReviewFilter === 'CORRECT') return item.isMax;
        return true;
      });
  
      if (list.length === 0) {
        container.innerHTML = '<div class="empty-state">Tidak ada soal pada filter kategori ini.</div>';
        return;
      }
  
      container.innerHTML = list.map(item =>
        buildReviewCardHtml(item.q, item.idx, item.ans, item.pts, item.spent, `res-${item.idx}`)
      ).join('');
    }
  
    // =========================================================
    // REVIEW CARD + 💬 TANYA MENTOR AI
    // =========================================================
    function buildReviewCardHtml(q, idx, userAns, pts, spentSec, cardId) {
      reviewMentorMap.set(cardId, { q, userAns });
  
      const bestOpt = q.options.reduce((a, b) => (a.score > b.score ? a : b));
      const isMax = pts === 5;
  
      const optsHtml = q.options.map(opt => {
        const isUser = opt.label === userAns;
        const isBest = opt.label === bestOpt.label;
        let cls = '';
        if (isBest) cls = 'best';
        else if (isUser) cls = 'wrong';
  
        const rightBadges = [
          isUser ? '<span class="tag tag-navy">Pilihanmu</span>' : '',
          q.category === 'TKP'
            ? `<span class="tag tag-soft">Skor ${opt.score}</span>`
            : (isBest ? '<span class="tag tag-ok">Kunci (+5)</span>' : '')
        ].filter(Boolean).join(' ');
  
        return `
          <div class="review-opt ${cls}">
            <strong>${esc(opt.label)}.</strong>
            <span style="flex:1;">${esc(opt.text)}</span>
            ${rightBadges}
          </div>
        `;
      }).join('');
  
      const timeTag = typeof spentSec === 'number'
        ? `<span class="tag ${spentSec <= 54 ? 'tag-soft' : 'tag-amber'} mono">⏱️ ${Helper.formatMMSS(spentSec)}</span>`
        : '';
  
      const quickQ1 = !isMax && userAns
        ? `Kenapa pilihanku (${userAns}) kalah dibanding kunci (${bestOpt.label})?`
        : `Kenapa opsi ${bestOpt.label} paling kuat dibanding opsi lain?`;
      const quickQ2 = 'Jelaskan cara cepat menyingkirkan opsi pengecohnya';
      const quickQ3 = 'Berikan 1 contoh skenario singkat yang mirip';
  
      return `
        <article class="review-card">
          <div class="review-top">
            <div class="q-header-left">
              <span class="tag tag-navy">No. ${idx + 1}</span>
              <span class="tag tag-soft">${esc(q.category)} • ${esc(q.subtopic)}</span>
              ${timeTag}
            </div>
            <span class="tag ${isMax ? 'tag-ok' : 'tag-rose'}">
              ${isMax ? `✓ Maksimal (+${pts})` : `✕ Poin Anda: +${pts} (Maks +5)`}
            </span>
          </div>
  
          ${q.stimulus ? `<div class="q-stimulus">${esc(q.stimulus)}</div>` : ''}
          <p style="font-size:0.86rem;font-weight:700;white-space:pre-line;">${esc(q.question)}</p>
  
          <div class="review-opts">${optsHtml}</div>
  
          <div class="review-boxes">
            <div class="review-explain-box"><strong>📘 Pembahasan Konsep:</strong>\n${esc(q.explanation)}</div>
            <div class="review-trick-box"><strong>⚡ Trik Rahasia Cepat BKN:</strong>\n${esc(q.secretTrick)}</div>
          </div>
  
          <!-- 💬 Tanya Mentor AI -->
          <div class="mentor-wrap">
            <div class="mentor-bar">
              <span class="meta-count">Masih ragu dengan bedah opsi nomor ini?</span>
              <button type="button" class="btn-outline btn-sm" data-mentor-toggle="${esc(cardId)}">
                💬 Tanya Mentor AI
              </button>
            </div>
  
            <div id="mentor-panel-${esc(cardId)}" class="mentor-panel hidden">
              <div class="mentor-quick-row">
                <button type="button" class="mentor-chip" data-mentor-quick="${esc(cardId)}" data-qtext="${esc(quickQ1)}">${esc(quickQ1)}</button>
                <button type="button" class="mentor-chip" data-mentor-quick="${esc(cardId)}" data-qtext="${esc(quickQ2)}">Cara buang pengecoh</button>
                <button type="button" class="mentor-chip" data-mentor-quick="${esc(cardId)}" data-qtext="${esc(quickQ3)}">Contoh mirip</button>
              </div>
              <div class="mentor-input-row">
                <input type="text" id="mentor-input-${esc(cardId)}" class="text-input" placeholder="Tanyakan apa saja tentang soal ini ke Mentor AI..." autocomplete="off" />
                <button type="button" class="btn-primary btn-sm" data-mentor-send="${esc(cardId)}">Kirim</button>
              </div>
              <div id="mentor-reply-${esc(cardId)}" class="mentor-reply hidden"></div>
            </div>
          </div>
        </article>
      `;
    }
  
    async function handleMentorAsk(cardId, overrideQuestion = null) {
      const entry = reviewMentorMap.get(cardId);
      if (!entry) return;
  
      const inputEl = document.getElementById(`mentor-input-${cardId}`);
      const replyEl = document.getElementById(`mentor-reply-${cardId}`);
      const sendBtn = document.querySelector(`[data-mentor-send="${cardId}"]`);
      if (!replyEl) return;
  
      const questionText = (overrideQuestion !== null ? overrideQuestion : (inputEl ? inputEl.value : '')).trim();
      if (!questionText) {
        showToast('Tulis pertanyaanmu atau klik salah satu pertanyaan cepat.');
        return;
      }
  
      if (inputEl) inputEl.value = questionText;
  
      if (!Data.getApiKey()) {
        openModal('settingsModal');
        showToast('Atur API Key Gemini dulu agar bisa chat dengan Mentor AI!');
        return;
      }
  
      replyEl.classList.remove('hidden');
      replyEl.innerHTML = '⏳ Mentor AI sedang membedah perbandingan opsi...';
      if (sendBtn) sendBtn.disabled = true;
  
      try {
        const res = await AI.askMentorFollowup(entry.q, entry.userAns, questionText);
        replyEl.innerHTML =
          `<div><strong>🎓 Mentor SKD AI:</strong>\n${esc(res.text)}</div>` +
          `<div class="mentor-reply-meta">Dijawab oleh ${esc(res.modelUsed)}</div>`;
      } catch (err) {
        replyEl.innerHTML = `<span style="color:var(--danger);font-weight:700;">Gagal menghubungi Mentor AI: ${esc(err.message)}</span>`;
      } finally {
        if (sendBtn) sendBtn.disabled = false;
      }
    }
  
    function handleReviewContainerClick(e) {
      const toggleBtn = e.target.closest('[data-mentor-toggle]');
      if (toggleBtn) {
        const cardId = toggleBtn.dataset.mentorToggle;
        const panel = document.getElementById(`mentor-panel-${cardId}`);
        if (panel) {
          panel.classList.toggle('hidden');
          const inp = document.getElementById(`mentor-input-${cardId}`);
          if (!panel.classList.contains('hidden') && inp) inp.focus();
        }
        return;
      }
  
      const quickBtn = e.target.closest('[data-mentor-quick]');
      if (quickBtn) {
        handleMentorAsk(quickBtn.dataset.mentorQuick, quickBtn.dataset.qtext);
        return;
      }
  
      const sendBtn = e.target.closest('[data-mentor-send]');
      if (sendBtn) {
        handleMentorAsk(sendBtn.dataset.mentorSend);
      }
    }
  
    // =========================================================
    // 📈 GRAFIK TREN PROYEKSI SKOR 550 (SVG MURNI RINGAN)
    // =========================================================
    function renderHistoryTrendChart() {
      const container = document.getElementById('historyTrendChart');
      if (!container) return;

      // Hanya masukkan sesi paket lengkap (>= 15 soal & ada subtes campuran) ke Grafik Tren 550
      const fullSessions = examHistory.filter(ses => {
        const qCount = Array.isArray(ses.questions) ? ses.questions.length : Math.round((ses.maxSessionScore || 0) / 5);
        return qCount >= 15 && ses.examType === 'ALL';
      });

      if (fullSessions.length === 0) {
        container.innerHTML = `
          <div class="trend-chart-head">
            <span class="trend-chart-title">📈 Grafik Tren Proyeksi SKD (Skala 550)</span>
          </div>
          <div class="empty-state" style="padding:16px;">
            Belum ada sesi Simulasi Paket Lengkap (≥ 15 soal). Paket latihan 5 soal tidak dihitung di grafik tren agar kurva 550 tetap akurat.
          </div>
        `;
        return;
      }

      // Ambil maks 12 sesi lengkap terbaru dalam urutan kronologis (lama -> baru)
      const series = fullSessions.slice(0, 12).reverse();
      const pgKey = prefs.pgCategory || 'UMUM';
      const pgTotal = (Data.PG_CONFIGS[pgKey] || Data.PG_CONFIGS.UMUM).total;

      const latest = series[series.length - 1].projectedTotal || 0;
      const prev = series.length >= 2 ? (series[series.length - 2].projectedTotal || 0) : null;
      const avg = Math.round(series.reduce((s, item) => s + (item.projectedTotal || 0), 0) / series.length);
  
      let deltaTag = `<span class="tag tag-soft">Rata-rata: ${avg}/550</span>`;
      if (prev !== null) {
        const diff = latest - prev;
        const sign = diff > 0 ? `+${diff}` : `${diff}`;
        const cls = diff >= 0 ? 'tag-ok' : 'tag-rose';
        deltaTag = `<span class="tag ${cls}">${diff >= 0 ? '📈' : '📉'} ${sign} vs sesi lalu</span> <span class="tag tag-soft">Rata-rata ${avg}</span>`;
      }
  
      // Dimensi koordinat SVG
      const W = 560;
      const H = 172;
      const padL = 38;
      const padR = 22;
      const padT = 22;
      const padB = 26;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const maxY = 550;
  
      const yFor = val => {
        const clamped = Math.max(0, Math.min(maxY, val));
        return padT + plotH - (clamped / maxY) * plotH;
      };
  
      const xFor = idx => {
        if (series.length === 1) return padL + plotW / 2;
        return padL + (idx / (series.length - 1)) * plotW;
      };
  
      // Grid horizontal & label Y
      const yTicks = [0, 200, 350, 550];
      const gridLines = yTicks.map(v => {
        const y = yFor(v).toFixed(1);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="1" />
          <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" fill="var(--text-muted)" font-size="9.5" font-family="var(--font-mono)">${v}</text>
        `;
      }).join('');
  
      // Garis target Passing Grade
      const pgY = yFor(pgTotal).toFixed(1);
      const pgLine = `
        <line x1="${padL}" y1="${pgY}" x2="${W - padR}" y2="${pgY}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="5 4" />
        <text x="${W - padR}" y="${Number(pgY) - 4}" text-anchor="end" fill="#d97706" font-size="9.5" font-weight="800">PG ${pgTotal}</text>
      `;
  
      // Titik & polyline
      const pts = series.map((ses, idx) => ({
        x: xFor(idx),
        y: yFor(ses.projectedTotal || 0),
        val: ses.projectedTotal || 0,
        pass: Boolean(ses.overallPass),
        num: fullSessions.length - (series.length - 1 - idx)
      }));
  
      const polyPoints = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const areaPath = pts.length > 1
        ? `M ${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} L ${pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
        : '';
  
      const nodesHtml = pts.map(p => {
        const fill = p.pass ? '#059669' : '#e11d48';
        return `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.8" fill="${fill}" stroke="var(--surface)" stroke-width="2" />
          <text x="${p.x.toFixed(1)}" y="${(p.y - 9).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="9.5" font-weight="800" font-family="var(--font-mono)">${p.val}</text>
          <text x="${p.x.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--text-muted)" font-size="9" font-family="var(--font-mono)">#${p.num}</text>
        `;
      }).join('');
  
      container.innerHTML = `
        <div class="trend-chart-head">
          <span class="trend-chart-title">📈 Tren Proyeksi Skor SKD 550 (${series.length} Sesi Terakhir)</span>
          <div class="trend-legend">${deltaTag}</div>
        </div>
        <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik tren proyeksi skor SKD">
          <defs>
            <linearGradient id="skdAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2563eb" stop-opacity="0.24" />
              <stop offset="100%" stop-color="#2563eb" stop-opacity="0.01" />
            </linearGradient>
          </defs>
          ${gridLines}
          ${pgLine}
          ${areaPath ? `<path d="${areaPath}" fill="url(#skdAreaGrad)" />` : ''}
          ${pts.length > 1 ? `<polyline points="${polyPoints}" fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${nodesHtml}
        </svg>
      `;
    }
  
    // =========================================================
    // MODALS: AI SETTINGS, TAMBAH KE BANK, JSON & BACKUP
    // =========================================================
    function openModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.remove('hidden');
    }
  
    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    }
  
    function updateApiKeyStatusUI() {
      const key = Data.getApiKey();
      const model = Data.getModel();
  
      const badge = document.getElementById('apiKeyStatusBadge');
      const inp = document.getElementById('geminiApiKeyInput');
      const sel = document.getElementById('geminiModelSelect');
      const activeLbl = document.getElementById('activeModelLabel');
  
      if (sel) sel.value = model;
      if (activeLbl) activeLbl.textContent = model;
      if (inp) inp.value = key;
  
      if (badge) {
        if (key) {
          badge.textContent = 'API Key Aktif ✓';
          badge.className = 'tag tag-ok';
        } else {
          badge.textContent = 'Belum Diatur';
          badge.className = 'tag tag-soft';
        }
      }
    }
  
    async function runAutoGenerate(mode = 'append', startImmediately = false) {
      if (isGeneratingAi) return;
  
      if (!Data.getApiKey()) {
        openModal('settingsModal');
        showToast('Masukkan API Key Gemini terlebih dahulu untuk Auto-Generate soal!');
        return;
      }
  
      isGeneratingAi = true;
      const btns = [
        document.getElementById('btnLobbyAddBank'),
        document.getElementById('btnLobbyAutoGen'),
        document.getElementById('btnResultAddBank'),
        document.getElementById('btnModalAddBank'),
        document.getElementById('btnModalAutoGen')
      ].filter(Boolean);
  
      const origLabels = btns.map(b => b.innerHTML);
      btns.forEach(b => {
        b.disabled = true;
        b.innerHTML = '⏳ Meracik 15 Soal...';
      });
  
      showToast(
        mode === 'append'
          ? `Menghubungi ${Data.getModel()} untuk menambah +15 soal baru ke bank...`
          : `Menghubungi ${Data.getModel()} untuk mengganti total 15 soal baru...`
      );
  
      try {
        const res = await AI.generateExamSet(questionBank);
  
        if (mode === 'append') {
          const merged = Data.appendToQuestionBank(res.questions);
          questionBank = merged.bank;
          if (Cloud) Cloud.scheduleSync(1500);
          showToast(
            `+${merged.addedCount} soal ditambahkan (${res.modelUsed})! Total bank sekarang: ${merged.totalCount} soal.`
          );
        } else {
          questionBank = res.questions;
          Data.saveQuestionBank(questionBank);
          Data.clearActiveSession();
          if (Cloud) Cloud.scheduleSync(1500);
          showToast(
            `Paket diganti (${res.modelUsed})! ${questionBank.length} soal baru (${res.counts.twk} TWK, ${res.counts.tiu} TIU, ${res.counts.tkp} TKP).`
          );
        }
  
        updateLobbyCounts();
        renderResumeBanner();
        closeModal('settingsModal');
  
        if (startImmediately) {
          // Mulai langsung dengan 15 soal segar yang barusan dibuat
          startExam('ALL', res.questions);
        }
      } catch (err) {
        showToast(`Gagal Auto-Generate: ${err.message}`);
      } finally {
        isGeneratingAi = false;
        btns.forEach((b, i) => {
          b.disabled = false;
          b.innerHTML = origLabels[i];
        });
      }
    }
  
    function handleManualJsonImport(replaceMode = true) {
      const textarea = document.getElementById('jsonInput');
      const raw = textarea ? textarea.value.trim() : '';
      if (!raw) {
        showToast('Tempelkan kode JSON paket soal terlebih dahulu.');
        return;
      }
  
      try {
        const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        const normalized = AI.normalizeQuestionList(parsed, 'custom');
  
        if (replaceMode) {
          questionBank = normalized;
          Data.saveQuestionBank(questionBank);
          Data.clearActiveSession();
          showToast(`Bank soal diganti dengan ${normalized.length} soal baru!`);
        } else {
          const merged = Data.appendToQuestionBank(normalized);
          questionBank = merged.bank;
          showToast(`+${merged.addedCount} soal baru ditambahkan! Total bank sekarang: ${merged.totalCount} soal.`);
        }
  
        if (textarea) textarea.value = '';
        updateLobbyCounts();
        renderResumeBanner();
        closeModal('settingsModal');
      } catch (err) {
        showToast(`Format JSON tidak valid: ${err.message}`);
      }
    }
  
    function exportBackupFile() {
      const payload = Data.buildBackupPayload();
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
  
      const dateTag = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cat-skd-2026-backup-${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
  
      showToast('File backup progres (.json) berhasil diunduh!');
    }
  
    function importBackupFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Data.restoreFromBackupJson(String(reader.result || ''));
          questionBank = Data.getQuestionBank();
          rpgStats = Data.getRpgStats();
          examHistory = Data.getHistory();
          mistakesBank = Data.getMistakes();
          prefs = Data.getPrefs();
  
          applyTheme(prefs.theme);
          applyFontScale(prefs.fontScale);
          applyLobbyPrefsUI();
          updateRpgHeader();
          updateLobbyCounts();
          renderResumeBanner();
          closeModal('settingsModal');
          showToast('Seluruh progres, XP, grafik, riwayat & bank soal berhasil dipulihkan!');
        } catch (err) {
          showToast(`Gagal memulihkan backup: ${err.message}`);
        }
      };
      reader.readAsText(file);
    }
  
    // =========================================================
    // HISTORY, TREND CHART, REVIEW ARCHIVE & MISTAKE BANK MODAL
    // =========================================================
    function openHistoryModal(initialTab = 'SESSIONS') {
      examHistory = Data.getHistory();
      mistakesBank = Data.getMistakes();
      renderHistorySummary();
      renderHistoryTrendChart();
      switchHistoryTab(initialTab);
      openModal('historyModal');
    }
  
    function switchHistoryTab(tab) {
      ['SESSIONS', 'REVIEW', 'MISTAKES'].forEach(t => {
        const btn = document.querySelector(`[data-history-tab="${t}"]`);
        if (btn) btn.classList.toggle('active', t === tab);
      });
  
      document.getElementById('historySessionsTab').classList.toggle('hidden', tab !== 'SESSIONS');
      document.getElementById('historyReviewTab').classList.toggle('hidden', tab !== 'REVIEW');
      document.getElementById('historyMistakesTab').classList.toggle('hidden', tab !== 'MISTAKES');
  
      if (tab === 'SESSIONS') renderHistorySessionsList();
      else if (tab === 'REVIEW') renderStoredReview(selectedHistoryIndex);
      else if (tab === 'MISTAKES') renderHistoryMistakesTab();
    }
  
    function renderHistorySummary() {
      const twk = rpgStats.twk;
      const tiu = rpgStats.tiu;
      const tkp = rpgStats.tkp;
      const tTwk = twk.correct + twk.wrong;
      const tTiu = tiu.correct + tiu.wrong;
      const tTkp = tkp.max + tkp.sub;
  
      const accTwk = tTwk > 0 ? Math.round((twk.correct / tTwk) * 100) : 0;
      const accTiu = tTiu > 0 ? Math.round((tiu.correct / tTiu) * 100) : 0;
      const accTkp = tTkp > 0 ? Math.round((tkp.max / tTkp) * 100) : 0;
  
      document.getElementById('historySummaryGrid').innerHTML = `
        <div class="hist-stat-card">
          <div class="label">Total Nilai Kumulatif</div>
          <div class="big">${rpgStats.totalScore || 0} Poin</div>
          <div class="sub">${rpgStats.xp || 0} XP • ${examHistory.length} Sesi</div>
        </div>
        <div class="hist-stat-card">
          <div class="label">Performa TWK</div>
          <div class="big">${twk.correct}B • ${twk.wrong}S</div>
          <div class="sub">Akurasi ${accTwk}% (${tTwk} soal)</div>
        </div>
        <div class="hist-stat-card">
          <div class="label">Performa TIU</div>
          <div class="big">${tiu.correct}B • ${tiu.wrong}S</div>
          <div class="sub">Akurasi ${accTiu}% (${tTiu} soal)</div>
        </div>
        <div class="hist-stat-card">
          <div class="label">Performa TKP</div>
          <div class="big">${tkp.max} Max • ${tkp.sub} &lt;5</div>
          <div class="sub">Rasio Skor 5: ${accTkp}% (${tTkp} soal)</div>
        </div>
      `;
  
      document.getElementById('historySessionCountLabel').textContent = `${examHistory.length} Sesi Tersimpan`;
    }
  
    function renderHistorySessionsList() {
      const el = document.getElementById('historySessionsTab');
      if (examHistory.length === 0) {
        el.innerHTML = '<div class="empty-state">Belum ada riwayat sesi ujian. Selesaikan minimal 1 sesi agar skor, grafik &amp; pembahasannya tersimpan otomatis di sini.</div>';
        return;
      }
  
      el.innerHTML = examHistory.map((ses, idx) => {
        const b = ses.subtestBreakdown || {};
        const modeLbl = ses.simMode === 'CAT' ? '🔒 CAT' : '🧭 Latihan';
        return `
          <div class="session-card">
            <div style="display:flex;flex-direction:column;gap:5px;">
              <div class="q-header-left">
                <span class="tag tag-navy">Sesi #${examHistory.length - idx}</span>
                <span class="tag tag-soft">${modeLbl}</span>
                <span class="meta-count">${esc(ses.timestamp)}</span>
                <span class="tag ${ses.overallPass ? 'tag-ok' : 'tag-rose'}">
                  ${ses.overallPass ? 'LULUS PG' : 'BELUM PG'} • ${ses.projectedTotal}/550
                </span>
              </div>
              <div class="meta-count" style="display:flex;flex-wrap:wrap;gap:10px;">
                <span>Skor: <strong>${ses.totalScore}/${ses.maxSessionScore}</strong></span>
                ${b.TWK?.count ? `<span>TWK: <strong>${b.TWK.correct}/${b.TWK.count}</strong></span>` : ''}
                ${b.TIU?.count ? `<span>TIU: <strong>${b.TIU.correct}/${b.TIU.count}</strong></span>` : ''}
                ${b.TKP?.count ? `<span>TKP Max: <strong>${b.TKP.maxCount}/${b.TKP.count}</strong></span>` : ''}
              </div>
            </div>
            <button type="button" class="btn-primary btn-sm" data-open-session-idx="${idx}">
              📖 Buka Pembahasan
            </button>
          </div>
        `;
      }).join('');
    }
  
    function renderStoredReview(idx) {
      const el = document.getElementById('historyReviewTab');
      const ses = examHistory[idx];
      if (!ses || !Array.isArray(ses.questions)) {
        el.innerHTML = '<div class="empty-state">Pilih salah satu sesi dari tab Daftar Sesi untuk membuka arsip pembahasannya.</div>';
        return;
      }
  
      const head = `
        <div class="panel-tint panel-blue">
          <div class="panel-row wrap-row">
            <strong>Arsip Sesi #${examHistory.length - idx} (${esc(ses.timestamp)})</strong>
            <span class="mono">Skor ${ses.totalScore}/${ses.maxSessionScore} • Proyeksi ${ses.projectedTotal}/550</span>
          </div>
        </div>
      `;
  
      const cards = ses.questions.map((q, qIdx) => {
        const chosen = q.options.find(o => o.label === q.userAnswer);
        const pts = chosen ? chosen.score : 0;
        return buildReviewCardHtml(q, qIdx, q.userAnswer, pts, q.timeSpentSec, `hist-${idx}-${qIdx}`);
      }).join('');
  
      el.innerHTML = head + cards;
    }
  
    function renderHistoryMistakesTab() {
      const el = document.getElementById('historyMistakesTab');
      mistakesBank = Data.getMistakes();
  
      if (mistakesBank.length === 0) {
        el.innerHTML = '<div class="empty-state">Keren! Tidak ada soal salah yang menumpuk saat ini.</div>';
        return;
      }
  
      const topBar = `
        <div class="panel-tint panel-amber">
          <div class="panel-row wrap-row">
            <strong>🎯 ${mistakesBank.length} Soal Belum Dikuasai (Skor &lt; 5)</strong>
            <div class="btn-row">
              <button type="button" id="btnDrillFromHistory" class="btn-primary btn-sm">▶ Latih Ulang Semua</button>
              <button type="button" id="btnClearMistakes" class="btn-outline-danger btn-sm">Kosongkan</button>
            </div>
          </div>
        </div>
      `;
  
      const items = mistakesBank.map((q, i) => `
        <div class="session-card">
          <div style="flex:1;min-width:220px;">
            <div class="q-header-left" style="margin-bottom:4px;">
              <span class="tag tag-soft">#${i + 1}</span>
              <span class="tag ${q.category === 'TWK' ? 'tag-twk' : (q.category === 'TIU' ? 'tag-tiu' : 'tag-tkp')}">${esc(q.category)}</span>
              <span class="meta-count">${esc(q.subtopic)}</span>
              <span class="tag tag-rose">Skor terakhir: ${q.lastScore ?? 0}</span>
            </div>
            <p class="small-note">${esc(q.question.slice(0, 150))}${q.question.length > 150 ? '…' : ''}</p>
          </div>
        </div>
      `).join('');
  
      el.innerHTML = topBar + items;
  
      const btnDrill = document.getElementById('btnDrillFromHistory');
      if (btnDrill) {
        btnDrill.addEventListener('click', () => {
          closeModal('historyModal');
          startExam('MISTAKES');
        });
      }
      const btnClear = document.getElementById('btnClearMistakes');
      if (btnClear) {
        btnClear.addEventListener('click', () => {
          if (!confirm('Kosongkan daftar Bank Soal Salah?')) return;
          Data.clearMistakes();
          mistakesBank = [];
          updateLobbyCounts();
          renderHistoryMistakesTab();
          showToast('Bank Soal Salah berhasil dikosongkan.');
        });
      }
    }

  // =========================================================
  // CLOUD SYNC UI & HANDLERS (FIREBASE GOOGLE AUTH)
  // =========================================================
  // =========================================================
  // CLOUD SYNC UI & HANDLERS (FIREBASE GOOGLE AUTH)
  // =========================================================
  function reloadAllLocalState() {
    questionBank = Data.getQuestionBank();
    rpgStats = Data.getRpgStats();
    examHistory = Data.getHistory();
    mistakesBank = Data.getMistakes();
    prefs = Data.getPrefs();

    applyTheme(prefs.theme);
    applyFontScale(prefs.fontScale);
    applyLobbyPrefsUI();
    updateRpgHeader();
    updateLobbyCounts();
    renderResumeBanner();
  }

  function initCloudSyncUI() {
    if (!Cloud) return;

    const badge = document.getElementById('cloudSyncStatusBadge');
    const desc = document.getElementById('cloudAccountDesc');
    const outRow = document.getElementById('cloudSignedOutRow');
    const inRow = document.getElementById('cloudSignedInRow');

    Cloud.onAuthChange(state => {
      if (!badge || !desc || !outRow || !inRow) return;

      if (!state.configured) {
        badge.textContent = 'Config Belum Diisi';
        badge.className = 'tag tag-amber';
        desc.textContent = 'Isi FIREBASE_CONFIG di js/cloud-sync.js untuk mengaktifkan Login Google & Cloud Sync.';
        outRow.classList.remove('hidden');
        inRow.classList.add('hidden');
        return;
      }

      if (state.signedIn) {
        const timeStr = state.lastSyncAt
          ? new Date(state.lastSyncAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
          : 'Aktif';
        badge.textContent = state.syncing ? '⏳ Menyinkronkan...' : `✓ Tersinkron (${timeStr})`;
        badge.className = 'tag tag-ok';
        desc.innerHTML = `Login sebagai <strong>${esc(state.name)}</strong> (${esc(state.email)}). Progres otomatis tersimpan ke cloud setiap selesai sesi.`;
        outRow.classList.add('hidden');
        inRow.classList.remove('hidden');
      } else {
        badge.textContent = 'Belum Login';
        badge.className = 'tag tag-soft';
        desc.textContent = 'Login dengan akun Google untuk menyinkronkan XP, pangkat, riwayat, grafik tren & bank soal otomatis antara HP dan PC.';
        outRow.classList.remove('hidden');
        inRow.classList.add('hidden');
      }
    });

    if (Cloud.isConfigured() && navigator.onLine !== false) {
      Cloud.ensureFirebase()
        .then(() => Cloud.pullFromCloud({ silent: true }))
        .then(res => {
          if (res === 'pulled') {
            reloadAllLocalState();
          }
        })
        .catch(() => {});
    }

    const btnIn = document.getElementById('btnGoogleSignIn');
    const btnOut = document.getElementById('btnGoogleSignOut');
    const btnPull = document.getElementById('btnCloudPull');
    const btnPush = document.getElementById('btnCloudPush');

    if (btnIn) {
      btnIn.addEventListener('click', async () => {
        try {
          btnIn.disabled = true;
          btnIn.textContent = '⏳ Menghubungkan Google...';
          const user = await Cloud.signInGoogle();
          if (user) {
            reloadAllLocalState();
            showToast(`☁️ Login berhasil (${user.email})! Progres sudah disinkronkan.`);
          }
        } catch (err) {
          showToast(`Gagal Login Google: ${err.message}`);
        } finally {
          btnIn.disabled = false;
          btnIn.textContent = '🔐 Login dengan Google';
        }
      });
    }

    if (btnPull) {
      btnPull.addEventListener('click', async () => {
        try {
          btnPull.disabled = true;
          const res = await Cloud.pullFromCloud({ silent: false });
          reloadAllLocalState();
          showToast(
            res === 'pulled'
              ? '⬇ Progres terbaru dari Cloud berhasil dimuat ke perangkat ini!'
              : '☁️ Data lokal saat ini diunggah ke Cloud.'
          );
        } catch (err) {
          showToast(`Gagal tarik data Cloud: ${err.message}`);
        } finally {
          btnPull.disabled = false;
        }
      });
    }

    if (btnPush) {
      btnPush.addEventListener('click', async () => {
        try {
          btnPush.disabled = true;
          await Cloud.pushToCloud();
          showToast('⬆ Progres perangkat ini berhasil disimpan ke Cloud!');
        } catch (err) {
          showToast(`Gagal simpan ke Cloud: ${err.message}`);
        } finally {
          btnPush.disabled = false;
        }
      });
    }

    if (btnOut) {
      btnOut.addEventListener('click', async () => {
        await Cloud.signOutGoogle();
        showToast('Berhasil keluar dari akun Google.');
      });
    }
  }

    // =========================================================
    // TOAST NOTIFICATION
    // =========================================================
    function showToast(msg) {
      const box = document.getElementById('toastBox');
      const txt = document.getElementById('toastMsg');
      if (!box || !txt) return;
      txt.textContent = msg;
      box.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        box.classList.remove('show');
      }, 3400);
    }
  
    // =========================================================
    // EVENT BINDINGS
    // =========================================================
    function bindEvents() {
      // Topbar
      const btnInstall = document.getElementById('btnInstallApp');
      if (btnInstall) btnInstall.addEventListener('click', triggerInstallApp);
  
      document.getElementById('btnToggleTheme').addEventListener('click', () => {
        applyTheme(prefs.theme === 'dark' ? 'light' : 'dark');
      });
      document.getElementById('btnHeaderStats').addEventListener('click', () => openHistoryModal('SESSIONS'));
      document.getElementById('btnOpenHistory').addEventListener('click', () => openHistoryModal('SESSIONS'));
      document.getElementById('btnOpenSettings').addEventListener('click', () => {
        updateApiKeyStatusUI();
        openModal('settingsModal');
      });
  
      // Lobby Resume Banner
      document.getElementById('btnResumeSession').addEventListener('click', resumeSavedSession);
      document.getElementById('btnDiscardSession').addEventListener('click', () => {
        Data.clearActiveSession();
        renderResumeBanner();
        showToast('Sesi tersimpan dihapus.');
      });
  
      // Lobby Controls
      document.querySelectorAll('[data-sim-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          prefs = Data.savePrefs({ simMode: btn.dataset.simMode });
          applyLobbyPrefsUI();
        });
      });
  
      document.getElementById('shuffleToggleCheckbox').addEventListener('change', e => {
        prefs = Data.savePrefs({ shuffleEnabled: e.target.checked });
        showToast(prefs.shuffleEnabled ? '🔀 Acak Urutan Soal & Opsi A–E diaktifkan.' : 'Urutan soal & opsi mengikuti urutan asli bank.');
      });
  
      document.getElementById('timerToggleCheckbox').addEventListener('change', e => {
        prefs = Data.savePrefs({ isTimerEnabled: e.target.checked });
        updateLobbyCounts();
        showToast(prefs.isTimerEnabled ? 'Timer CAT diaktifkan.' : 'Mode Santai aktif: Timer dinonaktifkan.');
      });
  
      document.getElementById('examLimitSelect').addEventListener('change', e => {
        prefs = Data.savePrefs({ examLimit: e.target.value });
        updateLobbyCounts();
        showToast(e.target.value === 'ALL' ? 'Sesi akan memuat seluruh soal di bank.' : `Target sesi diatur ke ${e.target.value} soal.`);
      });
  
      document.getElementById('pgCategorySelect').addEventListener('change', e => {
        prefs = Data.savePrefs({ pgCategory: e.target.value });
        if (isExamActive) updateSessionStatusWidget();
      });
  
      document.querySelectorAll('[data-start-exam]').forEach(btn => {
        btn.addEventListener('click', () => startExam(btn.dataset.startExam));
      });
  
      document.getElementById('btnStartMistakes').addEventListener('click', () => startExam('MISTAKES'));
      document.getElementById('btnLobbyAddBank').addEventListener('click', () => runAutoGenerate('append', false));
      document.getElementById('btnLobbyAutoGen').addEventListener('click', () => runAutoGenerate('replace', false));
      document.getElementById('btnLobbySettings').addEventListener('click', () => {
        updateApiKeyStatusUI();
        openModal('settingsModal');
      });
  
      // Exam Controls
      document.getElementById('btnFontDec').addEventListener('click', () => applyFontScale((prefs.fontScale || 1) - 0.1));
      document.getElementById('btnFontInc').addEventListener('click', () => applyFontScale((prefs.fontScale || 1) + 0.1));
  
      document.getElementById('btnPrev').addEventListener('click', () => {
        if (currentIndex > 0) navigateTo(currentIndex - 1);
      });
      document.getElementById('btnDoubt').addEventListener('click', () => {
        const q = activeQuestions[currentIndex];
        if (!q) return;
        doubtFlags[q.id] = !doubtFlags[q.id];
        renderQuestion();
        persistActiveSession();
      });
      document.getElementById('btnSkip').addEventListener('click', () => {
        navigateTo(currentIndex < activeQuestions.length - 1 ? currentIndex + 1 : 0);
      });
      document.getElementById('btnSaveNext').addEventListener('click', () => {
        navigateTo(currentIndex < activeQuestions.length - 1 ? currentIndex + 1 : 0);
      });
  
      // Event delegation for Options & Manual Strike
      document.getElementById('qOptions').addEventListener('click', e => {
        const strikeBtn = e.target.closest('[data-strike-label]');
        if (strikeBtn) {
          e.stopPropagation();
          Helper.toggleManualStrike(strikeBtn.dataset.strikeLabel);
          return;
        }
        const optCard = e.target.closest('[data-opt-label]');
        if (optCard) {
          selectOption(optCard.dataset.optLabel);
        }
      });
  
      // Event delegation for Nav Grid
      document.getElementById('navGrid').addEventListener('click', e => {
        const btn = e.target.closest('[data-jump-idx]');
        if (btn) navigateTo(parseInt(btn.dataset.jumpIdx, 10));
      });
  
      // Sidebar controls
      document.getElementById('btnToggleStatusPanel').addEventListener('click', () => {
        showStatusPanel = !showStatusPanel;
        document.getElementById('sessionStatusContent').classList.toggle('hidden', !showStatusPanel);
        document.getElementById('btnToggleStatusPanel').textContent = showStatusPanel ? 'Sembunyikan' : 'Tampilkan';
      });
      document.getElementById('btnFinishExam').addEventListener('click', handleFinishExamClick);
      document.getElementById('btnSavePauseLobby').addEventListener('click', pauseExamToLobby);
      document.getElementById('btnAbortExam').addEventListener('click', abortExam);
  
      // Result View Controls
      document.getElementById('btnResultDrillMistakes').addEventListener('click', () => {
        const weakInSession = activeQuestions.filter(q => {
          const chosen = q.options.find(o => o.label === userAnswers[q.id]);
          return !chosen || chosen.score < 5;
        });
        if (weakInSession.length > 0) startExam('MISTAKES', weakInSession);
      });
      document.getElementById('btnResultAddBank').addEventListener('click', () => runAutoGenerate('append', true));
      document.getElementById('btnBackLobby').addEventListener('click', () => {
        switchView('lobbyView');
        updateLobbyCounts();
        renderResumeBanner();
      });
  
      document.getElementById('reviewFilters').addEventListener('click', e => {
        const btn = e.target.closest('[data-filter]');
        if (!btn) return;
        currentReviewFilter = btn.dataset.filter;
        syncReviewFilterButtons();
        renderReviewList();
      });
  
      // Mentor AI delegation (Result View & History Review Tab)
      const reviewListEl = document.getElementById('reviewList');
      const histReviewEl = document.getElementById('historyReviewTab');
      if (reviewListEl) {
        reviewListEl.addEventListener('click', handleReviewContainerClick);
        reviewListEl.addEventListener('keydown', e => {
          if (e.key === 'Enter' && e.target && e.target.id && e.target.id.startsWith('mentor-input-')) {
            e.preventDefault();
            handleMentorAsk(e.target.id.replace('mentor-input-', ''));
          }
        });
      }
      if (histReviewEl) {
        histReviewEl.addEventListener('click', handleReviewContainerClick);
        histReviewEl.addEventListener('keydown', e => {
          if (e.key === 'Enter' && e.target && e.target.id && e.target.id.startsWith('mentor-input-')) {
            e.preventDefault();
            handleMentorAsk(e.target.id.replace('mentor-input-', ''));
          }
        });
      }
  
      // Settings Modal
      document.getElementById('btnSaveApiKey').addEventListener('click', () => {
        const val = document.getElementById('geminiApiKeyInput').value;
        const saved = Data.saveApiKey(val);
        updateApiKeyStatusUI();
        showToast(saved ? 'API Key Gemini berhasil disimpan!' : 'API Key dihapus.');
      });
  
      document.getElementById('geminiModelSelect').addEventListener('change', e => {
        Data.saveModel(e.target.value);
        updateApiKeyStatusUI();
        showToast(`Model AI aktif: ${e.target.value}`);
      });
  
      document.getElementById('btnModalAddBank').addEventListener('click', () => runAutoGenerate('append', false));
      document.getElementById('btnModalAutoGen').addEventListener('click', () => runAutoGenerate('replace', false));
  
      document.getElementById('btnExportBackup').addEventListener('click', exportBackupFile);
      document.getElementById('btnImportBackupTrigger').addEventListener('click', () => {
        document.getElementById('importBackupFile').click();
      });
      document.getElementById('importBackupFile').addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (file) importBackupFile(file);
        e.target.value = '';
      });
  
      document.getElementById('btnCopyPrompt').addEventListener('click', async () => {
        const txt = AI.getManualGeneratorPrompt();
        try {
          await navigator.clipboard.writeText(txt);
        } catch (err) {
          const ta = document.createElement('textarea');
          ta.value = txt;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        showToast('Prompt Generator 15 Soal berhasil disalin!');
      });
  
      document.getElementById('btnImportJsonAdd').addEventListener('click', () => handleManualJsonImport(false));
      document.getElementById('btnImportJson').addEventListener('click', () => handleManualJsonImport(true));
  
      document.getElementById('btnResetBank').addEventListener('click', () => {
        if (!confirm('Kembalikan paket soal ke 15 soal HOTS bawaan?')) return;
        questionBank = Data.resetQuestionBank();
        Data.clearActiveSession();
        updateLobbyCounts();
        renderResumeBanner();
        showToast('Bank soal dikembalikan ke 15 soal bawaan.');
      });
  
      // History Modal
      document.querySelectorAll('[data-history-tab]').forEach(btn => {
        btn.addEventListener('click', () => switchHistoryTab(btn.dataset.historyTab));
      });
  
      document.getElementById('historySessionsTab').addEventListener('click', e => {
        const btn = e.target.closest('[data-open-session-idx]');
        if (!btn) return;
        selectedHistoryIndex = parseInt(btn.dataset.openSessionIdx, 10);
        switchHistoryTab('REVIEW');
      });
  
      document.getElementById('btnClearHistory').addEventListener('click', () => {
        if (!confirm('Hapus seluruh riwayat sesi dan statistik kumulatif TWK/TIU/TKP?')) return;
        rpgStats = Data.clearHistoryAndStats();
        examHistory = [];
        updateRpgHeader();
        renderHistorySummary();
        renderHistoryTrendChart();
        renderHistorySessionsList();
        showToast('Seluruh riwayat sesi berhasil dihapus.');
      });
  
      // Modal close buttons & backdrop click
      document.querySelectorAll('[data-close-modal]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
      });
  
      document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
        backdrop.addEventListener('click', e => {
          if (e.target === backdrop) backdrop.classList.add('hidden');
        });
      });
  
      // Keyboard Shortcuts during active exam
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          closeModal('settingsModal');
          closeModal('historyModal');
          return;
        }
  
        if (!isExamActive) return;
  
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  
        const anyModalOpen =
          !document.getElementById('settingsModal').classList.contains('hidden') ||
          !document.getElementById('historyModal').classList.contains('hidden');
        if (anyModalOpen) return;
  
        const upper = e.key.toUpperCase();
        if (['A', 'B', 'C', 'D', 'E'].includes(upper)) {
          e.preventDefault();
          selectOption(upper);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          navigateTo(currentIndex < activeQuestions.length - 1 ? currentIndex + 1 : 0);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (currentIndex > 0) navigateTo(currentIndex - 1);
        } else if (upper === 'R') {
          e.preventDefault();
          const q = activeQuestions[currentIndex];
          if (q) {
            doubtFlags[q.id] = !doubtFlags[q.id];
            renderQuestion();
            persistActiveSession();
          }
        }
      });
  
      // Touch Swipe Left/Right on Question Area (ignores Pen Canvas & Inputs)
      const scrollBody = document.getElementById('questionScrollBody');
      if (scrollBody) {
        scrollBody.addEventListener('touchstart', e => {
          if (!isExamActive || e.touches.length !== 1) return;
          if (e.target.closest('#skdPenCanvas, .helper-box, input, textarea, button')) {
            swipeStart = null;
            return;
          }
          swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }, { passive: true });
  
        scrollBody.addEventListener('touchend', e => {
          if (!swipeStart || !isExamActive || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - swipeStart.x;
          const dy = e.changedTouches[0].clientY - swipeStart.y;
          swipeStart = null;
  
          if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.8) {
            if (dx < 0 && currentIndex < activeQuestions.length - 1) {
              navigateTo(currentIndex + 1);
            } else if (dx > 0 && currentIndex > 0) {
              navigateTo(currentIndex - 1);
            }
          }
        }, { passive: true });
      }
  
      // Auto-Save saat meninggalkan halaman / ganti aplikasi di HP
      window.addEventListener('pagehide', persistActiveSession);
      window.addEventListener('beforeunload', persistActiveSession);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          persistActiveSession();
        }
      });
    }
  
    document.addEventListener('DOMContentLoaded', init);
  })();
