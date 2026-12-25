  let logFilter = 'all';
  let logQuery = '';
  const expandedLogKeys = new Set();
  function formatLogTime(at) {
    const d = new Date(at);
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function exportLogsFile() {
    const s = read();
    const mem = readMemoryInfo();
    let storageBytes = 0;
    try { storageBytes = new Blob([JSON.stringify(s)]).size; } catch {}
    const env = {
      userAgent: navigator.userAgent,
      language: currentLang,
      browserLanguage: navigator.language,
      urlPath: location.pathname,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      online: navigator.onLine,
      loggedIn: !!session().token,
      runner,
      storageBytes,
      jsHeap: mem
    };
    const data = buildLogExportData(s, env);
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `autodl-helper-logs-${stamp}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice(tr('noticeLogsExported', { count: data.logs.length }), 'ok');
  }
  let logShellReady = false;
  let logStatsEl, logSearchInput, logSearchClear, logFiltersEl, logExportBtn, logClearBtn, logListWrap;
  function ensureLogShell() {
    if (logShellReady) return;
    logShellReady = true;
    logStatsEl = el('div', { class: 'log-stats-grid' });
    logSearchInput = el('input', { type: 'search', oninput: () => {
      logQuery = logSearchInput.value.trim().toLowerCase();
      logSearchClear.hidden = !logQuery;
      renderLogs();
    } });
    logSearchClear = el('button', { type: 'button', class: 'log-search-clear', hidden: true, onclick: () => {
      logSearchInput.value = '';
      logQuery = '';
      logSearchClear.hidden = true;
      logSearchInput.focus();
      renderLogs();
    } }, svgNode(ICON_CLOSE_SM));
    const searchWrap = el('div', { class: 'log-search' }, biIcon('search', 12), logSearchInput, logSearchClear);
    logExportBtn = iconButton('btnExportLogs', 'download', safeAction(async () => {
      await flushTraces();
      exportLogsFile();
    }), '', true, 12);
    logClearBtn = iconButton('btnClearLogs', 'trash3', safeAction(async () => {
      expandedLogKeys.clear();
      await update(st => { st.logs = []; });
    }), 'danger', true, 12);
    const logActions = el('div', { class: 'log-actions' }, logExportBtn, logClearBtn);
    logFiltersEl = el('div', { class: 'log-filters', role: 'group' });
    logListWrap = el('div', { class: 'log-list' });
    bindLang(() => {
      logSearchInput.placeholder = tr('logSearchPh');
      logSearchInput.setAttribute('aria-label', tr('logSearchPh'));
      logSearchClear.setAttribute('aria-label', tr('logSearchClear'));
    });
    views.logs.replaceChildren(el('div', { class: 'log-shell' },
      logStatsEl,
      el('div', { class: 'log-bar' }, searchWrap, logActions),
      logFiltersEl,
      logListWrap));
  }
  function formatLogDateGroup(at) {
    const d = new Date(at);
    const now = new Date();
    const p = n => String(n).padStart(2, '0');
    const md = `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const isToday = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    return isToday ? `${tr('logToday')} · ${md}` : `${d.getFullYear()}-${md}`;
  }
  function formatLogShortTime(at) {
    const d = new Date(at);
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function renderLogs() {
    ensureLogShell();
    const s = read();
    const logs = Array.isArray(s.logs) ? s.logs : [];
    const errCount = logs.filter(l => l.kind === 'error').length;
    const warnCount = logs.filter(l => l.kind === 'warn').length;
    const scopeCounts = { engine: 0, api: 0, task: 0, notify: 0, sys: 0 };
    for (const l of logs) {
      const sc = l.scope && scopeCounts[l.scope] !== undefined ? l.scope : 'sys';
      scopeCounts[sc]++;
    }
    const capPct = Math.min(100, Math.round((logs.length / LOG_MAX_ENTRIES) * 100));
    const mem = readMemoryInfo();
    const heapPct = mem && mem.limitMB > 0 ? Math.min(100, Math.round((mem.usedMB / mem.limitMB) * 100)) : 0;
    const mkStat = (labelKey, val, tone, pct = null, onClick = null) => {
      const tag = onClick ? 'button' : 'div';
      const card = el(tag, { class: `log-stat-card${tone ? ` tone-${tone}` : ''}`, ...(onClick ? { type: 'button', onclick: onClick } : {}) },
        el('div', { class: 'log-stat-val' }, val),
        el('div', { class: 'log-stat-lbl' }, tr(labelKey)),
        ...(pct !== null ? [el('div', { class: 'log-meter' }, el('span', { style: `width:${pct}%` }))] : []));
      return card;
    };
    logStatsEl.replaceChildren(
      mkStat('logStatTotal', `${logs.length} / ${LOG_MAX_ENTRIES}`, '', capPct, () => { logFilter = 'all'; renderLogs(); }),
      mkStat('logStatErrors', String(errCount), errCount ? 'red' : '', null, () => { logFilter = 'issues'; renderLogs(); }),
      mkStat('logStatWarns', String(warnCount), warnCount ? 'amber' : '', null, () => { logFilter = 'issues'; renderLogs(); }),
      mkStat('logStatHeap', mem ? `${mem.usedMB} / ${mem.totalMB} MB` : tr('logStatHeapNA'), mem ? 'blue' : '', mem ? heapPct : null));
    const filters = [
      ['all', 'logFilterAll', logs.length],
      ['issues', 'logFilterIssues', errCount + warnCount],
      ['engine', 'logFilterEngine', scopeCounts.engine],
      ['api', 'logFilterApi', scopeCounts.api],
      ['task', 'logFilterTask', scopeCounts.task],
      ['notify', 'logFilterNotify', scopeCounts.notify],
      ['sys', 'logFilterSys', scopeCounts.sys]
    ];
    logFiltersEl.replaceChildren(...filters.map(([id, key, cnt]) =>
      el('button', {
        type: 'button',
        class: `log-filter-btn${logFilter === id ? ' selected' : ''}`,
        onclick: () => { logFilter = id; renderLogs(); }
      }, el('span', {}, tr(key)), el('span', { class: 'log-filter-cnt' }, String(cnt)))));
    const filtered = logs.filter(l => {
      const sc = l.scope || 'sys';
      if (logFilter === 'issues' && l.kind !== 'error' && l.kind !== 'warn') return false;
      if (!['all', 'issues'].includes(logFilter) && sc !== logFilter) return false;
      if (logQuery) {
        const hay = `${l.text || ''} ${l.scope || ''} ${l.meta ? JSON.stringify(l.meta) : ''}`.toLowerCase();
        if (!hay.includes(logQuery)) return false;
      }
      return true;
    });
    const scopeKeyMap = { sys: 'logScopeSys', api: 'logScopeApi', engine: 'logScopeEngine', task: 'logScopeTask', notify: 'logScopeNotify' };
    if (!logs.length) {
      logListWrap.replaceChildren(el('div', { class: 'empty-state' }, tr('logsEmpty')));
      return;
    }
    if (!filtered.length) {
      logListWrap.replaceChildren(el('div', { class: 'empty-state' }, tr('logLogsEmptyFiltered')));
      return;
    }
    const nodes = [];
    let lastDate = '';
    for (const l of filtered) {
      const dateLbl = formatLogDateGroup(l.at);
      if (dateLbl !== lastDate) {
        lastDate = dateLbl;
        nodes.push(el('div', { class: 'log-date-sep' }, dateLbl));
      }
      const k = ['ok', 'warn', 'error'].includes(l.kind) ? l.kind : 'neutral';
      const sc = scopeKeyMap[l.scope] ? l.scope : 'sys';
      const entryKey = `${l.at}|${sc}|${l.text}`;
      let detailBtn = null, detailPre = null;
      if (l.meta && typeof l.meta === 'object') {
        const isOpen = expandedLogKeys.has(entryKey);
        const btnText = el('span', {}, tr(isOpen ? 'logDetailHide' : 'logDetailToggle'));
        detailPre = el('pre', { class: 'log-detail-pre', hidden: !isOpen }, JSON.stringify(l.meta, null, 2));
        detailBtn = el('button', {
          type: 'button',
          class: 'log-detail-btn',
          'aria-expanded': String(isOpen),
          onclick: () => {
            const nextOpen = !expandedLogKeys.has(entryKey);
            if (nextOpen) expandedLogKeys.add(entryKey);
            else expandedLogKeys.delete(entryKey);
            detailPre.hidden = !nextOpen;
            detailBtn.setAttribute('aria-expanded', String(nextOpen));
            btnText.textContent = tr(nextOpen ? 'logDetailHide' : 'logDetailToggle');
          }
        }, btnText, biIcon('chevronDown', 10));
      }
      nodes.push(el('div', { class: `log kind-${k} scope-${sc}` },
        el('div', { class: 'log-head-line' },
          el('span', { class: 'log-time', title: formatDateTime(l.at) }, formatLogShortTime(l.at)),
          el('span', { class: `log-scope scope-${sc}` }, tr(scopeKeyMap[sc])),
          el('span', { class: 'log-text' }, l.text),
          detailBtn),
        detailPre));
    }
    logListWrap.replaceChildren(...nodes);
  }
