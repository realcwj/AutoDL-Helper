  // GPU 性能排行视图：每次进入从 GitHub 拉取天梯 JSON，市场库存与按量小时价默认进入拉取一次，可开启“实时库存”定时轮询。
  const rankState = {
    manifest: null,
    manifestError: '',
    manifestLoading: false,
    manifestLoadedOnce: false,
    marketLoaded: false,
    marketLoading: false,
    marketError: '',
    marketFetchedAt: 0,
    marketAccount: '',
    regions: [],
    gpuSummaries: [],
    machines: [],
    machineTags: [],
    aggregated: { maxFp16: 756, maxFp32: 126, items: [], stats: { totalModels: 0, listedModels: 0, totalIdleGpus: 0, totalGpus: 0, minHourlyModel: null, bestVramModel: null }, availableRegions: [], availableTags: [] },
    search: '',
    category: 'all',
    onlyInStock: false,
    region: 'all',
    tag: 'all',
    priceMode: 'normal',
    priceModeManual: false,
    priceModeAccount: '',
    liveStock: false,
    expanded: new Set(),
    pollTimer: null
  };
  let rankMarketGen = 0;
  let rankManifestGen = 0;
  let rankShellReady = false;
  const rankFmtYuan = (v, digits = 2) => {
    if (v == null || !Number.isFinite(v)) return '—';
    const fixed = Number(v).toFixed(digits);
    return `¥${fixed}`;
  };
  const rankFmtPriceRange = (lo, hi) => {
    if (lo == null && hi == null) return '—';
    const a = lo ?? hi;
    const b = hi ?? lo;
    if (Math.abs(a - b) < 0.001) return rankFmtYuan(a);
    return `${rankFmtYuan(a)}–${rankFmtYuan(b)}`;
  };
  const RANK_TIER_PALETTE = ['tier-c0', 'tier-c1', 'tier-c2', 'tier-c3', 'tier-c4', 'tier-c5', 'tier-c6'];
  let rankTierColorMap = new Map();
  function buildTierColorMap(items) {
    const map = new Map();
    let idx = 0;
    for (const it of Array.isArray(items) ? items : []) {
      if (!it || it.unranked) continue;
      const tier = String(it.tier || '').trim();
      if (!tier || map.has(tier)) continue;
      map.set(tier, RANK_TIER_PALETTE[Math.min(idx, RANK_TIER_PALETTE.length - 1)]);
      idx += 1;
    }
    return map;
  }
  const rankTierClass = (tier, unranked = false) => {
    if (unranked) return 'tier-u';
    const key = String(tier || '').trim();
    return rankTierColorMap.get(key) || 'tier-u';
  };
  function rebuildRankingAggregate() {
    rankState.aggregated = aggregateMarketRanking({
      manifest: rankState.manifest,
      regions: rankState.regions,
      gpuSummaries: rankState.gpuSummaries,
      machines: rankState.machines,
      machineTags: rankState.machineTags,
      hasMarket: rankState.marketLoaded
    });
    rankTierColorMap = buildTierColorMap(rankState.aggregated.items);
  }
  async function loadRankingManifest() {
    const gen = ++rankManifestGen;
    rankState.manifestLoading = true;
    rankState.manifestError = '';
    renderRanking();
    try {
      const raw = await fetchRemoteJsonWithFallback([RANKING_JSON_URL, RANKING_JSON_FALLBACK_URL], 12000);
      if (gen !== rankManifestGen) return;
      const parsed = normalizeRankingManifest(raw);
      if (!parsed || !parsed.items.length) throw new Error('Invalid ranking JSON');
      rankState.manifest = parsed;
      rankState.manifestLoadedOnce = true;
      rankState.manifestError = '';
    } catch (err) {
      if (gen !== rankManifestGen) return;
      rankState.manifestError = err?.message || String(err);
    } finally {
      if (gen === rankManifestGen) {
        rankState.manifestLoading = false;
        rebuildRankingAggregate();
        renderRanking();
      }
    }
  }
  async function loadRankingMarket({ force = false } = {}) {
    const s = session();
    if (!s.token || !s.account) {
      rankMarketGen++;
      rankState.marketLoading = false;
      rankState.marketError = '';
      rankState.marketAccount = '';
      if (rankState.machines.length || rankState.marketLoaded) {
        rankState.regions = [];
        rankState.gpuSummaries = [];
        rankState.machines = [];
        rankState.machineTags = [];
        rankState.marketLoaded = false;
        rankState.marketFetchedAt = 0;
        rebuildRankingAggregate();
      }
      renderRanking();
      return;
    }
    if (!force && rankState.marketLoading && rankState.marketAccount === s.account) return;
    const gen = ++rankMarketGen;
    rankState.marketAccount = s.account;
    rankState.marketLoading = true;
    rankState.marketError = '';
    renderRanking();
    try {
      const regionRows = await api.regions(s.account);
      if (gen !== rankMarketGen || session().account !== s.account) return;
      const pubRegions = (Array.isArray(regionRows) ? regionRows : []).filter(r => r && r.visible === 'all' && r.used_for === 'all');
      const signs = [...new Set(pubRegions.map(r => r.region_sign).filter(Boolean))];
      const [tagsRes, summaryRes, machinesRes] = await Promise.allSettled([
        api.machineTags(s.account),
        api.regionGpuTypes(signs, s.account),
        api.marketMachines(signs, s.account, 500, 4)
      ]);
      if (gen !== rankMarketGen || session().account !== s.account) return;
      if (machinesRes.status === 'rejected') throw machinesRes.reason;
      rankState.regions = Array.isArray(regionRows) ? regionRows : [];
      rankState.machineTags = tagsRes.status === 'fulfilled' && Array.isArray(tagsRes.value) ? tagsRes.value : [];
      rankState.gpuSummaries = summaryRes.status === 'fulfilled' && Array.isArray(summaryRes.value) ? summaryRes.value : [];
      rankState.machines = Array.isArray(machinesRes.value) ? machinesRes.value : [];
      rankState.marketLoaded = true;
      rankState.marketFetchedAt = Date.now();
      rankState.marketError = '';
    } catch (err) {
      if (gen !== rankMarketGen || session().account !== s.account) return;
      rankState.marketError = err?.message || String(err);
    } finally {
      if (gen === rankMarketGen) {
        rankState.marketLoading = false;
        rebuildRankingAggregate();
        renderRanking();
      }
    }
  }
  function scheduleRankingPoll() {
    clearTimeout(rankState.pollTimer);
    rankState.pollTimer = null;
    if (!rankState.liveStock || !panelOpen || activeTab !== 'ranking') return;
    const intervalSec = Math.max(MIN_INTERVAL_SECONDS, normalizeSettings(read().settings).intervalSeconds);
    rankState.pollTimer = setTimeout(async () => {
      rankState.pollTimer = null;
      if (!rankState.liveStock || !panelOpen || activeTab !== 'ranking') return;
      await loadRankingMarket({ force: true });
      scheduleRankingPoll();
    }, intervalSec * 1000);
  }
  stopRankingPolling = () => {
    clearTimeout(rankState.pollTimer);
    rankState.pollTimer = null;
  };
  syncRankingPolling = () => {
    if (rankState.liveStock && panelOpen && activeTab === 'ranking') scheduleRankingPoll();
    else stopRankingPolling();
    if (rankShellReady) renderRankingMeta();
  };
  syncRankingPriceDefault = () => {
    const s = session();
    const account = s.token && s.account ? s.account : '';
    if (account !== rankState.priceModeAccount) {
      rankState.priceModeAccount = account;
      rankState.priceModeManual = false;
    }
    if (rankState.priceModeManual) return;
    const isLoggedIn = Boolean(account && profileState.loggedIn && profileState.account === account);
    const nextMode = defaultPriceModeFromProfile(isLoggedIn, profileState.member);
    if (rankState.priceMode !== nextMode) {
      rankState.priceMode = nextMode;
      if (rankShellReady) {
        syncRankPriceSeg();
        renderRankingKpis();
        renderRankingList();
      }
    }
  };
  onRankingTabEnter = () => {
    syncRankingPriceDefault();
    renderRanking();
    void loadRankingManifest();
    const s = session();
    if (s.token && s.account && (profileState.account !== s.account || (!profileState.fetchedAt && !profileState.loading))) {
      void loadProfile(false);
    }
    const accountChanged = s.account !== rankState.marketAccount;
    if (!rankState.marketLoaded || accountChanged || (rankState.liveStock && !rankState.marketLoading)) {
      void loadRankingMarket({ force: accountChanged });
    }
    scheduleRankingPoll();
  };
  const rankKpiEl = el('div', { class: 'rank-kpi-grid' });
  const rankSearchInput = el('input', { type: 'text', 'aria-label': 'search' });
  const rankSearchClear = el('button', {
    type: 'button',
    class: 'rank-search-clear',
    hidden: true,
    onclick: () => {
      rankState.search = '';
      rankSearchInput.value = '';
      rankSearchClear.hidden = true;
      renderRankingList();
    }
  }, svgNode(ICON_CLOSE_SM));
  rankSearchInput.addEventListener('input', () => {
    rankState.search = rankSearchInput.value;
    rankSearchClear.hidden = !rankState.search;
    renderRankingList();
  });
  const rankSearchWrap = el('div', { class: 'rank-search' }, biIcon('search', 13), rankSearchInput, rankSearchClear);
  const rankPriceThumb = el('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  const rankPriceButtons = [['normal', 'rankPriceNormal'], ['member', 'rankPriceMember']].map(([mode, key]) => {
    const b = el('button', { type: 'button', role: 'radio', onclick: () => {
      rankState.priceModeManual = true;
      if (rankState.priceMode === mode) return;
      rankState.priceMode = mode;
      syncRankPriceSeg();
      renderRankingKpis();
      renderRankingList();
    } });
    bindText(b, key);
    return [mode, b];
  });
  const rankPriceSeg = el('div', { class: 'seg-control seg-2 rank-price-seg', role: 'radiogroup' }, rankPriceThumb, ...rankPriceButtons.map(([, b]) => b));
  function syncRankPriceSeg() {
    const idx = rankState.priceMode === 'member' ? 1 : 0;
    rankPriceThumb.style.transform = `translateX(${idx * 100}%)`;
    for (const [m, b] of rankPriceButtons) {
      const sel = m === rankState.priceMode;
      b.classList.toggle('selected', sel);
      b.setAttribute('aria-checked', String(sel));
    }
  }
  syncRankPriceSeg();
  const rankLiveCheckbox = input('checkbox', '', { checked: false });
  const rankLiveRow = switchRow('rankLiveStock', rankLiveCheckbox);
  rankLiveRow.classList.add('rank-live-switch');
  rankLiveCheckbox.addEventListener('change', () => {
    rankState.liveStock = rankLiveCheckbox.checked;
    renderRankingMeta();
    if (rankState.liveStock) {
      void loadRankingMarket({ force: true }).then(() => scheduleRankingPoll());
    } else {
      stopRankingPolling();
    }
  });
  const rankRefreshLabel = el('span');
  const rankRefreshBtn = el('button', { type: 'button', class: 'btn-with-icon rank-refresh-btn', onclick: () => {
    void loadRankingManifest();
    void loadRankingMarket({ force: true });
  } }, biIcon('reset', 12), rankRefreshLabel);
  const rankFiltersEl = el('div', { class: 'rank-filters' });
  const rankRegionSelect = el('select', { onchange: e => {
    rankState.region = e.target.value;
    renderRankingList();
  } });
  const rankTagSelect = el('select', { onchange: e => {
    rankState.tag = e.target.value;
    renderRankingList();
  } });
  const rankSelectsEl = el('div', { class: 'rank-selects' }, rankRegionSelect, rankTagSelect);
  const rankControlsEl = el('div', { class: 'rank-controls' },
    el('div', { class: 'rank-bar-top' }, rankSearchWrap, rankPriceSeg, rankLiveRow, rankRefreshBtn),
    el('div', { class: 'rank-bar-sub' }, rankFiltersEl, rankSelectsEl));
  const rankMetaEl = el('div', { class: 'rank-meta-line' });
  const rankBannersEl = el('div', { style: 'display:flex;flex-direction:column;gap:6px' });
  const rankListEl = el('div', { class: 'rank-list' });
  views.ranking.append(el('div', { class: 'rank-shell' }, rankKpiEl, rankControlsEl, rankMetaEl, rankBannersEl, rankListEl));
  rankShellReady = true;

  function renderRankingKpis() {
    const { items, stats } = rankState.aggregated;
    const isMember = rankState.priceMode === 'member';
    let minItem = null, bestVram = null;
    for (const it of items) {
      if (!it.listed) continue;
      const p = isMember ? it.minMemberHourlyYuan : it.minHourlyYuan;
      if (p != null && (!minItem || p < minItem.price)) {
        let bestRegion = it.regions[0]?.regionName || '';
        let bestRegPrice = Infinity;
        for (const r of it.regions || []) {
          const rp = isMember ? r.minMemberHourlyYuan : r.minHourlyYuan;
          if (rp != null && rp < bestRegPrice) {
            bestRegPrice = rp;
            bestRegion = r.regionName;
          }
        }
        minItem = { name: it.name, price: p, region: bestRegion };
      }
      if (it.vramGb > 0 && p > 0) {
        const ratio = it.vramGb / p;
        if (!bestVram || ratio > bestVram.ratio) {
          bestVram = { name: it.name, ratio, vramGb: it.vramGb };
        }
      }
    }
    const card = (lbl, val, sub, tone = '') => el('div', { class: `rank-kpi-card${tone ? ` tone-${tone}` : ''}` },
      el('div', { class: 'rank-kpi-val' }, val),
      el('div', { class: 'rank-kpi-lbl' }, lbl),
      el('div', { class: 'rank-kpi-sub' }, sub));
    const hasMarket = rankState.marketLoaded;
    rankKpiEl.replaceChildren(
      card(tr('rankKpiModels'), hasMarket ? String(stats.listedModels) : '—', tr('rankKpiTotalSub', { total: stats.totalModels })),
      card(tr('rankKpiIdle'), hasMarket ? String(stats.totalIdleGpus) : '—', hasMarket ? tr('rankKpiCapSub', { total: stats.totalGpus }) : '', hasMarket && stats.totalIdleGpus > 0 ? 'green' : ''),
      card(tr('rankKpiMinHour'), minItem ? rankFmtYuan(minItem.price) : '—', minItem ? `${minItem.name} · ${minItem.region}` : '', minItem ? 'blue' : ''),
      card(tr('rankKpiBestVram'), bestVram ? bestVram.ratio.toFixed(1) : '—', bestVram ? `${bestVram.name} · ${bestVram.vramGb}GB` : tr('rankKpiVramUnit')));
  }
  function renderRankingFilters() {
    const defs = [
      ['all', 'rankCatAll', false],
      ['inStock', 'rankCatInStock', true],
      ['vram48', 'rankCatVram48', false],
      ['vram20', 'rankCatVram20', false],
      ['vram16', 'rankCatVram16', false]
    ];
    rankFiltersEl.replaceChildren(...defs.map(([id, key, isStock]) => {
      const selected = isStock ? rankState.onlyInStock : (!rankState.onlyInStock && rankState.category === id) || (id !== 'all' && rankState.category === id);
      return el('button', {
        type: 'button',
        class: `log-filter-btn${selected ? ' selected' : ''}`,
        onclick: () => {
          if (isStock) {
            rankState.onlyInStock = !rankState.onlyInStock;
          } else {
            rankState.category = id;
            if (id === 'all') rankState.onlyInStock = false;
          }
          renderRankingFilters();
          renderRankingList();
        }
      }, tr(key));
    }));
    const regs = rankState.aggregated.availableRegions || [];
    if (rankState.region !== 'all' && !regs.includes(rankState.region)) rankState.region = 'all';
    rankRegionSelect.replaceChildren(
      el('option', { value: 'all' }, tr('rankAllRegions')),
      ...regs.map(r => el('option', { value: r }, r)));
    rankRegionSelect.value = rankState.region;
    rankRegionSelect.hidden = !regs.length;
    const tags = rankState.aggregated.availableTags || [];
    if (rankState.tag !== 'all' && !tags.includes(rankState.tag)) rankState.tag = 'all';
    rankTagSelect.replaceChildren(
      el('option', { value: 'all' }, tr('rankAllTags')),
      ...tags.map(t => el('option', { value: t }, t)));
    rankTagSelect.value = rankState.tag;
    rankTagSelect.hidden = !tags.length;
  }
  function renderRankingMeta() {
    const leftParts = [];
    if (rankState.manifest?.updatedAt) leftParts.push(tr('rankLadderDate', { date: rankState.manifest.updatedAt }));
    if (rankState.marketFetchedAt) leftParts.push(tr('rankMarketUpdated', { time: formatDateTime(rankState.marketFetchedAt).slice(11) }));
    leftParts.push(tr('rankMarketIdleHint'));
    const rightNode = rankState.liveStock
      ? el('span', { class: 'rank-live-dot' }, tr('rankLiveOnHint', { interval: Math.max(MIN_INTERVAL_SECONDS, normalizeSettings(read().settings).intervalSeconds) }))
      : null;
    rankMetaEl.replaceChildren(el('span', {}, leftParts.join(' · ')), ...(rightNode ? [rightNode] : []));
  }
  function renderRankingBanners() {
    const nodes = [];
    const loggedIn = Boolean(session().token && session().account);
    if (rankState.manifestError) {
      nodes.push(el('div', { class: 'rank-banner tone-err' },
        el('span', {}, tr('rankJsonError', { error: rankState.manifestError })),
        el('div', { class: 'rank-banner-actions' }, el('button', { type: 'button', onclick: () => void loadRankingManifest() }, tr('rankRetry')))));
    }
    if (!loggedIn) {
      nodes.push(el('div', { class: 'rank-banner tone-info' },
        el('span', {}, tr('rankLoggedOutHint')),
        el('div', { class: 'rank-banner-actions' },
          el('a', { class: 'rank-login-link', href: 'https://www.autodl.com/login', target: '_self', rel: 'noopener noreferrer' },
            biIcon('boxArrowInRight', 12), el('span', {}, tr('profileGoLogin'))))));
    } else if (rankState.marketError) {
      nodes.push(el('div', { class: 'rank-banner' },
        el('span', {}, tr('rankMarketError', { error: rankState.marketError })),
        el('div', { class: 'rank-banner-actions' }, el('button', { type: 'button', onclick: () => void loadRankingMarket({ force: true }) }, tr('rankRetry')))));
    }
    rankBannersEl.replaceChildren(...nodes);
  }
  function formatTierSpecs(tier) {
    const items = [];
    if (tier.cpuMin != null) {
      const cpuText = tier.cpuMin === tier.cpuMax ? String(tier.cpuMin) : `${tier.cpuMin}–${tier.cpuMax}`;
      items.push(tr('rankCpuPerGpu', { v: cpuText }));
    }
    if (tier.memMinGb != null) {
      const memText = tier.memMinGb === tier.memMaxGb ? String(tier.memMinGb) : `${tier.memMinGb}–${tier.memMaxGb}`;
      items.push(tr('rankMemPerGpu', { v: memText }));
    }
    if (tier.cudaMax && compareVersion(tier.cudaMax, '90') < 0) items.push(tr('rankCudaMax', { v: tier.cudaMax }));
    if (tier.drivers?.length) {
      const drvText = tier.drivers.length === 1 ? tier.drivers[0] : `${tier.drivers.at(-1)}–${tier.drivers[0]}`;
      items.push(tr('rankDriver', { v: drvText }));
    }
    for (const d of tier.diskTypes || []) items.push(d);
    if (tier.hosts) items.push(tr('rankHostUnit', { n: tier.hosts }));
    return items;
  }
  const rankLangText = (zh, en) => (currentLang === 'en' ? (en || zh) : zh) || '';
  function buildRankingCard(row) {
    const { item, regions, idleGpus, totalGpus, minHourlyYuan, maxHourlyYuan } = row;
    const isOpen = rankState.expanded.has(item.id);
    const isMember = rankState.priceMode === 'member';
    const maxFp16 = rankState.aggregated.maxFp16 || 756;
    const maxFp32 = rankState.aggregated.maxFp32 || 126;
    const pct16 = item.fp16 > 0 ? Math.max(3, Math.min(100, Math.round((item.fp16 / maxFp16) * 100))) : 0;
    const pct32 = item.fp32 > 0 ? Math.max(3, Math.min(100, Math.round((item.fp32 / maxFp32) * 100))) : 0;
    const stockText = !rankState.marketLoaded
      ? '—'
      : item.listed
        ? `${idleGpus} / ${totalGpus}`
        : tr('rankUnlisted');
    const stockCls = rankState.marketLoaded && item.listed && idleGpus > 0 ? 'rank-stock-pill in-stock' : 'rank-stock-pill';
    const priceNode = item.listed && minHourlyYuan != null
      ? el('div', { class: 'rank-price' }, rankFmtPriceRange(minHourlyYuan, maxHourlyYuan), el('small', {}, tr('rankHourlyUnit')))
      : el('div', { class: 'rank-price' }, el('small', {}, item.listed ? tr('rankNoPrice') : '—'));
    const archText = rankLangText(item.arch, item.archEn);
    const titleRow = el('div', { class: 'rank-title-row' },
      el('span', { class: 'rank-name' }, item.name),
      el('span', { class: 'rank-chip' }, item.vramGb > 0 ? `${item.vramGb} GB` : tr('rankVramCpu')),
      ...(archText ? [el('span', { class: 'rank-chip' }, archText)] : []),
      ...(item.regionCount > 0 ? [el('span', { class: 'rank-chip' }, tr('rankRegionCount', { n: item.regionCount }))] : []),
      ...(item.unranked ? [el('span', { class: 'rank-chip' }, tr('rankUnrankedBadge'))] : []),
      ...(item.tags || []).slice(0, 3).map(t => el('span', { class: 'rank-chip tag' }, t)));
    const fp16Label = rankLangText(item.fp16Label, item.fp16LabelEn);
    const fp32Label = rankLangText(item.fp32Label, item.fp32LabelEn);
    const fp16Text = fp16Label || (item.fp16 > 0 ? `${item.fp16}` : '—');
    const fp32Text = fp32Label || (item.fp32 > 0 ? `${item.fp32}` : '—');
    const buildMetricBar = (shortLbl, fullTitle, valText, pct, variant) =>
      el('div', { class: `rank-metric-col ${variant}` },
        el('div', { class: 'rank-metric-head' },
          el('span', { class: 'rank-metric-lbl', title: fullTitle }, shortLbl),
          el('span', { class: 'rank-metric-val', title: valText }, valText)),
        el('div', { class: 'rank-meter' }, el('span', { style: `width:${pct}%` })));
    const subRow = el('div', { class: 'rank-metrics-grid' },
      buildMetricBar('FP16', tr('rankFp16Label'), fp16Text, pct16, 'is-fp16'),
      buildMetricBar('FP32', tr('rankFp32Label'), fp32Text, pct32, 'is-fp32'));
    const headBtn = el('button', {
      type: 'button',
      class: 'rank-head',
      'aria-expanded': String(isOpen),
      onclick: () => {
        if (rankState.expanded.has(item.id)) rankState.expanded.delete(item.id);
        else rankState.expanded.add(item.id);
        card.classList.toggle('is-open', rankState.expanded.has(item.id));
        headBtn.setAttribute('aria-expanded', String(rankState.expanded.has(item.id)));
        if (rankState.expanded.has(item.id)) {
          if (!drawer) drawer = buildRankingDrawer(item, regions, isMember);
          card.append(drawer);
        } else if (drawer) {
          drawer.remove();
          drawer = null;
        }
      }
    },
      el('div', { class: 'rank-pos' },
        el('span', { class: 'rank-num' }, item.unranked ? '—' : `#${item.rank}`),
        el('span', { class: `rank-tier ${rankTierClass(item.tier, item.unranked)}` }, item.tier || '?')),
      el('div', { class: 'rank-main' }, titleRow, subRow),
      el('div', { class: 'rank-stats' }, priceNode, el('span', { class: stockCls }, stockText)),
      el('span', { class: 'rank-chevron', 'aria-hidden': 'true' }, biIcon('chevronDown', 13)));
    let drawer = isOpen ? buildRankingDrawer(item, regions, isMember) : null;
    const card = el('article', {
      class: `rank-card${rankState.marketLoaded && !item.listed ? ' is-unlisted' : ''}${isOpen ? ' is-open' : ''}`
    }, headBtn, ...(drawer ? [drawer] : []));
    return card;
  }
  function buildRankingDrawer(item, regions, isMember) {
    const metaPairs = [];
    const fp16Label = rankLangText(item.fp16Label, item.fp16LabelEn);
    const fp32Label = rankLangText(item.fp32Label, item.fp32LabelEn);
    const realIdentity = rankLangText(item.realIdentity, item.realIdentityEn);
    const infoText = rankLangText(item.info, item.infoEn);
    if (fp16Label) metaPairs.push(`${tr('rankFp16Label')}: ${fp16Label}`);
    if (fp32Label) metaPairs.push(`${tr('rankFp32Label')}: ${fp32Label}`);
    if (item.floatingPointRate) metaPairs.push(`${tr('rankNativeRateLabel')}: ${item.floatingPointRate}`);
    const hasDossier = realIdentity || infoText || metaPairs.length;
    const dossierNode = hasDossier ? el('div', { class: 'rank-dossier' },
      ...(realIdentity ? [el('div', { class: 'rank-dossier-head' }, el('span', {}, realIdentity))] : []),
      ...(metaPairs.length ? [el('div', { class: 'rank-dossier-meta' }, ...metaPairs.map(m => el('span', {}, m)))] : []),
      ...(infoText ? [el('div', { class: 'rank-dossier-note' }, infoText)] : [])) : null;
    const sortedRegions = [...regions].sort((a, b) => {
      const pa = (isMember ? a.minMemberHourlyYuan : a.minHourlyYuan) ?? Infinity;
      const pb = (isMember ? b.minMemberHourlyYuan : b.minHourlyYuan) ?? Infinity;
      if (pa !== pb) return pa - pb;
      return (b.idleGpus || 0) - (a.idleGpus || 0) || a.regionName.localeCompare(b.regionName);
    });
    const validPrices = sortedRegions.map(r => (isMember ? r.minMemberHourlyYuan : r.minHourlyYuan)).filter(v => v != null);
    const cheapest = validPrices.length > 1 ? Math.min(...validPrices) : null;
    const regContent = !sortedRegions.length
      ? el('div', { class: 'empty-state', style: 'padding:12px' }, tr('rankNoRegions'))
      : el('div', { class: 'rank-reg-table' }, ...sortedRegions.map(reg => {
          const rMin = isMember ? reg.minMemberHourlyYuan : reg.minHourlyYuan;
          const isBest = cheapest != null && rMin != null && Math.abs(rMin - cheapest) < 0.001;
          const regStockCls = reg.idleGpus > 0 ? 'rank-stock-pill in-stock' : 'rank-stock-pill';
          const tierNodes = (reg.tiers || []).map(t => {
            const mainP = isMember ? t.memberHourlyYuan : t.hourlyYuan;
            const altP = isMember ? t.hourlyYuan : t.memberHourlyYuan;
            const altLabel = isMember ? tr('rankListLabel') : tr('rankMemberLabel');
            const specs = formatTierSpecs(t);
            return el('div', { class: 'rank-tier-row' },
              el('div', { class: 'rank-tier-price' },
                el('strong', {}, `${rankFmtYuan(mainP)}${tr('rankHourlyUnit')}`),
                ...(Math.abs(altP - mainP) >= 0.001 ? [el('span', {}, `${altLabel} ${rankFmtYuan(altP)}${tr('rankHourlyUnit')}`)] : [])),
              el('div', { class: `rank-tier-stock${t.idleGpus > 0 ? ' in-stock' : ''}` }, `${t.idleGpus} / ${t.totalGpus}`),
              el('div', { class: 'rank-tier-specs' },
                ...specs.map(s => el('span', { class: 'rank-spec-item' }, s)),
                ...(t.tags || []).map(tag => el('span', { class: 'rank-chip tag' }, tag))));
          });
          return el('div', { class: 'rank-reg-card' },
            el('div', { class: 'rank-reg-head' },
              el('span', { class: 'rank-reg-name' },
                biIcon('geoAlt', 12),
                el('span', {}, reg.regionName),
                ...(isBest ? [el('span', { class: 'rank-best-badge' }, tr('rankCheapest'))] : [])),
              el('div', { class: 'rank-reg-head-right' },
                el('span', { class: regStockCls }, `${reg.idleGpus} / ${reg.totalGpus}`),
                ...(item.listed ? [el('button', {
                  type: 'button',
                  class: 'rank-create-btn',
                  title: tr('rankGoCreateTitle'),
                  onclick: e => {
                    e.stopPropagation();
                    void prefillCreateFromRanking({
                      gpuNames: [item.name, ...(Array.isArray(item.aliases) ? item.aliases : [])].filter(Boolean),
                      regionName: reg.regionName,
                      regionSign: reg.regionSigns?.[0] || ''
                    });
                  }
                }, tr('rankBtnGoCreate'))] : []))),
            el('div', { class: 'rank-tier-rows' }, ...(tierNodes.length ? tierNodes : [el('div', { class: 'rank-tier-row' }, el('span', { class: 'muted' }, tr('rankNoPrice')))])));
        }));
    return el('div', { class: 'rank-drawer' }, ...(dossierNode ? [dossierNode] : []), regContent);
  }
  function renderRankingList() {
    if ((rankState.manifestLoading || rankState.marketLoading) && !rankState.aggregated.items.length) {
      rankListEl.replaceChildren(el('div', { class: 'empty-state' }, tr('rankLoadingLadder')));
      return;
    }
    const filtered = filterRankingEntries(rankState.aggregated.items, {
      search: rankState.search,
      category: rankState.category,
      onlyInStock: rankState.onlyInStock,
      region: rankState.region,
      tag: rankState.tag,
      priceMode: rankState.priceMode
    });
    if (!filtered.length) {
      const resetBtn = el('button', { type: 'button', onclick: () => {
        rankState.search = '';
        rankState.category = 'all';
        rankState.onlyInStock = false;
        rankState.region = 'all';
        rankState.tag = 'all';
        rankSearchInput.value = '';
        rankSearchClear.hidden = true;
        renderRankingFilters();
        renderRankingList();
      } }, tr('rankResetFilters'));
      rankListEl.replaceChildren(el('div', { class: 'empty-state', style: 'display:flex;flex-direction:column;align-items:center;gap:8px' },
        el('span', {}, tr('rankEmpty')), resetBtn));
      return;
    }
    rankListEl.replaceChildren(...filtered.map(buildRankingCard));
  }
  renderRanking = () => {
    if (!rankShellReady) return;
    rankSearchInput.placeholder = tr('rankSearchPh');
    rankSearchInput.setAttribute('aria-label', tr('rankSearchPh'));
    rankSearchClear.title = tr('logSearchClear');
    rankSearchClear.setAttribute('aria-label', tr('logSearchClear'));
    const busyLoad = rankState.manifestLoading || rankState.marketLoading;
    rankRefreshBtn.disabled = busyLoad;
    rankRefreshBtn.classList.toggle('is-loading', busyLoad);
    rankRefreshLabel.textContent = tr('rankRefresh');
    syncRankPriceSeg();
    renderRankingKpis();
    renderRankingFilters();
    renderRankingMeta();
    renderRankingBanners();
    renderRankingList();
  };
