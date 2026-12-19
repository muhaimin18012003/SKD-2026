/* SKD Visual — deterministic table, statements, and figural SVG renderer */
(function () {
  'use strict';

  const STYLE_ID = 'skd-visual-styles';
  const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .q-table-wrap,.q-stmt-box,.fig-wrap{margin:12px 0;padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--surface-soft);overflow-x:auto}
      .q-data-table{width:100%;min-width:420px;border-collapse:collapse;color:var(--text);font-size:.84rem}
      .q-data-table th,.q-data-table td{padding:8px 10px;border:1px solid var(--border);text-align:left;vertical-align:top}
      .q-data-table th{background:var(--surface-muted);color:var(--navy);font-weight:800}
      .q-table-caption{margin-bottom:8px;font-weight:800;color:var(--text-2)}
      .q-stmt-box{overflow:visible}.q-stmt-title{margin-bottom:8px;font-weight:800;color:var(--text-2)}
      .q-stmt-list{margin:0;padding-left:2rem;color:var(--text);line-height:1.55}.q-stmt-list.paren{list-style:none;padding-left:0;counter-reset:stmt}
      .q-stmt-list.paren li{counter-increment:stmt}.q-stmt-list.paren li::before{content:'(' counter(stmt) ') ';font-weight:800;color:var(--navy)}
      .fig-wrap{overflow-x:auto}.fig-matrix-3x3{display:grid;grid-template-columns:repeat(3,minmax(72px,1fr));gap:6px;max-width:430px;margin:auto}
      .fig-row{display:contents}.fig-cell{min-height:78px;display:flex;align-items:center;justify-content:center;border:1px solid var(--border);border-radius:8px;background:var(--surface);position:relative}
      .fig-cell-target{border:2px dashed var(--amber-text);background:var(--amber-soft);font-size:1.5rem;font-weight:900;color:var(--amber-text)}
      .fig-serial,.fig-analogy{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}.fig-arrow-sep{font-size:1.35rem;color:var(--text-2);font-weight:800}
      .fig-opt-wrap{display:flex;align-items:center;justify-content:center;min-width:68px;min-height:68px}.fig-label{font-weight:800;color:var(--text-2)}
      .q-options.figural-opts-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.q-options.figural-opts-grid .opt-card{min-height:92px}
      @media (min-width:900px){.q-options.figural-opts-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
      @media (max-width:600px){.q-options.figural-opts-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.fig-matrix-3x3{min-width:270px}.fig-cell{min-height:68px}.q-table-wrap{margin-left:-2px;margin-right:-2px}}
      html[data-theme="dark"] .q-data-table th{color:var(--text)}
    `;
    document.head.appendChild(style);
  }

  function polygonPoints(sides, radius, cx = 50, cy = 50, start = -90) {
    return Array.from({ length: sides }, (_, i) => {
      const angle = (start + i * 360 / sides) * Math.PI / 180;
      return `${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`;
    }).join(' ');
  }

  function paint(fill, id) {
    if (fill === 'striped') return `url(#${id})`;
    if (fill === 'gray') return 'currentColor';
    if (fill === 'black') return 'var(--text)';
    if (fill === 'none') return 'none';
    return 'var(--surface)';
  }

  function shapeMarkup(spec, id) {
    const shape = spec.shape || 'circle';
    const fill = paint(spec.fill || 'white', id);
    const stroke = spec.fill === 'black' ? 'var(--surface)' : 'var(--text)';
    const common = `fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"`;
    if (shape === 'circle') return `<circle cx="50" cy="50" r="32" ${common}/>`;
    if (shape === 'square') return `<rect x="20" y="20" width="60" height="60" ${common}/>`;
    if (shape === 'triangle') return `<polygon points="50,16 84,78 16,78" ${common}/>`;
    if (shape === 'diamond') return `<polygon points="50,14 86,50 50,86 14,50" ${common}/>`;
    if (shape === 'pentagon') return `<polygon points="${polygonPoints(5, 36)}" ${common}/>`;
    if (shape === 'hexagon') return `<polygon points="${polygonPoints(6, 36, 50, 50, 0)}" ${common}/>`;
    if (shape === 'star') return `<polygon points="${Array.from({length:10},(_,i)=>{const r=i%2?16:36;const a=(-90+i*36)*Math.PI/180;return `${(50+r*Math.cos(a)).toFixed(2)},${(50+r*Math.sin(a)).toFixed(2)}`}).join(' ')}" ${common}/>`;
    if (shape === 'plus') return `<path d="M38 14h24v24h24v24H62v24H38V62H14V38h24z" ${common}/>`;
    return `<circle cx="50" cy="50" r="32" ${common}/>`;
  }

  function innerMarkup(inner, id) {
    const common = `fill="none" stroke="var(--text)" stroke-width="2.5"`;
    if (!inner || inner === 'dot') return inner === 'dot' ? '<circle cx="50" cy="50" r="7" fill="var(--text)"/>' : '';
    if (inner === 'circle') return `<circle cx="50" cy="50" r="13" ${common}/>`;
    if (inner === 'square') return `<rect x="39" y="39" width="22" height="22" ${common}/>`;
    if (inner === 'triangle') return `<polygon points="50,35 63,59 37,59" ${common}/>`;
    return '';
  }

  function arrowMarkup(direction, count) {
    const dirs = { up:[50,10,50,27], right:[90,50,73,50], down:[50,90,50,73], left:[10,50,27,50], ne:[84,16,70,30], nw:[16,16,30,30], se:[84,84,70,70], sw:[16,84,30,70] };
    const d = dirs[direction]; if (!d || !count) return '';
    return Array.from({length:Math.min(3, Math.max(0, Number(count)||0))}, (_, i) => {
      const shift = (i - (Math.min(3, count)-1)/2) * 7;
      const [x1,y1,x2,y2] = d;
      const dx = y2-y1, dy = -(x2-x1), len = Math.hypot(dx,dy) || 1;
      const ox = dx/len*shift, oy = dy/len*shift;
      return `<line x1="${x1+ox}" y1="${y1+oy}" x2="${x2+ox}" y2="${y2+oy}" stroke="var(--text)" stroke-width="3" marker-end="url(#arrow-${idBase(direction)}-0)"/>`;
    }).join('');
  }
  function idBase(value) { return String(value || 'x').replace(/[^a-z0-9]/gi, ''); }

  function stableId(value) {
    const text = JSON.stringify(value || {});
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return `skd-${(hash >>> 0).toString(36)}`;
  }

  function renderShapeSvg(spec, size = 64) {
    spec = spec || {};
    const id = stableId({ spec, size });
    const fill = spec.fill === 'striped' ? `<pattern id="${id}" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(35)"><rect width="8" height="8" fill="var(--surface)"/><line x1="0" y1="0" x2="0" y2="8" stroke="var(--text)" stroke-width="3"/></pattern>` : '';
    const markers = Object.keys({up:1,right:1,down:1,left:1,ne:1,nw:1,se:1,sw:1}).map(dir => `<marker id="arrow-${idBase(dir)}-0" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5z" fill="var(--text)"/></marker>`).join('');
    const layers = Array.isArray(spec.layers) && spec.layers.length ? spec.layers.map(layer => shapeMarkup(layer, id) + innerMarkup(layer.innerShape, id)).join('') : shapeMarkup(spec, id) + innerMarkup(spec.innerShape, id) + (spec.dot && spec.dot !== 'none' ? `<circle cx="${spec.dot.includes('l') ? 31 : 69}" cy="${spec.dot.includes('t') ? 31 : 69}" r="5" fill="var(--text)"/>` : '');
    const rotation = Number(spec.rotation) || 0;
    return `<svg class="fig-svg" width="${Number(size)||64}" height="${Number(size)||64}" viewBox="0 0 100 100" role="img" aria-label="Bentuk figural" style="overflow:visible"><defs>${fill}${markers}</defs><g transform="rotate(${rotation} 50 50)">${layers}${arrowMarkup(spec.arrow, spec.arrowCount)}</g></svg>`;
  }

  function renderFiguralHtml(data) {
    if (!data || typeof data !== 'object') return '';
    const cell = (spec, label) => spec && spec.target ? `<div class="fig-cell fig-cell-target" aria-label="Target">?</div>` : `<div class="fig-cell"><div class="fig-opt-wrap">${renderShapeSvg(spec, 58)}${label ? `<span class="fig-label">${esc(label)}</span>` : ''}</div></div>`;
    let body = '';
    if (data.type === 'matrix3x3' && Array.isArray(data.cells)) body = `<div class="fig-matrix-3x3">${data.cells.slice(0,9).map(spec => cell(spec)).join('')}</div>`;
    if (data.type === 'serial' && Array.isArray(data.items)) body = `<div class="fig-serial">${data.items.map(spec => cell(spec)).join('<span class="fig-arrow-sep">→</span>')}<span class="fig-arrow-sep">→</span>${cell({target:true})}</div>`;
    if (data.type === 'analogy' && data.a && data.b && data.c) body = `<div class="fig-analogy">${cell(data.a,'A')}<span class="fig-arrow-sep">→</span>${cell(data.b,'B')}<span class="fig-arrow-sep">::</span>${cell(data.c,'C')}<span class="fig-arrow-sep">→</span>${cell({target:true})}</div>`;
    return body ? `<div class="fig-wrap">${body}</div>` : '';
  }

  function renderTableHtml(data) {
    if (!data || !Array.isArray(data.headers)) return '';
    let rows = data.rows;
    if (typeof rows === 'string') { try { rows = JSON.parse(rows); } catch (_) { rows = []; } }
    if (!Array.isArray(rows)) return '';
    return `<div class="q-table-wrap">${data.caption ? `<div class="q-table-caption">${esc(data.caption)}</div>` : ''}<table class="q-data-table"><thead><tr>${data.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${(Array.isArray(row) ? row : []).map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function renderStatementsHtml(data) {
    if (!data || !Array.isArray(data.items)) return '';
    const style = data.style === 'paren' ? 'paren' : '';
    return `<div class="q-stmt-box">${data.title ? `<div class="q-stmt-title">${esc(data.title)}</div>` : ''}<ol class="q-stmt-list ${style}">${data.items.map(item => `<li>${esc(item)}</li>`).join('')}</ol></div>`;
  }

  function renderQuestionVisuals(q) {
    if (!q) return '';
    let html = renderTableHtml(q.tableData) + renderStatementsHtml(q.statements) + renderFiguralHtml(q.figuralData);
    if (!html && Array.isArray(q.matrixData)) html = `<div class="fig-wrap"><div class="fig-matrix-3x3">${q.matrixData.flat().map(cell => `<div class="fig-cell ${String(cell).includes('?') ? 'fig-cell-target' : ''}">${esc(cell)}</div>`).join('')}</div></div>`;
    return html;
  }

  function renderOptionContent(opt, includeText = false) {
    if (opt && opt.figuralSpec) return `${renderShapeSvg(opt.figuralSpec, 56)}${includeText ? `<span>${esc(opt.text)}</span>` : ''}`;
    return esc(opt && opt.text);
  }

  injectStyles();
  window.SKDVisual = { renderShapeSvg, renderFiguralHtml, renderTableHtml, renderStatementsHtml, renderQuestionVisuals, renderOptionContent };
})();
