  const autoTimers = new Map();
  function cancelAuto(key) { clearTimeout(autoTimers.get(key)); autoTimers.delete(key); }
  function autoLoad(key, fn, delay = 200) {
    cancelAuto(key);
    autoTimers.set(key, setTimeout(async () => {
      autoTimers.delete(key);
      try { await fn(); } catch (error) {
        notice(error.message, 'error');
        if (error instanceof ApiError && session().token && error.code !== 'AccountChanged') autoLoad(key, fn, 10000);
      }
    }, delay));
  }
  let regionsLoaded = false;

  function orderedPicker(titleKey, onChange = () => {}, onReorder = () => {}) {
    const selected = [], available = el('div', { class: 'picks' }), ordered = el('div', { class: 'ordered-list', role: 'list' }); let options = [];
    const titleNode = el('div', { class: 'picker-title' });
    bindText(titleNode, titleKey);
    const syncOrderFromDom = (ghost = null, draggedPill = null) => {
      const orderIds = [...ordered.children].map(node => node.dataset.id);
      selected.sort((a, b) => orderIds.indexOf(String(a.id)) - orderIds.indexOf(String(b.id)));
      [...ordered.children].forEach((node, idx) => {
        const badge = node.querySelector('.ordered-idx');
        if (badge) badge.textContent = String(idx + 1);
        if (ghost && node === draggedPill) {
          const gBadge = ghost.querySelector('.ordered-idx');
          if (gBadge) gBadge.textContent = String(idx + 1);
        }
      });
      onReorder();
    };
    const startDrag = (pill, event) => {
      if (selected.length < 2) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      const startRect = pill.getBoundingClientRect();
      const offsetX = event.clientX - startRect.left;
      const offsetY = event.clientY - startRect.top;
      const ghost = pill.cloneNode(true);
      ghost.classList.add('drag-ghost');
      ghost.removeAttribute('tabindex');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = `${startRect.width}px`;
      ghost.style.height = `${startRect.height}px`;
      ghost.style.transform = `translate3d(${startRect.left}px, ${startRect.top}px, 0) scale(1.06)`;
      root.append(ghost);
      pill.classList.add('drag-placeholder');
      let finished = false;
      const move = e => {
        if (finished) return;
        ghost.style.transform = `translate3d(${e.clientX - offsetX}px, ${e.clientY - offsetY}px, 0) scale(1.06)`;
        const nodes = [...ordered.children];
        const dragPos = nodes.indexOf(pill);
        if (dragPos < 0) return;
        const hit = nodes.find((node, idx) => {
          if (node === pill) return false;
          const r = node.getBoundingClientRect();
          if (e.clientY < r.top || e.clientY > r.bottom) return false;
          const midX = r.left + r.width / 2;
          return dragPos < idx ? (e.clientX >= midX && e.clientX <= r.right) : (e.clientX >= r.left && e.clientX <= midX);
        });
        if (!hit) return;
        const siblings = nodes.filter(n => n !== pill);
        const before = new Map(siblings.map(n => [n, n.getBoundingClientRect()]));
        const targetPos = nodes.indexOf(hit);
        if (dragPos < targetPos) ordered.insertBefore(pill, hit.nextSibling);
        else ordered.insertBefore(pill, hit);
        syncOrderFromDom(ghost, pill);
        for (const n of siblings) {
          const prev = before.get(n);
          const next = n.getBoundingClientRect();
          const dx = prev.left - next.left;
          const dy = prev.top - next.top;
          if (!dx && !dy) continue;
          n.style.transition = 'none';
          n.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
          void n.offsetWidth;
          n.style.transition = 'transform .18s cubic-bezier(.22,1,.36,1)';
          n.style.transform = '';
          setTimeout(() => { n.style.transition = ''; }, 190);
        }
      };
      const end = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        window.removeEventListener('blur', end);
        syncOrderFromDom(ghost, pill);
        const dest = pill.getBoundingClientRect();
        ghost.style.transition = 'transform .16s cubic-bezier(.22,1,.36,1), opacity .16s ease';
        ghost.style.transform = `translate3d(${dest.left}px, ${dest.top}px, 0) scale(1)`;
        ghost.style.opacity = '0.9';
        setTimeout(() => {
          ghost.remove();
          pill.classList.remove('drag-placeholder');
        }, 165);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      window.addEventListener('blur', end);
    };
    function render() {
      available.replaceChildren(...options.map(o => button(o.name, () => {
        const i = selected.findIndex(x => x.id === o.id);
        if (i >= 0) selected.splice(i, 1); else selected.push(o);
        render(); onChange();
      }, selected.some(x => x.id === o.id) ? 'selected' : '')));
      ordered.classList.toggle('draggable', selected.length > 1);
      ordered.replaceChildren(...selected.map((o, i) => {
        const pill = el('div', { class: 'ordered', role: 'listitem', tabindex: selected.length > 1 ? 0 : -1, 'data-id': String(o.id) },
          el('span', { class: 'ordered-idx' }, String(i + 1)),
          el('span', { class: 'ordered-name' }, o.name),
          ...(selected.length > 1 ? [biIcon('gripVertical', 12)] : []));
        pill.addEventListener('pointerdown', e => startDrag(pill, e));
        pill.addEventListener('keydown', e => {
          const cur = selected.findIndex(x => x.id === o.id);
          if (e.key === 'ArrowLeft' && cur > 0) {
            e.preventDefault();
            [selected[cur - 1], selected[cur]] = [selected[cur], selected[cur - 1]];
            render(); onReorder();
            ordered.children[cur - 1]?.focus();
          } else if (e.key === 'ArrowRight' && cur >= 0 && cur < selected.length - 1) {
            e.preventDefault();
            [selected[cur + 1], selected[cur]] = [selected[cur], selected[cur + 1]];
            render(); onReorder();
            ordered.children[cur + 1]?.focus();
          }
        });
        return pill;
      }));
    }
    return { node: el('div', {}, titleNode, available, ordered), get: () => clone(selected),
      getOptions: () => clone(options),
      setState(list, nextSelected = []) {
        options = Array.isArray(list) ? clone(list) : [];
        selected.splice(0, selected.length, ...(Array.isArray(nextSelected) ? clone(nextSelected) : []));
        render();
      },
      setOptions(list) {
        const prevKey = selected.map(x => x.id).join('\0');
        options = list;
        const refreshed = selected.map(s => list.find(o => o.id === s.id)).filter(Boolean);
        selected.splice(0, selected.length, ...refreshed);
        const nextKey = selected.map(x => x.id).join('\0');
        render(); onChange(prevKey !== nextKey, 'options');
      } };
  }
  const gpuArchKey = gpus => [...new Set(gpus.map(g => `${g.chip_corp}/${g.cpu_arch}`))].sort().join('|');
  let loadedImageScopeKey = '';
  const gpuHint = el('p', { class: 'muted' });
  bindHint(gpuHint, 'hintSelectRegionFirst');
  let taskNameCustom = false;
  let syncAutoTaskName = () => {};
  const gpuPicker = orderedPicker('pickerGpuTitle', () => {
    const gpus = gpuPicker.get();
    if (!gpus.length) {
      loadedImageScopeKey = '';
      resetImages('optImageWaitGpu'); resetDrivers(); refreshNewForm();
      return;
    }
    const nextImgScope = `${currentImageType}|${gpuArchKey(gpus)}`;
    if (nextImgScope !== loadedImageScopeKey) autoLoad('images', loadImages);
    autoLoad('drivers', loadDrivers);
    refreshNewForm();
  }, () => syncAutoTaskName());
  const regionPicker = orderedPicker('pickerRegionTitle', () => {
    const hasRegion = regionPicker.get().length > 0;
    gpuQueryGeneration++;
    cancelAuto('gpus');
    if (!hasRegion) {
      gpuPicker.setOptions([]);
      setHint(gpuHint, 'hintSelectRegionFirst');
      refreshNewForm();
      return;
    }
    setHint(gpuHint, 'hintLoadingGpus');
    refreshNewForm();
    autoLoad('gpus', loadRegionGpus);
  }, () => syncAutoTaskName());
  const taskName = input('text', '');
  bindLang(() => { taskName.placeholder = tr('phTaskName'); });
  taskName.addEventListener('input', () => { taskNameCustom = Boolean(taskName.value.trim()); });
  const gpuCount = el('select', {});
  gpuCount.replaceChildren(el('option', { value: '1' }, tr('optGpuCountUnit', { n: 1 })));
  gpuCount.value = '1';
  const minMemory = el('select', {});
  const minCpu = el('select', {});
  const minCpuPerGpu = el('select', {});
  const minGpuPrice = el('select', {});
  const maxGpuPrice = el('select', {});
  const minExpand = input('number', 0, { min: 0, step: 1 });
  const expand = input('number', 0, { min: 0, step: 1 });
  let specHostRows = [], specLoaded = false, specLoading = false;
  const formatPriceMilliOpt = milli => `¥${(milli / 1000).toFixed(milli % 10 === 0 ? 2 : 3)}/h`;
  const currentCreatePriceMode = () => {
    const s = session();
    const isLoggedIn = Boolean(s.token && s.account && profileState.loggedIn && profileState.account === s.account);
    return defaultPriceModeFromProfile(isLoggedIn, profileState.member);
  };
  const diskMaxHint = el('span', { class: 'muted', hidden: true });
  const memFormulaHint = el('span', { class: 'muted' }); bindText(memFormulaHint, 'hintMemFormula');
  const priceFormulaHint = el('span', { class: 'muted' });
  const updatePriceFormulaHint = () => {
    priceFormulaHint.textContent = tr('hintPriceFormula', { mode: tr(currentCreatePriceMode() === 'member' ? 'rankPriceMember' : 'rankPriceNormal') });
  };
  bindLang(updatePriceFormulaHint);
  const fillSelectOptions = (sel, values, formatFn, keepPrev = true) => {
    const prev = keepPrev ? sel.value : '0';
    const anyLabel = specLoading ? tr('optSpecLoading') : tr('optAnyValue');
    sel.replaceChildren(
      el('option', { value: '0' }, anyLabel),
      ...values.map(v => el('option', { value: String(v) }, formatFn(v)))
    );
    const prevNum = Number(prev);
    const matched = prev && prev !== '0' ? values.find(v => String(v) === prev || (Number.isFinite(prevNum) && Number(v) === prevNum)) : undefined;
    sel.value = matched !== undefined ? String(matched) : '0';
  };
  let editPreservedNew = null;
  const mergeNumOpt = (list, rawVal) => {
    const n = Number(rawVal);
    if (!Number.isFinite(n) || n <= 0) return list;
    return list.some(v => Number(v) === n) ? list : [...list, n].sort((a, b) => a - b);
  };
  syncCreateSpecOptions = () => {
    const priceMode = currentCreatePriceMode();
    const countVal = Math.max(1, Number(gpuCount.value) || 1);
    const opts = extractSpecOptions(specHostRows, { gpuCount: countVal, priceMode });
    const prevCount = String(countVal);
    const counts = mergeNumOpt(opts.gpuCounts.length ? opts.gpuCounts : [1], editPreservedNew?.gpuCount);
    gpuCount.replaceChildren(...counts.map(n => el('option', { value: String(n) }, tr('optGpuCountUnit', { n }))));
    gpuCount.value = counts.some(n => String(n) === prevCount) ? prevCount : String(counts[0]);
    const finalCount = Number(gpuCount.value) || 1;
    const finalOpts = finalCount === countVal ? opts : extractSpecOptions(specHostRows, { gpuCount: finalCount, priceMode });
    fillSelectOptions(minMemory, mergeNumOpt(finalOpts.memTotalsGb, editPreservedNew?.minMemoryGb), v => tr('optMinMemGb', { n: v }));
    fillSelectOptions(minCpu, mergeNumOpt(finalOpts.cpuTotals, editPreservedNew?.minCpuCores), v => tr('optMinCpuCore', { n: v }));
    fillSelectOptions(minCpuPerGpu, mergeNumOpt(finalOpts.cpuPerGpu, editPreservedNew?.minCpuPerGpu), v => tr('optMinCpuCore', { n: v }));
    let priceMillis = [...finalOpts.priceMillis];
    if (editPreservedNew?.minGpuPriceYuan > 0) priceMillis = mergeNumOpt(priceMillis, Math.round(editPreservedNew.minGpuPriceYuan * 1000));
    if (editPreservedNew?.maxGpuPriceYuan > 0) priceMillis = mergeNumOpt(priceMillis, Math.round(editPreservedNew.maxGpuPriceYuan * 1000));
    const priceValues = priceMillis.map(m => m / 1000);
    fillSelectOptions(minGpuPrice, priceValues, v => formatPriceMilliOpt(Math.round(v * 1000)));
    fillSelectOptions(maxGpuPrice, priceValues, v => formatPriceMilliOpt(Math.round(v * 1000)));
    if (specLoaded && finalOpts.maxExpandGb > 0) {
      diskMaxHint.hidden = false;
      diskMaxHint.textContent = tr('hintDiskMax', { max: finalOpts.maxExpandGb });
      minExpand.max = String(finalOpts.maxExpandGb);
      expand.max = String(finalOpts.maxExpandGb);
    } else {
      diskMaxHint.hidden = true;
      minExpand.removeAttribute('max');
      expand.removeAttribute('max');
    }
    updatePriceFormulaHint();
    syncAutoTaskName();
  };
  gpuCount.addEventListener('change', () => { syncCreateSpecOptions(); });
  minGpuPrice.addEventListener('change', () => {
    const lo = Number(minGpuPrice.value) || 0;
    const hi = Number(maxGpuPrice.value) || 0;
    if (lo > 0 && hi > 0 && lo > hi) maxGpuPrice.value = minGpuPrice.value;
  });
  maxGpuPrice.addEventListener('change', () => {
    const lo = Number(minGpuPrice.value) || 0;
    const hi = Number(maxGpuPrice.value) || 0;
    if (lo > 0 && hi > 0 && hi < lo) minGpuPrice.value = maxGpuPrice.value;
  });
  syncCreateSpecOptions();
  bindLang(syncCreateSpecOptions);
  const driverModeOpt = value => { const o = el('option', { value }); bindText(o, { any: 'optDriverAny', minimum: 'optDriverMin', exact: 'optDriverExact' }[value]); return o; };
  const driverMode = el('select', {}, driverModeOpt('any'), driverModeOpt('minimum'), driverModeOpt('exact'));
  let driverPlaceholderKey = 'optLoadDriversFirst';
  const driverValue = el('select', {}, el('option', { value: '' }));
  bindLang(() => { const opt = driverValue.querySelector('option[value=""]'); if (opt) opt.textContent = tr(driverPlaceholderKey); });
  const driverExact = el('div', { class: 'driver-choices', hidden: true });
  const driverHint = el('p', { class: 'muted' });
  bindHint(driverHint, 'hintSelectGpuForDrivers');
  let driverVersions = [], driverQueryGeneration = 0;
  const exactVersions = new Set();
  function renderDriverOptions() {
    driverExact.replaceChildren(...driverVersions.map(v => {
      const cb = input('checkbox', '', { checked: exactVersions.has(v), onchange: () => {
        if (cb.checked) exactVersions.add(v); else exactVersions.delete(v);
      } });
      return el('label', { class: 'check' }, cb, v);
    }));
  }
  syncAutoTaskName = () => {
    if (taskNameCustom) return;
    taskName.value = autoTaskName(gpuPicker.get(), Number(gpuCount.value) || 1, regionPicker.get());
  };
  function resetDrivers() {
    cancelAuto('drivers');
    driverQueryGeneration++; driverVersions = []; exactVersions.clear();
    specHostRows = []; specLoaded = false; specLoading = false;
    driverPlaceholderKey = 'optWaitDrivers';
    driverValue.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey))); renderDriverOptions();
    setHint(driverHint, 'hintSelectGpuForDrivers');
    syncCreateSpecOptions();
  }
  async function loadDrivers() {
    const gpus = gpuPicker.get(); if (!gpus.length) throw new Error(tr('errPickGpuFirst'));
    const generation = ++driverQueryGeneration, account = session().account;
    specLoading = true;
    setHint(driverHint, 'hintLoadingDrivers');
    syncCreateSpecOptions();
    try {
      const c = { gpus: gpus.map(g => g.name), regions: regionPicker.get(), gpuCount: 1 };
      const rows = await api.marketMachines(c.regions.flatMap(r => r.signs), account, 500, 4, c.gpus);
      if (generation !== driverQueryGeneration || account !== session().account) return;
      const filteredRows = rows.filter(r => c.gpus.includes(r.gpu_name) && c.regions.some(region => region.signs.includes(r.region_sign)));
      specHostRows = filteredRows;
      specLoaded = true;
      specLoading = false;
      const prevMin = driverValue.value;
      const prevExact = new Set(exactVersions);
      const mergedDrivers = new Set(availableDrivers(filteredRows));
      if (editPreservedNew?.driverMode === 'minimum' && editPreservedNew.driverValue) mergedDrivers.add(editPreservedNew.driverValue);
      if (editPreservedNew?.driverMode === 'exact') for (const v of editPreservedNew.exactVersions || []) mergedDrivers.add(v);
      driverVersions = [...mergedDrivers].sort((a, b) => compareVersion(b, a) ?? String(b).localeCompare(String(a)));
      exactVersions.clear();
      for (const v of driverVersions) if (prevExact.has(v)) exactVersions.add(v);
      driverPlaceholderKey = driverVersions.length ? 'optPickMinDriver' : 'optNoDrivers';
      driverValue.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)),
        ...driverVersions.map(v => el('option', { value: v }, v)));
      if (prevMin && driverVersions.includes(prevMin)) driverValue.value = prevMin;
      renderDriverOptions();
      if (driverVersions.length) setHint(driverHint, 'hintDriversLoaded', { count: driverVersions.length });
      else setHint(driverHint, 'hintDriversEmpty');
      if (profileState.account !== account || (!profileState.fetchedAt && !profileState.loading)) {
        void loadProfile(false);
      }
      syncCreateSpecOptions();
    } catch (error) {
      if (generation !== driverQueryGeneration || account !== session().account) return;
      specHostRows = [];
      specLoaded = false;
      specLoading = false;
      driverVersions = [];
      exactVersions.clear();
      driverPlaceholderKey = 'optNoDrivers';
      driverValue.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)));
      renderDriverOptions();
      syncCreateSpecOptions();
      setHint(driverHint, 'hintDriversFailed'); throw error;
    } finally { if (generation === driverQueryGeneration) refreshNewForm(); }
  }
  let currentImageType = 'base', selectedImageUuid = '';
  let imagePlaceholderKey = 'optImageWaitGpu';
  let cgItems = [], cgKeyword = '', cgLoading = false, cgSelectedItemUuid = '', cgSelectedVersionKey = '';
  const imgSourceLabel = el('span', { class: 'field-label' }); bindText(imgSourceLabel, 'lblImageSource');
  const imageSourcePicks = el('div', { class: 'picks', role: 'radiogroup' });
  bindLang(() => imageSourcePicks.setAttribute('aria-label', tr('lblImageSource')));
  const imageCascadeWrap = el('div', { class: 'image-cascade' });
  const imgPrivLabel = el('span', { class: 'field-label' }); bindText(imgPrivLabel, 'lblImageUse');
  const imagePrivPicks = el('div', { class: 'picks' });
  const imagePrivWrap = el('div', { class: 'image-priv-wrap', hidden: true }, imgPrivLabel, imagePrivPicks);
  const cgSearchInput = input('search', '', { placeholder: tr('imgSearchPh') });
  const cgSearchBtn = iconButton(tr('imgSearchBtn'), 'search', () => {
    cgKeyword = cgSearchInput.value.trim();
    if (gpuPicker.get().length) autoLoad('images', loadImages, 0);
  }, '', false, 11);
  cgSearchInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      cgKeyword = cgSearchInput.value.trim();
      if (gpuPicker.get().length) autoLoad('images', loadImages, 0);
    }
  });
  cgSearchInput.addEventListener('input', () => { cgKeyword = cgSearchInput.value; });
  const cgItemsLabel = el('span', { class: 'field-label' });
  const cgItemsPicks = el('div', { class: 'picks' });
  const cgVerLabel = el('span', { class: 'field-label' });
  const cgVerPicks = el('div', { class: 'picks' });
  const cgVerWrap = el('div', { class: 'image-level-row', hidden: true }, cgVerLabel, cgVerPicks);
  const imageCgWrap = el('div', { class: 'img-cg-wrap', hidden: true },
    el('div', { class: 'img-cg-search' }, cgSearchInput, cgSearchBtn),
    el('div', { class: 'image-level-row' }, cgItemsLabel, cgItemsPicks),
    cgVerWrap);
  bindLang(() => {
    cgSearchInput.placeholder = tr('imgSearchPh');
    const lbl = cgSearchBtn.querySelector('span');
    if (lbl) lbl.textContent = tr('imgSearchBtn');
    cgItemsLabel.textContent = cgKeyword.trim() ? tr('imgSearchBtn') : tr('imgPopularLbl');
    cgVerLabel.textContent = tr('imgVersionLbl');
  });
  const imagePathPill = el('div', { class: 'image-path-pill', hidden: true });
  let images = [], imageTree = [], selectedImagePath = [], imageQueryGeneration = 0, gpuQueryGeneration = 0;
  function imgLevelLabel(depth) {
    return depth === 0 ? tr('imgLevelFramework') :
      depth === 1 ? tr('imgLevelVersion') :
      depth === 2 ? tr('imgLevelPython') :
      depth === 3 ? tr('imgLevelCuda') :
      tr('imgLevelOther', { n: depth + 1 });
  }
  function renderImageSourcePills() {
    imageSourcePicks.replaceChildren(...[
      ['base', 'optImageBase'],
      ['private', 'optImagePrivate'],
      ['community', 'optImageCommunity'],
      ['app', 'optImageApp']
    ].map(([val, key]) => {
      const active = currentImageType === val;
      const b = el('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': String(active),
        class: active ? 'selected' : '',
        onclick: () => {
          if (currentImageType === val) return;
          currentImageType = val;
          cgKeyword = '';
          cgSearchInput.value = '';
          renderImageSourcePills();
          resetImages('optImageLoading');
          refreshNewForm();
          if (gpuPicker.get().length) autoLoad('images', loadImages, 0);
        }
      }, tr(key));
      return b;
    }));
  }
  let editFallbackImage = null;
  const editRegionWarn = el('div', { class: 'edit-warn-note', hidden: true }); bindText(editRegionWarn, 'editMissingRegionWarn');
  const editGpuWarn = el('div', { class: 'edit-warn-note', hidden: true }); bindText(editGpuWarn, 'editMissingGpuWarn');
  const editImageWarn = el('div', { class: 'edit-warn-note', hidden: true }); bindText(editImageWarn, 'editMissingImageWarn');
  function renderImageCascade() {
    renderImageSourcePills();
    const isBase = currentImageType === 'base';
    const isPriv = currentImageType === 'private';
    const isCg = currentImageType === 'community' || currentImageType === 'app';
    imageCascadeWrap.hidden = !isBase;
    imagePrivWrap.hidden = !isPriv;
    imageCgWrap.hidden = !isCg;
    if (isCg) {
      cgItemsLabel.textContent = cgKeyword.trim() ? tr('imgSearchBtn') : tr('imgPopularLbl');
      cgVerLabel.textContent = tr('imgVersionLbl');
      const archRef = gpuPicker.get().find(g => g.chip_corp && g.cpu_arch) || null;
      const pickedItem = cgItems.find(it => it.uuid === cgSelectedItemUuid) || null;
      const compatVersions = pickedItem
        ? (Array.isArray(pickedItem.version_info) ? pickedItem.version_info : []).filter(v =>
            (!archRef?.chip_corp || !v.chip_corp || v.chip_corp === archRef.chip_corp) &&
            (!archRef?.cpu_arch || !v.cpu_arch || v.cpu_arch === archRef.cpu_arch))
        : [];
      const verKeyOf = v => currentImageType === 'community'
        ? `${v.version}|${v.cuda_v || ''}`
        : `${v.id}|${v.image_version || ''}`;
      const pickedVer = compatVersions.find(v => verKeyOf(v) === cgSelectedVersionKey) || null;
      if (pickedItem && pickedVer) {
        const displayName = currentImageType === 'community'
          ? `${pickedItem.uuid} (${pickedVer.version}${pickedVer.cuda_v ? ` · CUDA ${pickedVer.cuda_v}` : ''})`
          : `${pickedItem.name || pickedItem.uuid} (v${pickedVer.image_version || pickedVer.id}${pickedVer.cuda_v ? ` · CUDA ${pickedVer.cuda_v}` : ''})`;
        const built = currentImageType === 'community'
          ? { type: 'community', uuid: pickedItem.uuid, image_id: Number(pickedItem.image_id) || 0, name: displayName, version: String(pickedVer.version || ''), chip_corp: pickedVer.chip_corp || archRef?.chip_corp, cpu_arch: pickedVer.cpu_arch || archRef?.cpu_arch, cuda: String(pickedVer.cuda_v || '') }
          : { type: 'app', uuid: pickedItem.uuid, image_id: Number(pickedItem.id) || 0, app_name: String(pickedItem.name || pickedItem.uuid), version_id: Number(pickedVer.id) || 0, version: String(pickedVer.image_version || ''), name: displayName, chip_corp: pickedVer.chip_corp || archRef?.chip_corp, cpu_arch: pickedVer.cpu_arch || archRef?.cpu_arch, cuda: String(pickedVer.cuda_v || '') };
        images = [built];
        selectedImageUuid = built.uuid;
        imagePathPill.hidden = false;
        imagePathPill.textContent = `${tr('imgSelectedPath')}：${displayName}`;
        editImageWarn.hidden = true;
      } else {
        const keepFallback = editFallbackImage && editFallbackImage.type === currentImageType && selectedImageUuid === editFallbackImage.uuid;
        selectedImageUuid = keepFallback ? editFallbackImage.uuid : '';
        imagePathPill.hidden = !keepFallback;
        imagePathPill.textContent = keepFallback ? `${tr('imgSelectedPath')}：${editFallbackImage.name}` : '';
        editImageWarn.hidden = !keepFallback;
      }
      if (!cgItems.length) {
        cgItemsPicks.replaceChildren(el('div', { class: 'muted' }, tr(cgLoading ? 'optImageLoading' : imagePlaceholderKey)));
      } else {
        cgItemsPicks.replaceChildren(...cgItems.slice(0, 24).map(it => {
          const active = it.uuid === cgSelectedItemUuid;
          const labelText = currentImageType === 'community'
            ? String(it.uuid || '').split('/').slice(-1)[0] || it.uuid
            : String(it.name || it.uuid);
          return el('button', {
            type: 'button',
            class: active ? 'selected' : '',
            'aria-pressed': String(active),
            title: it.describe || it.uuid || '',
            onclick: () => {
              if (active) {
                cgSelectedItemUuid = '';
                cgSelectedVersionKey = '';
              } else {
                cgSelectedItemUuid = it.uuid;
                const vers = (Array.isArray(it.version_info) ? it.version_info : []).filter(v =>
                  (!archRef?.chip_corp || !v.chip_corp || v.chip_corp === archRef.chip_corp) &&
                  (!archRef?.cpu_arch || !v.cpu_arch || v.cpu_arch === archRef.cpu_arch));
                cgSelectedVersionKey = vers.length ? verKeyOf(vers[0]) : '';
              }
              editImageWarn.hidden = true;
              renderImageCascade();
              refreshNewForm();
            }
          }, labelText);
        }));
      }
      cgVerWrap.hidden = !pickedItem;
      if (pickedItem) {
        if (!compatVersions.length) {
          cgVerPicks.replaceChildren(el('div', { class: 'muted' }, tr('imgNoCompatVersion')));
        } else {
          cgVerPicks.replaceChildren(...compatVersions.map(v => {
            const k = verKeyOf(v);
            const active = k === cgSelectedVersionKey;
            const txt = currentImageType === 'community'
              ? `${v.version}${v.cuda_v ? ` · CUDA ${v.cuda_v}` : ''}`
              : `v${v.image_version || v.id}${v.cuda_v ? ` · CUDA ${v.cuda_v}` : ''}`;
            return el('button', {
              type: 'button',
              class: active ? 'selected' : '',
              'aria-pressed': String(active),
              onclick: () => {
                cgSelectedVersionKey = active ? '' : k;
                editImageWarn.hidden = true;
                renderImageCascade();
                refreshNewForm();
              }
            }, txt);
          }));
        }
      }
      return;
    }
    if (isPriv) {
      const privList = images.filter(i => i.type === 'private');
      const picked = privList.find(i => i.uuid === selectedImageUuid) || null;
      const keepFallback = !picked && editFallbackImage && editFallbackImage.type === 'private' && selectedImageUuid === editFallbackImage.uuid;
      selectedImageUuid = picked ? picked.uuid : (keepFallback ? editFallbackImage.uuid : '');
      imagePathPill.hidden = !(picked || keepFallback);
      imagePathPill.textContent = picked ? `${tr('imgSelectedPath')}：${picked.name}` : (keepFallback ? `${tr('imgSelectedPath')}：${editFallbackImage.name}` : '');
      editImageWarn.hidden = !keepFallback;
      if (!privList.length) {
        imagePrivPicks.replaceChildren(el('div', { class: 'muted' }, tr(imagePlaceholderKey)));
      } else {
        imagePrivPicks.replaceChildren(...privList.map(img => {
          const active = img.uuid === selectedImageUuid;
          return el('button', {
            type: 'button',
            class: active ? 'selected' : '',
            'aria-pressed': String(active),
            onclick: () => {
              selectedImageUuid = active ? '' : img.uuid;
              editImageWarn.hidden = true;
              renderImageCascade();
              refreshNewForm();
            }
          }, img.name);
        }));
      }
      return;
    }
    if (!imageTree.length) {
      const keepFallback = editFallbackImage && editFallbackImage.type === 'base' && selectedImageUuid === editFallbackImage.uuid;
      imageCascadeWrap.replaceChildren(el('div', { class: 'muted' }, tr(imagePlaceholderKey)));
      imagePathPill.hidden = !keepFallback;
      imagePathPill.textContent = keepFallback ? `${tr('imgSelectedPath')}：${editFallbackImage.name}` : '';
      editImageWarn.hidden = !keepFallback;
      return;
    }
    const { levels, leaf } = imageCascadeLevels(imageTree, selectedImagePath);
    const keepFallback = !leaf && editFallbackImage && editFallbackImage.type === 'base' && selectedImageUuid === editFallbackImage.uuid;
    selectedImageUuid = leaf ? leaf.uuid : (keepFallback ? editFallbackImage.uuid : '');
    imagePathPill.hidden = !(leaf || keepFallback);
    imagePathPill.textContent = leaf ? `${tr('imgSelectedPath')}：${leaf.name}` : (keepFallback ? `${tr('imgSelectedPath')}：${editFallbackImage.name}` : '');
    editImageWarn.hidden = !keepFallback;
    imageCascadeWrap.replaceChildren(...levels.map(lvl => {
      const lblText = imgLevelLabel(lvl.depth);
      const picks = el('div', { class: 'picks', role: 'group', 'aria-label': lblText }, ...lvl.options.map(opt => {
        const active = opt.value === lvl.selected;
        return el('button', {
          type: 'button',
          class: active ? 'selected' : '',
          'aria-pressed': String(active),
          onclick: () => {
            const nextPath = selectedImagePath.slice(0, lvl.depth);
            if (!active) {
              nextPath[lvl.depth] = opt.value;
              // 若下游层级仅有一个可选项则自动补齐，减少多余点击。
              let probe = imageCascadeLevels(imageTree, nextPath);
              while (!probe.leaf) {
                const tail = probe.levels[probe.levels.length - 1];
                if (!tail || tail.selected || tail.options.length !== 1) break;
                nextPath[tail.depth] = tail.options[0].value;
                probe = imageCascadeLevels(imageTree, nextPath);
              }
            }
            selectedImagePath = nextPath;
            selectedImageUuid = '';
            editImageWarn.hidden = true;
            renderImageCascade();
            refreshNewForm();
          }
        }, opt.label);
      }));
      return el('div', { class: 'image-level-row' }, el('span', { class: 'field-label' }, lblText), picks);
    }));
  }
  function resetImages(key) {
    cancelAuto('images');
    imageQueryGeneration++; images = []; imageTree = []; selectedImagePath = []; selectedImageUuid = ''; loadedImageScopeKey = '';
    cgItems = []; cgSelectedItemUuid = ''; cgSelectedVersionKey = ''; cgLoading = false;
    imagePlaceholderKey = key;
    renderImageCascade();
  }
  async function loadRegions() {
    const account = session().account;
    const data = await api.call('/api/v1/region/list', undefined, account);
    if (account !== session().account) return;
    if (!Array.isArray(data)) throw new Error(tr('errRegionSchema'));
    regionPicker.setOptions(groupRegions(data));
    regionsLoaded = true;
  }
  async function loadRegionGpus() {
    const regions = regionPicker.get(); if (!regions.length) throw new Error(tr('errPickRegionFirst'));
    const generation = ++gpuQueryGeneration, account = session().account;
    setHint(gpuHint, 'hintLoadingGpus');
    try {
      const [regional, catalog] = await Promise.all([
        api.call('/api/v1/machine/region/gpu_type', { region_sign_list: [...new Set(regions.flatMap(r => r.signs))] }, account),
        api.call('/api/v1/machine/gpu_type', undefined, account)
      ]);
      if (generation !== gpuQueryGeneration || account !== session().account) return;
      if (!Array.isArray(regional) || !Array.isArray(catalog)) throw new Error(tr('errInvalidResponse'));
      const options = regionalGpuOptions(regional, catalog);
      gpuPicker.setOptions(options);
      if (options.length) setHint(gpuHint, 'hintGpusLoaded', { count: options.length });
      else setHint(gpuHint, 'hintGpusEmpty');
    } catch (error) {
      if (generation !== gpuQueryGeneration || account !== session().account) return;
      setHint(gpuHint, 'hintGpusFailed'); throw error;
    } finally { if (generation === gpuQueryGeneration) refreshNewForm(); }
  }
  async function loadImages() {
    const gpus = gpuPicker.get(); if (!gpus.length) throw new Error(tr('errPickGpuFirst'));
    const knownArches = new Set(gpus.filter(g => g.chip_corp && g.cpu_arch).map(g => `${g.chip_corp}/${g.cpu_arch}`));
    if (knownArches.size > 1) {
      resetImages('errMixedArch');
      refreshNewForm();
      throw new Error(tr('errMixedArch'));
    }
    const archRef = gpus.find(g => g.chip_corp && g.cpu_arch) || gpus[0];
    const generation = ++imageQueryGeneration, type = currentImageType, arch = gpuArchKey(gpus), account = session().account;
    const prevUuid = selectedImageUuid;
    if (type === 'community' || type === 'app') {
      cgLoading = true;
      renderImageCascade();
      try {
        const kw = cgKeyword.trim();
        const data = type === 'community'
          ? (kw ? await api.searchCgImages(kw, account, 1, 24) : await api.popularCgImages(account))
          : (kw ? await api.searchCgApps(kw, account, 1, 24) : await api.popularCgApps(account));
        if (generation !== imageQueryGeneration || type !== currentImageType || account !== session().account) return;
        const list = Array.isArray(data?.list) ? data.list : (Array.isArray(data) ? data : []);
        cgItems = list;
        loadedImageScopeKey = `${type}|${arch}|${kw}`;
        imagePlaceholderKey = list.length ? 'optImagePick' : 'optImageEmpty';
        if (prevUuid && list.some(it => it.uuid === prevUuid)) {
          cgSelectedItemUuid = prevUuid;
          if (!cgSelectedVersionKey) {
            const hit = list.find(it => it.uuid === prevUuid);
            const vers = (Array.isArray(hit?.version_info) ? hit.version_info : []).filter(v =>
              (!archRef.chip_corp || !v.chip_corp || v.chip_corp === archRef.chip_corp) &&
              (!archRef.cpu_arch || !v.cpu_arch || v.cpu_arch === archRef.cpu_arch));
            if (vers.length) {
              cgSelectedVersionKey = type === 'community'
                ? `${vers[0].version}|${vers[0].cuda_v || ''}`
                : `${vers[0].id}|${vers[0].image_version || ''}`;
            }
          }
        }
      } finally {
        if (generation === imageQueryGeneration) {
          cgLoading = false;
          renderImageCascade();
          refreshNewForm();
        }
      }
      return;
    }
    const body = { chip_corp: [archRef.chip_corp], cpu_arch: [archRef.cpu_arch] };
    const data = await api.call(type === 'base' ? '/api/v1/image/all' : '/api/v1/image/private/get', body, account);
    if (generation !== imageQueryGeneration || type !== currentImageType || account !== session().account) return;
    if (!Array.isArray(data)) throw new Error(tr('errImageSchema'));
    imageTree = type === 'base' ? data : [];
    images = type === 'base' ? flattenImages(data) : data.map(i => ({ type: 'private', uuid: i.image_uuid,
      name: i.name || i.image_uuid, chip_corp: i.chip_corp, cpu_arch: i.cpu_arch, cuda: i.cuda_v }));
    images = images.map(i => ({ ...i, chip_corp: i.chip_corp || gpus[0].chip_corp, cpu_arch: i.cpu_arch || gpus[0].cpu_arch }));
    loadedImageScopeKey = `${type}|${arch}`;
    imagePlaceholderKey = images.length ? 'optImagePick' : 'optImageEmpty';
    if (type === 'base') {
      const check = imageCascadeLevels(imageTree, selectedImagePath);
      if (check.leaf) selectedImageUuid = check.leaf.uuid;
      else if (prevUuid && images.some(i => i.uuid === prevUuid)) {
        const hit = images.find(i => i.uuid === prevUuid);
        selectedImagePath = hit.name.split(' / ');
        selectedImageUuid = prevUuid;
      } else if (editFallbackImage && editFallbackImage.type === 'base' && prevUuid === editFallbackImage.uuid) {
        selectedImagePath = check.levels.map(l => l.selected).filter(Boolean);
        selectedImageUuid = editFallbackImage.uuid;
      } else {
        selectedImagePath = check.levels.map(l => l.selected).filter(Boolean);
        selectedImageUuid = '';
      }
    } else if (prevUuid && images.some(i => i.uuid === prevUuid)) {
      selectedImageUuid = prevUuid;
    } else if (editFallbackImage && editFallbackImage.type === 'private' && prevUuid === editFallbackImage.uuid) {
      selectedImageUuid = editFallbackImage.uuid;
    } else {
      selectedImageUuid = '';
    }
    renderImageCascade();
    refreshNewForm();
  }
  const minimumDriverField = label('lblMinDriver', driverValue);
  const grpComputeTitle = el('span', { class: 'filter-group-title' }); bindText(grpComputeTitle, 'grpCompute');
  const grpPriceTitle = el('span', { class: 'filter-group-title' }); bindText(grpPriceTitle, 'grpPrice');
  const grpDriverTitle = el('span', { class: 'filter-group-title' }); bindText(grpDriverTitle, 'grpDriver');
  const grpDiskTitle = el('span', { class: 'filter-group-title' }); bindText(grpDiskTitle, 'grpDisk');
  const filtersFields = el('fieldset', {},
    el('div', { class: 'filter-group' },
      el('div', { class: 'filter-group-head' }, grpComputeTitle, memFormulaHint),
      el('div', { class: 'compute-grid' },
        label('lblGpuCount', gpuCount), label('lblMinMem', minMemory),
        label('lblMinCpu', minCpu), label('lblMinCpuPerGpu', minCpuPerGpu))),
    el('div', { class: 'filter-group' },
      el('div', { class: 'filter-group-head' }, grpPriceTitle, priceFormulaHint),
      el('div', { class: 'pair-grid' }, label('lblMinPrice', minGpuPrice), label('lblMaxPrice', maxGpuPrice))),
    el('div', { class: 'filter-group' },
      el('div', { class: 'filter-group-head' }, grpDriverTitle, driverHint),
      el('div', { class: 'driver-row' }, label('lblDriverFilter', driverMode), minimumDriverField), driverExact),
    el('div', { class: 'filter-group' },
      el('div', { class: 'filter-group-head' }, grpDiskTitle, diskMaxHint),
      el('div', { class: 'pair-grid' }, label('lblMinExpand', minExpand), label('lblExpand', expand))));
  const imageFields = el('fieldset', {},
    el('div', { class: 'image-top-row' },
      el('div', { class: 'image-source-group' }, imgSourceLabel, imageSourcePicks),
      imagePathPill),
    imageCascadeWrap,
    imagePrivWrap,
    imageCgWrap,
    editImageWarn);
  renderImageCascade();
  let editingTask = null, savedNewDraft = null, editSessionGen = 0;
  const startNewBtnText = el('span');
  const startNewBtnIconSlot = el('span', { class: 'btn-icon-slot', style: 'display:inline-flex;align-items:center' });
  const syncStartNewButtonLabel = () => {
    const isEdit = editingTask?.kind === 'new';
    startNewBtnIconSlot.replaceChildren(biIcon(isEdit ? 'checkLg' : 'plusLg', 13));
    startNewBtnText.textContent = tr(isEdit ? 'btnSaveTask' : 'btnCreateNew');
  };
  bindLang(syncStartNewButtonLabel);
  const startNewButton = el('button', {
    type: 'button',
    class: 'btn-with-icon primary',
    onclick: safeAction(async () => {
      const matchedImage = images.find(i => i.uuid === selectedImageUuid && i.type === currentImageType);
      const image = matchedImage || (editingTask?.kind === 'new' && editFallbackImage && selectedImageUuid === editFallbackImage.uuid && editFallbackImage.type === currentImageType ? clone(editFallbackImage) : undefined);
      const selectedGpus = gpuPicker.get();
      if (image && selectedGpus.some(g => g.chip_corp && image.chip_corp && g.chip_corp !== image.chip_corp || g.cpu_arch && image.cpu_arch && g.cpu_arch !== image.cpu_arch)) throw new Error(tr('errArchChanged'));
      const c = { gpus: selectedGpus.map(g => g.name), regions: regionPicker.get(), gpuCount: Number(gpuCount.value),
        driver: { mode: driverMode.value, value: driverMode.value === 'minimum' ? driverValue.value : driverMode.value === 'exact' ? [...exactVersions].join(',') : '' }, minExpandGb: Number(minExpand.value), expandGb: Number(expand.value), minMemoryGb: Number(minMemory.value),
        minCpuCores: Number(minCpu.value), minCpuPerGpu: Number(minCpuPerGpu.value), minGpuPriceYuan: Number(minGpuPrice.value), maxGpuPriceYuan: Number(maxGpuPrice.value), image };
      validateNew(c);
      const account = session().account; if (!account) throw new Error(tr('errLoginFirst'));
      if (editingTask?.kind === 'new') {
        const targetId = editingTask.id;
        if (editingTask.account !== account) throw new Error(tr('errAccountChanged'));
        const autoName = autoTaskName(selectedGpus, c.gpuCount, c.regions);
        const name = taskName.value.trim() || autoName || editingTask.name;
        const out = await update(s => {
          const res = updateTask(s, targetId, { name, config: c });
          appendLog(s, Date.now(), tr('logTaskEdited', { name: res.name }), 'ok', 'task', { taskId: res.id, kind: 'new', specChanged: res.specChanged });
          return res;
        });
        exitEditMode(true);
        pushBubble(tr('bubbleTaskEdited', { name: out.name }), 'ok', { skipLog: true });
        show('tasks');
        return;
      }
      const id = uid();
      const autoName = autoTaskName(selectedGpus, c.gpuCount, c.regions);
      const name = taskName.value.trim() || autoName;
      await update(s => {
        const finalName = name || tr('defaultNewTaskName', { n: s.tasks.length + 1 });
        s.tasks.push({ id, marker: `ADLH-${id}`, kind: 'new', name: finalName,
          account, config: c, status: 'idle', createdAt: Date.now(), nextAt: 0, message: tr('msgIdleReady') });
        appendLog(s, Date.now(), tr('logTaskCreated', { name: finalName, kind: tr('kindNew') }), 'ok', 'task', { taskId: id, kind: 'new', gpus: c.gpus, gpuCount: c.gpuCount, regions: c.regions.map(r => r.name), minMemoryGb: c.minMemoryGb, expandGb: c.expandGb });
      });
      pushBubble(tr('bubbleNewStarted', { suffix: name ? (currentLang === 'zh' ? `：${name}` : `: ${name}`) : '' }), 'ok');
      taskNameCustom = false;
      syncAutoTaskName();
      show('tasks');
    })
  }, startNewBtnIconSlot, startNewBtnText);
  const cancelNewEditBtn = button('btnCancelEdit', () => cancelEditTask({ returnToTasks: true }), 'btn-cancel-edit', true);
  cancelNewEditBtn.hidden = true;
  const stepCard = (num, titleKey, rightNode, ...children) => {
    const titleSpan = el('span'); bindText(titleSpan, titleKey);
    return el('section', { class: 'section new-card' },
      el('div', { class: 'new-step-head' },
        el('h3', { class: 'section-title' }, el('span', { class: 'step' }, String(num)), titleSpan),
        rightNode || null),
      ...children);
  };
  const makeRevealStep = cardNode => {
    const wrap = el('div', { class: 'step-reveal', 'aria-hidden': 'true' }, el('div', { class: 'step-reveal-inner' }, cardNode));
    wrap.inert = true;
    return wrap;
  };
  const regionHint = el('span', { class: 'muted' }); bindText(regionHint, 'pickerRegionTitle');
  const specTitle = el('span'); bindText(specTitle, 'secStep3');
  const step1Card = stepCard(1, 'secStep1', regionHint, regionPicker.node, editRegionWarn);
  const step2Wrap = makeRevealStep(stepCard(2, 'secStep2', gpuHint, gpuPicker.node, editGpuWarn));
  const step3Wrap = makeRevealStep(stepCard(3, 'secStep4', null, imageFields));
  const step4Card = el('section', { class: 'section new-card' },
    el('div', { class: 'new-step-head' },
      el('h3', { class: 'section-title' }, el('span', { class: 'step' }, '4'), specTitle)),
    filtersFields);
  const step4Wrap = makeRevealStep(step4Card);
  const step5Wrap = makeRevealStep(el('section', { class: 'section new-submit-card' }, taskName, cancelNewEditBtn, startNewButton));
  const stepState = { s2: false, s3: false, s4: false };
  const setStepOpen = (wrap, open, shouldScroll = false) => {
    if (wrap.classList.contains('revealed') === open) return;
    wrap.classList.toggle('revealed', open);
    wrap.setAttribute('aria-hidden', String(!open));
    wrap.inert = !open;
    if (open && shouldScroll) {
      setTimeout(() => {
        if (wrap.classList.contains('revealed')) wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 150);
    }
  };
  function refreshNewForm() {
    const hasRegion = regionPicker.get().length > 0;
    const hasGpu = hasRegion && gpuPicker.get().length > 0;
    const hasImage = hasGpu && Boolean(selectedImageUuid);
    filtersFields.disabled = !hasGpu; imageFields.disabled = !hasGpu;
    minimumDriverField.hidden = driverMode.value !== 'minimum'; driverExact.hidden = driverMode.value !== 'exact';
    driverValue.disabled = driverMode.value !== 'minimum' || !driverVersions.length;
    startNewButton.disabled = !hasImage;
    syncAutoTaskName();
    const opened2 = hasRegion && !stepState.s2;
    const opened3 = hasGpu && !stepState.s3;
    const opened4 = hasImage && !stepState.s4;
    stepState.s2 = hasRegion;
    stepState.s3 = hasGpu;
    stepState.s4 = hasImage;
    setStepOpen(step2Wrap, hasRegion, opened2 && !opened3);
    setStepOpen(step3Wrap, hasGpu, opened3 && !opened4);
    setStepOpen(step4Wrap, hasImage, opened4);
    setStepOpen(step5Wrap, hasImage, false);
  }
  driverMode.addEventListener('change', refreshNewForm);
  views.new.append(el('div', { class: 'new-flow' }, step1Card, step2Wrap, step3Wrap, step4Wrap, step5Wrap));
  refreshNewForm();

  // 克隆目标与新实例使用相同筛选结构；地区和镜像固定由源实例提供。
  function createCloneFilterEditor(autoPrefix, getSources, isVisible) {
    const wrap = el('div', { class: 'clone-filter-editor' });
    let scopeKey = '', scopeGeneration = 0, driverGeneration = 0, regions = [], scopeReady = false;
    let regionNames = '', commonCount = 1, preservedFilters = null;
    const scopeHint = el('p', { class: 'muted' }); bindHint(scopeHint, 'hintCloneSelectSource');
    const driverHint = el('p', { class: 'muted' }); bindHint(driverHint, 'hintCloneDriverWait');
    const missingGpuWarn = el('div', { class: 'edit-warn-note', hidden: true }); bindText(missingGpuWarn, 'editMissingGpuWarn');
    const countInput = input('number', 1, { min: 1, step: 1 });
    const memoryInput = input('number', 0, { min: 0, step: 'any' });
    const minExpandInput = input('number', 0, { min: 0, step: 1 });
    const expandInput = input('number', 0, { min: 0, step: 1 });
    const drvMode = el('select', {}, driverModeOpt('any'), driverModeOpt('minimum'), driverModeOpt('exact'));
    let driverPlaceholderKey = 'optSelectGpuAutoLoad';
    const drvMinimum = el('select', {}, el('option', { value: '' }));
    bindLang(() => { const opt = drvMinimum.querySelector('option[value=""]'); if (opt) opt.textContent = tr(driverPlaceholderKey); });
    const drvExact = el('div', { class: 'driver-choices', hidden: true });
    const drvExactSet = new Set();
    const minField = label('lblCloneMinDriver', drvMinimum);
    const updateDrvMode = () => {
      minField.hidden = drvMode.value !== 'minimum';
      drvExact.hidden = drvMode.value !== 'exact';
    };
    drvMode.addEventListener('change', updateDrvMode);
    const gpuPick = orderedPicker('pickerCloneGpuTitle', () => {
      driverGeneration++; cancelAuto(`${autoPrefix}-drivers`);
      if (!gpuPick.get().length) {
        drvExactSet.clear();
        driverPlaceholderKey = 'optSelectGpuAutoLoad';
        drvMinimum.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)));
        drvExact.replaceChildren();
        setHint(driverHint, 'hintCloneDriverWait');
        return;
      }
      setHint(driverHint, 'hintCloneDriverLoading');
      autoLoad(`${autoPrefix}-drivers`, loadDrv);
    });
    bindLang(() => {
      if (scopeReady && regionNames) {
        setHint(scopeHint, 'hintCloneGpusLoaded', { regions: regionNames, extra: tr(commonCount > 1 ? 'hintCloneGpusMulti' : 'hintCloneGpusSingle') });
      }
    });
    const renderExact = versions => {
      drvExact.replaceChildren(...versions.map(v => el('label', { class: 'check' },
        input('checkbox', '', { checked: drvExactSet.has(v), onchange: e => { if (e.target.checked) drvExactSet.add(v); else drvExactSet.delete(v); } }), v)));
    };
    async function loadDrv() {
      const gpus = gpuPick.get().map(g => g.name); if (!gpus.length || !scopeReady) return;
      const generation = ++driverGeneration, account = session().account;
      const rows = await api.machines({ gpus, regions, gpuCount: 1 }, account, true);
      if (generation !== driverGeneration || account !== session().account) return;
      const prevMin = drvMinimum.value;
      const prevExact = new Set(drvExactSet);
      const merged = new Set(availableDrivers(rows.filter(r => gpus.includes(r.gpu_name) && regions.some(region => region.signs.includes(r.region_sign)))));
      if (preservedFilters?.driver?.mode === 'minimum' && preservedFilters.driver.value) merged.add(preservedFilters.driver.value);
      if (preservedFilters?.driver?.mode === 'exact') {
        for (const v of String(preservedFilters.driver.value || '').split(/[,，\s]+/).filter(Boolean)) merged.add(v);
      }
      const versions = [...merged].sort((a, b) => compareVersion(b, a) ?? String(b).localeCompare(String(a)));
      drvExactSet.clear();
      for (const v of versions) if (prevExact.has(v)) drvExactSet.add(v);
      driverPlaceholderKey = versions.length ? 'optPickMinDriver' : 'optNoDrivers';
      drvMinimum.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)), ...versions.map(v => el('option', { value: v }, v)));
      if (prevMin && versions.includes(prevMin)) drvMinimum.value = prevMin;
      renderExact(versions);
      if (versions.length) setHint(driverHint, 'hintCloneDriverLoaded', { count: versions.length });
      else setHint(driverHint, 'hintCloneDriverEmpty');
    }
    async function loadGpus(seedFilters = null) {
      const generation = scopeGeneration, account = session().account, sources = getSources();
      if (!sources.length || !isVisible()) return false;
      const regionData = await api.regions(account);
      if (generation !== scopeGeneration || account !== session().account) return false;
      const allRegions = groupRegions(Array.isArray(regionData) ? regionData : []);
      const selected = sources.map(source => allRegions.find(r => r.signs.includes(source.region_sign)));
      if (selected.some(r => !r)) throw new Error(tr('errCloneRegionUnknown'));
      const uniqueRegions = [...new Map(selected.map(r => [r.id, r])).values()];
      const [catalog, ...regional] = await Promise.all([api.call('/api/v1/machine/gpu_type', undefined, account),
        ...uniqueRegions.map(r => api.call('/api/v1/machine/region/gpu_type', { region_sign_list: r.signs }, account))]);
      if (generation !== scopeGeneration || account !== session().account) return false;
      if (!Array.isArray(catalog) || !regional.every(Array.isArray)) throw new Error(tr('errInvalidResponse'));
      const common = regional.map(rows => new Set(regionalGpuOptions(rows, catalog).map(g => g.id)));
      regions = uniqueRegions; scopeReady = true;
      commonCount = common.length;
      regionNames = uniqueRegions.map(r => r.name).join(currentLang === 'zh' ? '、' : ', ');
      const opts = catalog.filter(g => common.every(set => set.has(g.gpu_name))).map(g => ({ ...g, id: g.gpu_name, name: g.gpu_name }));
      if (seedFilters && Array.isArray(seedFilters.gpus) && seedFilters.gpus.length) {
        const optMap = new Map(opts.map(o => [o.id, o]));
        const selectedGpus = [];
        let missing = false;
        for (const name of seedFilters.gpus) {
          if (optMap.has(name)) selectedGpus.push(optMap.get(name));
          else {
            missing = true;
            const fallback = { id: name, name, gpu_name: name };
            opts.push(fallback);
            optMap.set(name, fallback);
            selectedGpus.push(fallback);
          }
        }
        missingGpuWarn.hidden = !missing;
        gpuPick.setState(opts, selectedGpus);
        if (selectedGpus.length) {
          setHint(driverHint, 'hintCloneDriverLoading');
          await loadDrv();
        }
      } else {
        missingGpuWarn.hidden = true;
        gpuPick.setOptions(opts);
      }
      setHint(scopeHint, 'hintCloneGpusLoaded', { regions: regionNames, extra: tr(common.length > 1 ? 'hintCloneGpusMulti' : 'hintCloneGpusSingle') });
      return true;
    }
    function applyFilterValues(filters) {
      preservedFilters = filters ? clone(filters) : null;
      const f = filters || {};
      countInput.value = String(f.gpuCount || 1);
      memoryInput.value = String(f.minMemoryGb || 0);
      minExpandInput.value = String(f.minExpandGb || 0);
      expandInput.value = String(f.expandGb || 0);
      drvMode.value = f.driver?.mode || 'any';
      drvExactSet.clear();
      if (drvMode.value === 'minimum' && f.driver?.value) {
        drvMinimum.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)), el('option', { value: f.driver.value }, f.driver.value));
        drvMinimum.value = f.driver.value;
      } else if (drvMode.value === 'exact' && f.driver?.value) {
        const parts = String(f.driver.value).split(/[,，\s]+/).filter(Boolean);
        for (const v of parts) drvExactSet.add(v);
        renderExact(parts);
      } else {
        drvMinimum.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)));
        drvMinimum.value = '';
        drvExact.replaceChildren();
      }
      updateDrvMode();
    }
    function refresh() {
      const visible = isVisible();
      wrap.hidden = !visible;
      const rows = getSources();
      const key = !visible ? '' : `${session().account}|${rows.map(r => `${r.uuid}:${r.region_sign}`).sort().join('|')}`;
      if (key === scopeKey) return;
      scopeKey = key; scopeGeneration++; scopeReady = false;
      cancelAuto(`${autoPrefix}-gpus`);
      if (!visible || !rows.length) {
        regionNames = ''; gpuPick.setOptions([]); regions = []; missingGpuWarn.hidden = true;
        setHint(scopeHint, 'hintCloneSelectSource');
        return;
      }
      setHint(scopeHint, 'hintCloneLoadingGpus');
      autoLoad(`${autoPrefix}-gpus`, () => loadGpus());
    }
    function readFilters() {
      if (!scopeReady) throw new Error(tr('errCloneNotReady'));
      const c = { gpus: gpuPick.get().map(g => g.name), gpuCount: Number(countInput.value),
        driver: { mode: drvMode.value, value: drvMode.value === 'minimum' ? drvMinimum.value : drvMode.value === 'exact' ? [...drvExactSet].join(',') : '' },
        minExpandGb: Number(minExpandInput.value), expandGb: Number(expandInput.value), minMemoryGb: Number(memoryInput.value) };
      validateNew({ ...c, regions, image: { uuid: 'source-instance' } }); return c;
    }
    function resetScope() {
      scopeKey = ''; scopeGeneration++; driverGeneration++; scopeReady = false;
      regions = []; regionNames = ''; preservedFilters = null; missingGpuWarn.hidden = true;
      cancelAuto(`${autoPrefix}-gpus`); cancelAuto(`${autoPrefix}-drivers`);
      gpuPick.setState([], []);
      applyFilterValues(null);
      setHint(scopeHint, 'hintCloneSelectSource');
      setHint(driverHint, 'hintCloneDriverWait');
    }
    const memHint = el('p', { class: 'muted' }); bindText(memHint, 'hintCloneMem');
    const diskHint = el('p', { class: 'muted' }); bindText(diskHint, 'hintCloneDisk');
    wrap.append(section(null, 'secCloneFilter', 'descCloneFilter',
      scopeHint, gpuPick.node, missingGpuWarn,
      el('div', { class: 'grid' }, label('lblCloneGpuCount', countInput), label('lblCloneMinMem', memoryInput)),
      memHint, label('lblCloneDriverFilter', drvMode),
      driverHint, minField, drvExact,
      el('div', { class: 'grid' }, label('lblCloneMinExpand', minExpandInput), label('lblCloneExpand', expandInput)),
      diskHint));
    updateDrvMode();
    return { node: wrap, refresh, loadGpus, applyFilterValues, readFilters, resetScope, isReady: () => scopeReady };
  }

  // 任务编辑模式（复用创建新实例表单，克隆与开机任务使用专用编辑视图）。
  const editOtherName = input('text', '');
  bindLang(() => { editOtherName.placeholder = tr('phTaskName'); });
  const editOtherUuid = el('div', { class: 'spec-val mono' });
  const editOtherSub = el('div', { class: 'spec-sub' });
  const editCloneModePicks = el('div', { class: 'picks', role: 'radiogroup' });
  const editCloneNotice = el('div', { class: 'edit-warn-note', hidden: true });
  let editCloneUseCustom = false, editCloneSourceList = [], editCloneSourceLoaded = false;
  const editCloneFilterEditor = createCloneFilterEditor('edit-clone', () => editCloneSourceList, () => editingTask?.kind === 'clone' && editCloneUseCustom);
  const editOtherTitle = el('span');
  const editOtherDesc = el('p', { class: 'muted' });
  const editOtherUuidLabel = el('span', { class: 'field-label' });
  const editCloneModeRow = el('div', { hidden: true }, editCloneModePicks);
  const editCloneSectionWrap = el('div', { hidden: true }, editCloneNotice, editCloneFilterEditor.node);
  const editOtherSec = el('section', { class: 'section' },
    el('h3', { class: 'section-title' }, biIcon('pencilSquare', 14), editOtherTitle),
    editOtherDesc,
    label('lblTaskName', editOtherName),
    el('div', { class: 'edit-readonly-box' }, editOtherUuidLabel, editOtherUuid, editOtherSub),
    editCloneModeRow,
    editCloneSectionWrap);
  const renderEditCloneModePills = () => {
    editCloneModePicks.replaceChildren(...[[false, 'editCloneKeepOpt'], [true, 'editCloneCustomOpt']].map(([custom, key]) => {
      const selected = editCloneUseCustom === custom;
      return el('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': String(selected),
        class: selected ? 'selected' : '',
        onclick: () => {
          editCloneUseCustom = custom;
          renderEditCloneModePills();
          editCloneFilterEditor.node.hidden = !(editingTask?.kind === 'clone' && editCloneUseCustom);
          if (custom && editingTask?.kind === 'clone' && editCloneSourceList.length && !editCloneFilterEditor.isReady()) {
            void editCloneFilterEditor.loadGpus(editingTask.targetFilters || null).catch(err => notice(err.message, 'error'));
          }
        }
      }, tr(key));
    }));
  };
  const syncEditOtherLang = () => {
    if (!editingTask || editingTask.kind === 'new') return;
    const isClone = editingTask.kind === 'clone';
    editOtherTitle.textContent = tr(isClone ? 'editCloneSecTitle' : 'editExistingSecTitle');
    editOtherDesc.textContent = tr(isClone ? 'editCloneDesc' : 'editExistingDesc');
    editOtherUuidLabel.textContent = tr(isClone ? 'specCloneSrc' : 'specTargetInst');
    editOtherSub.textContent = tr(isClone ? 'specCloneHint' : 'specExistingHint');
    editCloneModePicks.setAttribute('aria-label', tr('specCloneTarget'));
    renderEditCloneModePills();
  };
  bindLang(syncEditOtherLang);
  const editOtherCancelBtn = button('btnCancelEdit', () => cancelEditTask({ returnToTasks: true }), 'btn-cancel-edit', true);
  const editOtherSaveBtn = iconButton('btnSaveTask', 'checkLg', safeAction(async () => {
    if (!editingTask || editingTask.kind === 'new') return;
    const account = session().account;
    if (!account) throw new Error(tr('errLoginFirst'));
    if (editingTask.account !== account) throw new Error(tr('errAccountChanged'));
    const nextName = editOtherName.value.trim();
    if (!nextName) throw new Error(tr('errValidateTaskName'));
    const patch = { name: nextName };
    if (editingTask.kind === 'clone') {
      if (!editCloneUseCustom) patch.targetFilters = null;
      else if (editCloneFilterEditor.isReady()) patch.targetFilters = editCloneFilterEditor.readFilters();
      else if (editingTask.targetFilters) patch.targetFilters = clone(editingTask.targetFilters);
      else throw new Error(tr('errCloneNotReady'));
    }
    const targetId = editingTask.id;
    const out = await update(s => {
      const res = updateTask(s, targetId, patch);
      appendLog(s, Date.now(), tr('logTaskEdited', { name: res.name }), 'ok', 'task', { taskId: res.id, kind: res.kind, specChanged: res.specChanged });
      return res;
    });
    exitEditMode(true);
    pushBubble(tr('bubbleTaskEdited', { name: out.name }), 'ok', { skipLog: true });
    show('tasks');
  }), 'primary', true, 13);
  editOtherView.append(el('div', { class: 'edit-other-flow' },
    editOtherSec,
    el('section', { class: 'section new-submit-card' }, el('span', { class: 'muted', style: 'flex:1' }), editOtherCancelBtn, editOtherSaveBtn)));

  const renderEditBanner = () => {
    if (!editingTask) { editBannerHost.replaceChildren(); editBannerHost.hidden = true; return; }
    const kindKey = editingTask.kind === 'clone' ? 'kindClone' : editingTask.kind === 'new' ? 'kindNew' : 'kindExisting';
    const fullId = String(editingTask.id || editingTask.marker || '').replace(/^ADLH-/, '');
    const head = el('div', { class: 'edit-banner-head' },
      biIcon('pencilSquare', 13),
      el('span', { class: 'edit-banner-title' }, tr('editBannerTitle', { name: editingTask.name })),
      el('span', { class: 'kind-tag' }, tr(kindKey)),
      el('span', { class: 'task-id-chip', title: fullId }, `#${fullId.slice(0, 8)}`));
    const info = el('div', { class: 'edit-banner-info' }, head,
      ...(editingTask.status === 'success' ? [el('div', { class: 'edit-banner-hint' }, tr('editBannerSuccessHint'))] : []));
    editBannerHost.replaceChildren(info, button('btnCancelEdit', () => cancelEditTask({ returnToTasks: true }), '', true));
    editBannerHost.hidden = false;
  };
  bindLang(renderEditBanner);

  function snapshotNewDraft() {
    return {
      regionsSelected: regionPicker.get(),
      regionsOptions: regionPicker.getOptions(),
      gpusSelected: gpuPicker.get(),
      gpusOptions: gpuPicker.getOptions(),
      gpuHint: hintState.get(gpuHint) ? { ...hintState.get(gpuHint) } : null,
      driverHint: hintState.get(driverHint) ? { ...hintState.get(driverHint) } : null,
      currentImageType,
      images: clone(images),
      imageTree: clone(imageTree),
      selectedImagePath: [...selectedImagePath],
      selectedImageUuid,
      cgItems: clone(cgItems),
      cgKeyword,
      cgSelectedItemUuid,
      cgSelectedVersionKey,
      loadedImageScopeKey,
      imagePlaceholderKey,
      specHostRows: clone(specHostRows),
      specLoaded,
      driverVersions: [...driverVersions],
      driverPlaceholderKey,
      driverMode: driverMode.value,
      driverValue: driverValue.value,
      exactVersions: [...exactVersions],
      gpuCount: gpuCount.value,
      minMemory: minMemory.value,
      minCpu: minCpu.value,
      minCpuPerGpu: minCpuPerGpu.value,
      minGpuPrice: minGpuPrice.value,
      maxGpuPrice: maxGpuPrice.value,
      minExpand: minExpand.value,
      expand: expand.value,
      taskName: taskName.value,
      taskNameCustom,
      stepState: { ...stepState }
    };
  }
  function restoreNewDraft(d) {
    if (!d) return;
    cancelAuto('gpus'); cancelAuto('images'); cancelAuto('drivers');
    gpuQueryGeneration++; imageQueryGeneration++; driverQueryGeneration++;
    regionPicker.setState(d.regionsOptions, d.regionsSelected);
    gpuPicker.setState(d.gpusOptions, d.gpusSelected);
    if (d.gpuHint) setHint(gpuHint, d.gpuHint.key, d.gpuHint.vars);
    currentImageType = d.currentImageType;
    images = d.images;
    imageTree = d.imageTree;
    selectedImagePath = d.selectedImagePath;
    selectedImageUuid = d.selectedImageUuid;
    cgItems = d.cgItems || [];
    cgKeyword = d.cgKeyword || '';
    cgSearchInput.value = cgKeyword;
    cgSelectedItemUuid = d.cgSelectedItemUuid || '';
    cgSelectedVersionKey = d.cgSelectedVersionKey || '';
    loadedImageScopeKey = d.loadedImageScopeKey;
    imagePlaceholderKey = d.imagePlaceholderKey;
    specHostRows = d.specHostRows;
    specLoaded = d.specLoaded;
    specLoading = false;
    driverVersions = d.driverVersions;
    driverPlaceholderKey = d.driverPlaceholderKey;
    driverMode.value = d.driverMode;
    driverValue.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)), ...driverVersions.map(v => el('option', { value: v }, v)));
    driverValue.value = d.driverValue && driverVersions.includes(d.driverValue) ? d.driverValue : '';
    exactVersions.clear();
    for (const v of d.exactVersions) exactVersions.add(v);
    renderDriverOptions();
    if (d.driverHint) setHint(driverHint, d.driverHint.key, d.driverHint.vars);
    syncCreateSpecOptions();
    gpuCount.value = [...gpuCount.options].some(o => o.value === d.gpuCount) ? d.gpuCount : (gpuCount.options[0]?.value || '1');
    syncCreateSpecOptions();
    minMemory.value = d.minMemory;
    minCpu.value = d.minCpu;
    minCpuPerGpu.value = d.minCpuPerGpu;
    minGpuPrice.value = d.minGpuPrice;
    maxGpuPrice.value = d.maxGpuPrice;
    minExpand.value = d.minExpand;
    expand.value = d.expand;
    taskName.value = d.taskName;
    taskNameCustom = d.taskNameCustom;
    editRegionWarn.hidden = true;
    editGpuWarn.hidden = true;
    editImageWarn.hidden = true;
    renderImageCascade();
    stepState.s2 = false; stepState.s3 = false; stepState.s4 = false;
    refreshNewForm();
  }
  function exitEditMode(restoreDraft = true) {
    editSessionGen++;
    const prevKind = editingTask?.kind || '';
    editingTask = null;
    editPreservedNew = null;
    editFallbackImage = null;
    editRegionWarn.hidden = true;
    editGpuWarn.hidden = true;
    editImageWarn.hidden = true;
    editCloneNotice.hidden = true;
    editCloneSourceList = [];
    editCloneSourceLoaded = false;
    editCloneFilterEditor.resetScope();
    cancelNewEditBtn.hidden = true;
    syncStartNewButtonLabel();
    renderEditBanner();
    if (prevKind === 'new' && restoreDraft && savedNewDraft) {
      const draft = savedNewDraft;
      savedNewDraft = null;
      restoreNewDraft(draft);
    } else if (prevKind === 'new' && !restoreDraft) {
      savedNewDraft = null;
    }
    createBar.hidden = false;
    editOtherView.hidden = true;
    createSubViews.new.hidden = false;
    newLead.hidden = false;
  }
  cancelEditTask = (opts = { returnToTasks: true }) => {
    if (!editingTask) return;
    exitEditMode(true);
    if (opts?.returnToTasks) show('tasks');
  };
  getEditingTaskKind = () => editingTask?.kind || '';
  syncEditTaskState = state => {
    if (!editingTask) return;
    const live = state.tasks.find(x => x.id === editingTask.id);
    if (!live || live.account !== session().account || !canEditTask(live)) {
      exitEditMode(true);
      pushBubble(tr('bubbleEditAborted'), 'warn');
      if (activeTab === 'create') show('tasks');
    }
  };

  async function hydrateNewEdit(task, myGen) {
    const c = task.config || {};
    const account = session().account;
    cancelAuto('gpus'); cancelAuto('images'); cancelAuto('drivers');
    gpuQueryGeneration++; imageQueryGeneration++; driverQueryGeneration++;
    const exactList = c.driver?.mode === 'exact' ? String(c.driver.value || '').split(/[,，\s]+/).filter(Boolean) : [];
    editPreservedNew = {
      gpuCount: Number(c.gpuCount) || 1,
      minMemoryGb: Number(c.minMemoryGb) || 0,
      minCpuCores: Number(c.minCpuCores) || 0,
      minCpuPerGpu: Number(c.minCpuPerGpu) || 0,
      minGpuPriceYuan: Number(c.minGpuPriceYuan) || 0,
      maxGpuPriceYuan: Number(c.maxGpuPriceYuan) || 0,
      driverMode: c.driver?.mode || 'any',
      driverValue: c.driver?.mode === 'minimum' ? String(c.driver.value || '') : '',
      exactVersions: exactList,
      image: c.image ? clone(c.image) : null
    };
    editFallbackImage = c.image ? clone(c.image) : null;
    editRegionWarn.hidden = true;
    editGpuWarn.hidden = true;
    editImageWarn.hidden = true;
    specHostRows = []; specLoaded = false; specLoading = false;
    currentImageType = ['private', 'community', 'app'].includes(c.image?.type) ? c.image.type : 'base';
    images = []; imageTree = []; selectedImagePath = []; selectedImageUuid = c.image?.uuid || '';
    cgItems = []; cgKeyword = ''; cgSearchInput.value = ''; cgSelectedItemUuid = (currentImageType === 'community' || currentImageType === 'app') ? (c.image?.uuid || '') : '';
    cgSelectedVersionKey = currentImageType === 'community'
      ? (c.image?.version ? `${c.image.version}|${c.image.cuda || ''}` : '')
      : currentImageType === 'app'
        ? (c.image?.version_id ? `${c.image.version_id}|${c.image.version || ''}` : '')
        : '';
    loadedImageScopeKey = ''; imagePlaceholderKey = 'optImageLoading';
    driverVersions = exactList.length ? [...exactList] : (editPreservedNew.driverValue ? [editPreservedNew.driverValue] : []);
    driverMode.value = editPreservedNew.driverMode;
    exactVersions.clear();
    for (const v of exactList) exactVersions.add(v);
    driverValue.replaceChildren(el('option', { value: '' }, tr('optWaitDrivers')), ...driverVersions.map(v => el('option', { value: v }, v)));
    driverValue.value = editPreservedNew.driverValue || '';
    renderDriverOptions();
    minExpand.value = String(c.minExpandGb ?? 0);
    expand.value = String(c.expandGb ?? 0);
    taskNameCustom = true;
    taskName.value = task.name || '';
    // 先把已保存地区与 GPU 填入选择器，再异步刷新完整目录与实时筛选档位。
    const savedRegions = Array.isArray(c.regions) ? clone(c.regions) : [];
    const savedGpus = (Array.isArray(c.gpus) ? c.gpus : []).map(name => ({
      id: name, name, gpu_name: name, chip_corp: c.image?.chip_corp, cpu_arch: c.image?.cpu_arch
    }));
    regionPicker.setState(savedRegions, savedRegions);
    gpuPicker.setState(savedGpus, savedGpus);
    renderImageCascade();
    syncCreateSpecOptions();
    gpuCount.value = String(editPreservedNew.gpuCount);
    syncCreateSpecOptions();
    if (editPreservedNew.minMemoryGb > 0) minMemory.value = String(editPreservedNew.minMemoryGb);
    if (editPreservedNew.minCpuCores > 0) minCpu.value = String(editPreservedNew.minCpuCores);
    if (editPreservedNew.minCpuPerGpu > 0) minCpuPerGpu.value = String(editPreservedNew.minCpuPerGpu);
    if (editPreservedNew.minGpuPriceYuan > 0) minGpuPrice.value = String(editPreservedNew.minGpuPriceYuan);
    if (editPreservedNew.maxGpuPriceYuan > 0) maxGpuPrice.value = String(editPreservedNew.maxGpuPriceYuan);
    cancelNewEditBtn.hidden = false;
    syncStartNewButtonLabel();
    refreshNewForm();

    try {
      const regionData = await api.call('/api/v1/region/list', undefined, account);
      if (myGen !== editSessionGen || account !== session().account) return;
      if (Array.isArray(regionData)) {
        const grouped = groupRegions(regionData);
        regionsLoaded = true;
        const nextSelected = [];
        let missingRegion = false;
        for (const sr of savedRegions) {
          const hit = grouped.find(g => g.id === sr.id) || grouped.find(g => g.signs.some(sg => sr.signs?.includes(sg)));
          if (hit) nextSelected.push(hit);
          else { missingRegion = true; grouped.push(sr); nextSelected.push(sr); }
        }
        editRegionWarn.hidden = !missingRegion;
        regionPicker.setState(grouped, nextSelected);
      }
    } catch (error) {
      if (myGen !== editSessionGen) return;
      notice(error.message, 'error');
    }

    const activeRegions = regionPicker.get();
    if (activeRegions.length) {
      try {
        setHint(gpuHint, 'hintLoadingGpus');
        const [regional, catalog] = await Promise.all([
          api.call('/api/v1/machine/region/gpu_type', { region_sign_list: [...new Set(activeRegions.flatMap(r => r.signs))] }, account),
          api.call('/api/v1/machine/gpu_type', undefined, account)
        ]);
        if (myGen !== editSessionGen || account !== session().account) return;
        if (Array.isArray(regional) && Array.isArray(catalog)) {
          const opts = regionalGpuOptions(regional, catalog);
          const optMap = new Map(opts.map(o => [o.id, o]));
          const nextGpus = [];
          let missingGpu = false;
          for (const sg of savedGpus) {
            if (optMap.has(sg.id)) nextGpus.push(optMap.get(sg.id));
            else { missingGpu = true; opts.push(sg); optMap.set(sg.id, sg); nextGpus.push(sg); }
          }
          editGpuWarn.hidden = !missingGpu;
          gpuPicker.setState(opts, nextGpus);
          setHint(gpuHint, opts.length ? 'hintGpusLoaded' : 'hintGpusEmpty', { count: opts.length });
        }
      } catch (error) {
        if (myGen !== editSessionGen) return;
        setHint(gpuHint, 'hintGpusFailed');
        notice(error.message, 'error');
      }
    }

    if (gpuPicker.get().length) {
      await Promise.all([
        loadImages().catch(err => { if (myGen === editSessionGen) notice(err.message, 'error'); }),
        loadDrivers().catch(err => { if (myGen === editSessionGen) notice(err.message, 'error'); })
      ]);
      if (myGen !== editSessionGen) return;
      if (editPreservedNew?.minMemoryGb > 0) minMemory.value = String(editPreservedNew.minMemoryGb);
      if (editPreservedNew?.minCpuCores > 0) minCpu.value = String(editPreservedNew.minCpuCores);
      if (editPreservedNew?.minCpuPerGpu > 0) minCpuPerGpu.value = String(editPreservedNew.minCpuPerGpu);
      if (editPreservedNew?.minGpuPriceYuan > 0) minGpuPrice.value = String(editPreservedNew.minGpuPriceYuan);
      if (editPreservedNew?.maxGpuPriceYuan > 0) maxGpuPrice.value = String(editPreservedNew.maxGpuPriceYuan);
      refreshNewForm();
    }
  }

  async function hydrateCloneEdit(task, myGen) {
    const account = session().account;
    editCloneSourceList = [];
    editCloneSourceLoaded = false;
    editCloneUseCustom = Boolean(task.targetFilters);
    editCloneModeRow.hidden = false;
    editCloneSectionWrap.hidden = false;
    editCloneNotice.hidden = false;
    editCloneNotice.textContent = tr('editCloneSourceLoading');
    editCloneFilterEditor.resetScope();
    editCloneFilterEditor.applyFilterValues(task.targetFilters || null);
    editCloneFilterEditor.node.hidden = !editCloneUseCustom;
    renderEditCloneModePills();
    try {
      const rows = await api.instances(account);
      if (myGen !== editSessionGen || account !== session().account) return;
      editCloneSourceLoaded = true;
      const src = rows.find(r => r.uuid === task.sourceUuid);
      if (!src) {
        editCloneNotice.hidden = false;
        editCloneNotice.textContent = tr('editCloneSourceMissing');
        return;
      }
      editCloneSourceList = [src];
      editCloneNotice.hidden = true;
      if (editCloneUseCustom) {
        await editCloneFilterEditor.loadGpus(task.targetFilters);
      }
    } catch (error) {
      if (myGen !== editSessionGen) return;
      editCloneSourceLoaded = true;
      editCloneNotice.hidden = false;
      editCloneNotice.textContent = tr('editTargetSpecNotice');
      notice(error.message, 'error');
    }
  }

  startEditTask = async task => {
    if (!task) return;
    if (!canEditTask(task)) throw new Error(tr(active(task) ? 'errEditRunning' : 'errEditIntent'));
    if (task.account !== session().account) throw new Error(tr('errAccountChanged'));
    const myGen = ++editSessionGen;
    if (!editingTask || editingTask.kind !== 'new') {
      if (task.kind === 'new') savedNewDraft = snapshotNewDraft();
    }
    editingTask = clone(task);
    renderEditBanner();
    syncStartNewButtonLabel();
    if (task.kind === 'new') {
      show('create');
      await hydrateNewEdit(editingTask, myGen);
    } else {
      editOtherName.value = task.name || '';
      editOtherUuid.textContent = task.kind === 'clone' ? task.sourceUuid : task.instanceUuid;
      const isClone = task.kind === 'clone';
      editCloneModeRow.hidden = !isClone;
      editCloneSectionWrap.hidden = !isClone;
      editCloneNotice.hidden = true;
      syncEditOtherLang();
      show('create');
      if (isClone) await hydrateCloneEdit(editingTask, myGen);
    }
  };
  prefillCreateFromRanking = async ({ gpuName, gpuNames, regionName, regionSign } = {}) => {
    const account = session().account;
    if (!account) {
      show('profile');
      pushBubble(tr('errLoginFirst'), 'warn', { skipLog: true });
      return;
    }
    if (editingTask) exitEditMode(true);
    show('create');
    try {
      if (!regionsLoaded) await loadRegions();
      const opts = regionPicker.getOptions();
      const reg = opts.find(r => regionSign && r.signs?.includes(regionSign)) || opts.find(r => r.name === regionName);
      if (!reg) {
        notice(tr('errRegionSchema'), 'warn');
        return;
      }
      regionPicker.setState(opts, [reg]);
      resetDrivers();
      resetImages('optImageLoading');
      await loadRegionGpus();
      const gpuOpts = gpuPicker.getOptions();
      const norm = v => String(v || '').trim().toLowerCase();
      const candidates = (Array.isArray(gpuNames) && gpuNames.length ? gpuNames : [gpuName]).filter(Boolean);
      const gpu = candidates.map(name => gpuOpts.find(g => g.name === name)).find(Boolean)
        || candidates.map(name => gpuOpts.find(g => norm(g.name) === norm(name))).find(Boolean);
      if (!gpu) {
        refreshNewForm();
        return;
      }
      gpuPicker.setState(gpuOpts, [gpu]);
      taskNameCustom = false;
      refreshNewForm();
      await Promise.all([
        loadImages().catch(() => {}),
        loadDrivers().catch(() => {})
      ]);
      refreshNewForm();
      pushBubble(tr('rankGoCreateLoaded', { gpu: gpu.name, region: reg.name }), 'ok', { skipLog: true });
      setTimeout(() => step3Wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 180);
    } catch (error) {
      notice(error?.message || String(error), 'error');
    }
  };
