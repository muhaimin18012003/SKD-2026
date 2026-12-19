(() => {
  'use strict';

  const STYLE_ID = 'skd-phase3-styles';
  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .rev-to-grid { display:grid; grid-template-columns:minmax(0,1fr) 280px; gap:16px; align-items:start; }
      .rev-to-main, .rev-to-sidebar { min-width:0; }
      .rev-to-sidebar { position:sticky; top:16px; }
      .rev-to-toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:12px; }
      .rev-to-toolbar button, .rev-filter-btn, .drill-filter-btn { cursor:pointer; }
      .rev-to-card-host { min-width:0; }
      .rev-to-card-host .review-opt.best { background:#059669 !important; color:#fff !important; border-color:#047857 !important; }
      .rev-to-card-host .review-opt.wrong { background:#991b1b !important; color:#fff !important; border-color:#7f1d1d !important; }
      .rev-to-card-host .review-opt.best .tag, .rev-to-card-host .review-opt.wrong .tag { color:#172033; background:#fff; border-color:#fff; }
      .rev-to-sidebar { padding:14px; border:1px solid var(--border); border-radius:14px; background:var(--surface-soft); }
      .rev-to-sidebar h3 { margin:0 0 10px; }
      .rev-filter-row, .drill-filter-row { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
      .rev-filter-btn, .drill-filter-btn { border:1px solid var(--border-strong); border-radius:999px; padding:5px 9px; background:var(--surface); color:var(--text-2); font-size:.78rem; }
      .rev-filter-btn.active, .drill-filter-btn.active { background:var(--navy); color:#fff; border-color:var(--navy); }
      .rev-num-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:7px; }
      .rev-num { position:relative; min-height:42px; border:0; border-radius:9px; padding:8px 5px; color:#fff; background:#e11d48; cursor:pointer; font-weight:800; }
      .rev-num small { position:absolute; top:3px; right:5px; font-size:.67rem; font-weight:900; }
      .rev-num.is-max { background:#059669; }
      .rev-num.is-active { background:#f59e0b; color:#172033; outline:3px solid #b45309; outline-offset:1px; }
      .rev-legend { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; color:var(--text-muted); font-size:.72rem; }
      .rev-legend span::before { content:''; display:inline-block; width:9px; height:9px; margin-right:4px; border-radius:3px; background:#e11d48; }
      .rev-legend .lg-max::before { background:#059669; }
      .rev-legend .lg-active::before { background:#f59e0b; }
      .drill-card { margin-top:14px; padding:16px; border:1px solid var(--border); border-radius:14px; background:var(--surface-soft); }
      .drill-card h3 { margin:0 0 4px; }
      .drill-subtitle { margin:0 0 12px; color:var(--text-muted); font-size:.82rem; }
      .drill-weak { margin-bottom:12px; }
      .drill-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:9px; }
      .drill-topic { display:flex; flex-direction:column; gap:6px; text-align:left; padding:12px; border:1px solid var(--border); border-radius:11px; background:var(--surface); color:var(--text); cursor:pointer; }
      .drill-topic:hover { border-color:var(--border-strong); transform:translateY(-1px); }
      .drill-topic strong { font-size:.92rem; }
      .drill-topic-meta { display:flex; justify-content:space-between; gap:8px; color:var(--text-muted); font-size:.76rem; }
      .drill-topic .tag { align-self:flex-start; }
      .drill-accuracy { font-weight:800; color:var(--ok); }
      .drill-accuracy.new { color:var(--text-muted); }
      @media (max-width: 760px) { .rev-to-grid { grid-template-columns:1fr; } .rev-to-sidebar { position:static; } }
      html[data-theme="dark"] .rev-num.is-active { color:#172033; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  const state = { viewMode: 'SINGLE', subtestFilter: 'ALL', activePos: 0, items: [] };
  const categories = ['TWK', 'TIU', 'TKP'];
  const categoryOf = item => String(typeof item === 'string' ? item : (item && item.q && item.q.category) || '').toUpperCase();
  const filteredItems = () => state.items.filter(item => state.subtestFilter === 'ALL' || categoryOf(item) === state.subtestFilter);

  function renderReviewLayout({ container, items, buildCardHtml, resetIndex = false }) {
    injectStyles();
    state.items = Array.isArray(items) ? items : [];
    if (resetIndex || state.activePos < 0 || state.activePos >= filteredItems().length) state.activePos = 0;
    if (!state.items.length) { container.innerHTML = '<div class="empty-state">Tidak ada soal pada filter kategori ini.</div>'; return; }

    const visible = filteredItems();
    if (!visible.length) { container.innerHTML = '<div class="empty-state">Tidak ada soal pada filter subtes ini.</div>'; return; }
    const current = visible[state.activePos];
    const presentCats = categories.filter(cat => state.items.some(category => categoryOf(category) === cat));
    const cardHtml = state.viewMode === 'SINGLE'
      ? `<div class="rev-to-card-host">${buildCardHtml(current)}</div>`
      : `<div class="rev-to-card-host">${visible.map(buildCardHtml).join('')}</div>`;
    const filterHtml = ['ALL', ...presentCats].map(filter => `<button type="button" class="rev-filter-btn ${state.subtestFilter === filter ? 'active' : ''}" data-rev-filter="${filter}">${filter === 'ALL' ? 'Semua' : filter}</button>`).join('');
    const numbers = state.items.map(item => {
      const pos = visible.indexOf(item);
      const active = state.viewMode === 'SINGLE' && pos === state.activePos && pos >= 0;
      return `<button type="button" class="rev-num ${item.isMax ? 'is-max' : ''} ${active ? 'is-active' : ''}" data-rev-pos="${pos}" ${pos < 0 ? 'disabled' : ''}><small>${esc(item.ans || '-')}</small>${item.idx + 1}</button>`;
    }).join('');
    container.innerHTML = `<div class="rev-to-grid"><main class="rev-to-main"><div class="rev-to-toolbar">
      <button type="button" data-rev-action="prev">← Sebelumnya</button><button type="button" data-rev-action="next">Berikutnya →</button><button type="button" data-rev-action="wrong">🎯 Loncat ke Salah</button>
      <button type="button" data-rev-action="mode">${state.viewMode === 'SINGLE' ? 'Lihat Semua' : 'Mode Try Out'}</button></div>${cardHtml}</main>
      <aside class="rev-to-sidebar"><h3>Daftar Soal</h3><div class="rev-filter-row">${filterHtml}</div><div class="rev-num-grid">${numbers}</div><div class="rev-legend"><span class="lg-max">Hijau (Maks)</span><span>Merah (Salah/&lt;5)</span><span class="lg-active">Oranye (Aktif)</span></div></aside></div>`;

    container.onclick = event => {
      const filter = event.target.closest('[data-rev-filter]');
      const num = event.target.closest('[data-rev-pos]');
      const action = event.target.closest('[data-rev-action]');
      if (filter) { state.subtestFilter = filter.dataset.revFilter; state.activePos = 0; renderReviewLayout({ container, items: state.items, buildCardHtml, resetIndex: true }); return; }
      if (num && !num.disabled) { state.activePos = Number(num.dataset.revPos); state.viewMode = 'SINGLE'; renderReviewLayout({ container, items: state.items, buildCardHtml }); return; }
      if (!action) return;
      const list = filteredItems();
      if (action.dataset.revAction === 'mode') state.viewMode = state.viewMode === 'SINGLE' ? 'LIST' : 'SINGLE';
      if (action.dataset.revAction === 'prev') state.activePos = (state.activePos - 1 + list.length) % list.length;
      if (action.dataset.revAction === 'next') state.activePos = (state.activePos + 1) % list.length;
      if (action.dataset.revAction === 'wrong') { const next = list.findIndex((item, pos) => pos > state.activePos && !item.isMax); state.activePos = next >= 0 ? next : list.findIndex(item => !item.isMax); }
      if (action.dataset.revAction !== 'mode') state.viewMode = 'SINGLE';
      renderReviewLayout({ container, items: state.items, buildCardHtml });
    };
  }

  function topicName(question) { return question.subtopic || question.subTopic || question.topic || 'Umum'; }
  function buildDrillStats(history) {
    const stats = {};
    const add = (category, subtopic, score, max) => {
      if (!subtopic || !Number.isFinite(Number(max)) || Number(max) <= 0) return;
      const key = `${category}|${subtopic}`;
      stats[key] = stats[key] || { category, subtopic, score: 0, max: 0 };
      stats[key].score += Number(score) || 0; stats[key].max += Number(max);
    };
    (Array.isArray(history) ? history : []).forEach(session => {
      const source = session && (session.subtopicStats || session.subtopics);
      if (source && typeof source === 'object' && !Array.isArray(source)) Object.entries(source).forEach(([name, info]) => add(info.category || 'ALL', name, info.score, info.max));
      const results = session && (session.questionResults || session.results);
      if (Array.isArray(results)) results.forEach(result => add(result.category, result.subtopic || result.topic, result.score != null ? result.score : result.pts, result.max != null ? result.max : 5));
    });
    return stats;
  }

  function renderDrillingPanel({ questionBank, examHistory, onStartDrill }) {
    injectStyles();
    const anchor = document.getElementById('btnStartMistakes');
    if (!anchor || !anchor.parentNode) return;
    let panel = document.getElementById('drillingPanelCard');
    if (!panel) { panel = document.createElement('div'); panel.id = 'drillingPanelCard'; panel.className = 'drill-card'; anchor.parentNode.insertBefore(panel, anchor.nextSibling); }
    const bank = Array.isArray(questionBank) ? questionBank : [];
    const groups = {};
    bank.forEach(question => { const category = String(question.category || 'TWK').toUpperCase(); const subtopic = topicName(question); const key = `${category}|${subtopic}`; (groups[key] ||= { category, subtopic, questions: [] }).questions.push(question); });
    const stats = buildDrillStats(examHistory);
    const entries = Object.values(groups);
    let filter = panel.dataset.drillFilter || 'ALL';
    const shown = entries.filter(entry => filter === 'ALL' || entry.category === filter);
    const weak = entries.map(entry => { const stat = stats[`${entry.category}|${entry.subtopic}`]; return { entry, pct: stat ? Math.round((stat.score / stat.max) * 100) : null }; }).filter(item => item.pct != null && item.pct < 80).sort((a, b) => a.pct - b.pct)[0];
    panel.innerHTML = `<h3>⚡ Drilling per Sub-Materi</h3><p class="drill-subtitle">Pilih sub-materi untuk latihan terarah.</p><div class="drill-filter-row">${['ALL', ...categories].map(cat => `<button type="button" class="drill-filter-btn ${filter === cat ? 'active' : ''}" data-drill-filter="${cat}">${cat === 'ALL' ? 'Semua' : cat}</button>`).join('')}</div>${weak ? `<div class="drill-weak"><button type="button" data-drill-weak="${esc(weak.entry.category)}|${esc(weak.entry.subtopic)}">🔥 Latih Sub-Materi Terlemah</button></div>` : ''}<div class="drill-grid">${shown.map(entry => { const stat = stats[`${entry.category}|${entry.subtopic}`]; const pct = stat ? Math.round((stat.score / stat.max) * 100) : null; return `<button type="button" class="drill-topic" data-drill-topic="${esc(entry.category)}|${esc(entry.subtopic)}"><span class="tag tag-navy">${esc(entry.category)}</span><strong>${esc(entry.subtopic)}</strong><span class="drill-topic-meta"><span>${entry.questions.length} Soal</span><span class="drill-accuracy ${pct == null ? 'new' : ''}">${pct == null ? 'Baru' : `${pct}%`}</span></span></button>`; }).join('')}</div>`;
    panel.onclick = event => { const filterButton = event.target.closest('[data-drill-filter]'); if (filterButton) { panel.dataset.drillFilter = filterButton.dataset.drillFilter; renderDrillingPanel({ questionBank: bank, examHistory, onStartDrill }); return; } const button = event.target.closest('[data-drill-topic], [data-drill-weak]'); if (!button) return; const key = button.dataset.drillTopic || button.dataset.drillWeak; const entry = groups[key]; if (entry && typeof onStartDrill === 'function') onStartDrill(entry.subtopic, entry.questions); };
  }

  window.SKDReviewUI = { renderReviewLayout, renderDrillingPanel };
})();
