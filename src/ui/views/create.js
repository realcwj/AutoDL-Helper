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
  let regionsLoaded = false, instancesGeneration = 0, loadedInstances = null;
  const instanceList = el('div'), selectedInstances = new Map();
  function renderInstanceRows() {
    if (!loadedInstances) return;
    instanceList.replaceChildren();
    for (const r of loadedInstances) {
      const cb = input('checkbox', '', { checked: selectedInstances.has(r.uuid), onchange: () => {
        if (cb.checked) selectedInstances.set(r.uuid, r); else selectedInstances.delete(r.uuid);
        refreshCloneEditor();
      } });
      const display = instanceDisplay(r);
      instanceList.append(el('label', { class: 'check instance-option' }, cb, el('span', { class: 'instance-detail' },
        el('strong', {}, r.name || r.uuid), el('span', { class: 'instance-meta' },
          el('span', { class: `state-badge state-${display.tone}` }, display.status),
          el('span', {}, tr('instanceGpuMeta', { gpu: display.gpu, count: display.count })), display.mode ? el('span', { class: 'muted' }, display.mode) : null))));
    }
    if (!loadedInstances.length) instanceList.append(el('p', {}, tr('noInstances')));
  }
  async function loadInstances() {
    const generation = ++instancesGeneration, account = session().account;
    const rows = await api.instances(account);
    if (generation !== instancesGeneration || account !== session().account) return;
    const previouslySelected = new Set(selectedInstances.keys());
    selectedInstances.clear();
    for (const r of rows) if (previouslySelected.has(r.uuid)) selectedInstances.set(r.uuid, r);
    loadedInstances = rows;
    renderInstanceRows();
    refreshCloneEditor();
  }
  const existingModeOpt = el('option', { value: 'existing' }), cloneModeOpt = el('option', { value: 'clone' });
  bindText(existingModeOpt, 'modeExistingOpt'); bindText(cloneModeOpt, 'modeCloneOpt');
  const existingMode = el('select', {}, existingModeOpt, cloneModeOpt);
  const clonePanel = el('div', { hidden: true });
  existingMode.addEventListener('change', () => refreshCloneEditor());
  views.existing.append(section(null, 'secSelectInstances', 'descSelectInstances', instanceList),
    section(null, 'secStartExisting', 'descStartExisting',
    label('lblPowerMode', existingMode), clonePanel,
    iconButton('btnStartSelected', 'plusLg', safeAction(async () => {
      if (!selectedInstances.size) throw new Error(tr('errSelectInstance'));
      const account = session().account;
      if (!account) throw new Error(tr('errLoginFirst'));
      const rows = [...selectedInstances.values()];
      const targetFilters = existingMode.value === 'clone' ? readCloneFilters() : null;
      let added = 0;
      await update(s => { for (const r of rows) {
        if (s.tasks.some(t => t.account === account && t.status !== 'success' && t.kind === existingMode.value && (t.sourceUuid || t.instanceUuid) === r.uuid)) continue;
        const id = uid(), cloning = existingMode.value === 'clone';
        const taskObj = { id, kind: existingMode.value, name: cloning ? tr('taskClonePrefix', { name: r.name || r.uuid }) : (r.name || r.uuid), account,
          ...(cloning ? { sourceUuid: r.uuid, marker: `ADLH-${id}`, targetFilters } : { instanceUuid: r.uuid }),
          status: 'idle', createdAt: Date.now(), message: tr('msgIdleReady'), nextAt: 0 };
        s.tasks.push(taskObj);
        appendLog(s, Date.now(), tr('logTaskCreated', { name: taskObj.name, kind: tr(cloning ? 'kindClone' : 'kindExisting') }), 'ok', 'task', { taskId: id, kind: taskObj.kind, targetFilters });
        added++;
      } });
      pushBubble(added ? tr(existingMode.value === 'clone' ? 'bubbleAddedClone' : 'bubbleAddedExisting', { count: added }) : tr('bubbleAlreadyMonitored'), added ? 'ok' : 'neutral');
      show('tasks');
    }), 'primary', true, 13)));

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
    if (prev && prev !== '0' && values.some(v => String(v) === prev)) sel.value = prev;
    else sel.value = '0';
  };
  syncCreateSpecOptions = () => {
    const priceMode = currentCreatePriceMode();
    const countVal = Math.max(1, Number(gpuCount.value) || 1);
    const opts = extractSpecOptions(specHostRows, { gpuCount: countVal, priceMode });
    const prevCount = String(countVal);
    const counts = opts.gpuCounts.length ? opts.gpuCounts : [1];
    gpuCount.replaceChildren(...counts.map(n => el('option', { value: String(n) }, tr('optGpuCountUnit', { n }))));
    gpuCount.value = counts.some(n => String(n) === prevCount) ? prevCount : String(counts[0]);
    const finalCount = Number(gpuCount.value) || 1;
    const finalOpts = finalCount === countVal ? opts : extractSpecOptions(specHostRows, { gpuCount: finalCount, priceMode });
    fillSelectOptions(minMemory, finalOpts.memTotalsGb, v => tr('optMinMemGb', { n: v }));
    fillSelectOptions(minCpu, finalOpts.cpuTotals, v => tr('optMinCpuCore', { n: v }));
    fillSelectOptions(minCpuPerGpu, finalOpts.cpuPerGpu, v => tr('optMinCpuCore', { n: v }));
    const priceValues = finalOpts.priceMillis.map(m => m / 1000);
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
      driverVersions = availableDrivers(filteredRows);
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
  const imgSourceLabel = el('span', { class: 'field-label' }); bindText(imgSourceLabel, 'lblImageSource');
  const imageSourcePicks = el('div', { class: 'picks', role: 'radiogroup' });
  bindLang(() => imageSourcePicks.setAttribute('aria-label', tr('lblImageSource')));
  const imageCascadeWrap = el('div', { class: 'image-cascade' });
  const imgPrivLabel = el('span', { class: 'field-label' }); bindText(imgPrivLabel, 'lblImageUse');
  const imagePrivPicks = el('div', { class: 'picks' });
  const imagePrivWrap = el('div', { class: 'image-priv-wrap', hidden: true }, imgPrivLabel, imagePrivPicks);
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
    imageSourcePicks.replaceChildren(...[['base', 'optImageBase'], ['private', 'optImagePrivate']].map(([val, key]) => {
      const active = currentImageType === val;
      const b = el('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': String(active),
        class: active ? 'selected' : '',
        onclick: () => {
          if (currentImageType === val) return;
          currentImageType = val;
          renderImageSourcePills();
          resetImages('optImageLoading');
          refreshNewForm();
          if (gpuPicker.get().length) autoLoad('images', loadImages);
        }
      }, tr(key));
      return b;
    }));
  }
  function renderImageCascade() {
    renderImageSourcePills();
    const isBase = currentImageType === 'base';
    imageCascadeWrap.hidden = !isBase;
    imagePrivWrap.hidden = isBase;
    if (!isBase) {
      const privList = images.filter(i => i.type === 'private');
      const picked = privList.find(i => i.uuid === selectedImageUuid) || null;
      selectedImageUuid = picked ? picked.uuid : '';
      imagePathPill.hidden = !picked;
      imagePathPill.textContent = picked ? `${tr('imgSelectedPath')}：${picked.name}` : '';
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
              renderImageCascade();
              refreshNewForm();
            }
          }, img.name);
        }));
      }
      return;
    }
    if (!imageTree.length) {
      imageCascadeWrap.replaceChildren(el('div', { class: 'muted' }, tr(imagePlaceholderKey)));
      imagePathPill.hidden = true;
      return;
    }
    const { levels, leaf } = imageCascadeLevels(imageTree, selectedImagePath);
    selectedImageUuid = leaf ? leaf.uuid : '';
    imagePathPill.hidden = !leaf;
    imagePathPill.textContent = leaf ? `${tr('imgSelectedPath')}：${leaf.name}` : '';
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
    const architectures = new Set(gpus.map(g => `${g.chip_corp}/${g.cpu_arch}`));
    if (architectures.size !== 1) {
      resetImages('errMixedArch');
      refreshNewForm();
      throw new Error(tr('errMixedArch'));
    }
    const generation = ++imageQueryGeneration, type = currentImageType, arch = gpuArchKey(gpus), account = session().account;
    const prevUuid = selectedImageUuid;
    const body = { chip_corp: [gpus[0].chip_corp], cpu_arch: [gpus[0].cpu_arch] };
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
      } else {
        selectedImagePath = check.levels.map(l => l.selected).filter(Boolean);
        selectedImageUuid = '';
      }
    } else if (prevUuid && images.some(i => i.uuid === prevUuid)) {
      selectedImageUuid = prevUuid;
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
    imagePrivWrap);
  renderImageCascade();
  const startNewButton = iconButton('btnCreateNew', 'plusLg', safeAction(async () => {
      const image = images.find(i => i.uuid === selectedImageUuid && i.type === currentImageType);
      const selectedGpus = gpuPicker.get();
      if (image && selectedGpus.some(g => g.chip_corp !== image.chip_corp || g.cpu_arch !== image.cpu_arch)) throw new Error(tr('errArchChanged'));
      const c = { gpus: selectedGpus.map(g => g.name), regions: regionPicker.get(), gpuCount: Number(gpuCount.value),
        driver: { mode: driverMode.value, value: driverMode.value === 'minimum' ? driverValue.value : driverMode.value === 'exact' ? [...exactVersions].join(',') : '' }, minExpandGb: Number(minExpand.value), expandGb: Number(expand.value), minMemoryGb: Number(minMemory.value),
        minCpuCores: Number(minCpu.value), minCpuPerGpu: Number(minCpuPerGpu.value), minGpuPriceYuan: Number(minGpuPrice.value), maxGpuPriceYuan: Number(maxGpuPrice.value), image };
      validateNew(c);
      const account = session().account; if (!account) throw new Error(tr('errLoginFirst'));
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
    }), 'primary', true, 13);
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
  const step1Card = stepCard(1, 'secStep1', regionHint, regionPicker.node);
  const step2Wrap = makeRevealStep(stepCard(2, 'secStep2', gpuHint, gpuPicker.node));
  const step3Wrap = makeRevealStep(stepCard(3, 'secStep4', null, imageFields));
  const step4Card = el('section', { class: 'section new-card' },
    el('div', { class: 'new-step-head' },
      el('h3', { class: 'section-title' }, el('span', { class: 'step' }, '4'), specTitle)),
    filtersFields);
  const step4Wrap = makeRevealStep(step4Card);
  const step5Wrap = makeRevealStep(el('section', { class: 'section new-submit-card' }, taskName, startNewButton));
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
  clonePanel.className = 'clone-filter-editor';
  let cloneScopeKey = '', cloneScopeGeneration = 0, cloneDriverGeneration = 0, cloneRegions = [], cloneScopeReady = false;
  let cloneRegionNames = '', cloneCommonCount = 1;
  const cloneScopeHint = el('p', { class: 'muted' }); bindHint(cloneScopeHint, 'hintCloneSelectSource');
  const cloneDriverHint = el('p', { class: 'muted' }); bindHint(cloneDriverHint, 'hintCloneDriverWait');
  const cloneCount = input('number', 1, { min: 1, step: 1 });
  const cloneMemory = input('number', 0, { min: 0, step: 'any' });
  const cloneMinExpand = input('number', 0, { min: 0, step: 1 });
  const cloneExpand = input('number', 0, { min: 0, step: 1 });
  const cloneDriverMode = el('select', {}, driverModeOpt('any'), driverModeOpt('minimum'), driverModeOpt('exact'));
  let cloneDriverPlaceholderKey = 'optSelectGpuAutoLoad';
  const cloneDriverMinimum = el('select', {}, el('option', { value: '' }));
  bindLang(() => { const opt = cloneDriverMinimum.querySelector('option[value=""]'); if (opt) opt.textContent = tr(cloneDriverPlaceholderKey); });
  const cloneDriverExact = el('div', { class: 'driver-choices', hidden: true });
  const cloneExactVersions = new Set();
  const cloneMinimumField = label('lblCloneMinDriver', cloneDriverMinimum);
  function updateCloneDriverMode() {
    cloneMinimumField.hidden = cloneDriverMode.value !== 'minimum';
    cloneDriverExact.hidden = cloneDriverMode.value !== 'exact';
  }
  cloneDriverMode.addEventListener('change', updateCloneDriverMode);
  const cloneGpuPicker = orderedPicker('pickerCloneGpuTitle', () => {
    cloneDriverGeneration++; cancelAuto('clone-drivers');
    if (!cloneGpuPicker.get().length) {
      cloneExactVersions.clear();
      cloneDriverPlaceholderKey = 'optSelectGpuAutoLoad';
      cloneDriverMinimum.replaceChildren(el('option', { value: '' }, tr(cloneDriverPlaceholderKey)));
      cloneDriverExact.replaceChildren();
      setHint(cloneDriverHint, 'hintCloneDriverWait');
      return;
    }
    setHint(cloneDriverHint, 'hintCloneDriverLoading');
    autoLoad('clone-drivers', loadCloneDrivers);
  });
  bindLang(() => {
    if (cloneScopeReady && cloneRegionNames) {
      setHint(cloneScopeHint, 'hintCloneGpusLoaded', { regions: cloneRegionNames, extra: tr(cloneCommonCount > 1 ? 'hintCloneGpusMulti' : 'hintCloneGpusSingle') });
    }
  });
  async function loadCloneDrivers() {
    const gpus = cloneGpuPicker.get().map(g => g.name); if (!gpus.length || !cloneScopeReady) return;
    const generation = ++cloneDriverGeneration, account = session().account;
    const rows = await api.machines({ gpus, regions: cloneRegions, gpuCount: 1 }, account, true);
    if (generation !== cloneDriverGeneration || account !== session().account) return;
    const prevMin = cloneDriverMinimum.value;
    const prevExact = new Set(cloneExactVersions);
    const versions = availableDrivers(rows.filter(r => gpus.includes(r.gpu_name) && cloneRegions.some(region => region.signs.includes(r.region_sign))));
    cloneExactVersions.clear();
    for (const v of versions) if (prevExact.has(v)) cloneExactVersions.add(v);
    cloneDriverPlaceholderKey = versions.length ? 'optPickMinDriver' : 'optNoDrivers';
    cloneDriverMinimum.replaceChildren(el('option', { value: '' }, tr(cloneDriverPlaceholderKey)), ...versions.map(v => el('option', { value: v }, v)));
    if (prevMin && versions.includes(prevMin)) cloneDriverMinimum.value = prevMin;
    cloneDriverExact.replaceChildren(...versions.map(v => el('label', { class: 'check' },
      input('checkbox', '', { checked: cloneExactVersions.has(v), onchange: e => { if (e.target.checked) cloneExactVersions.add(v); else cloneExactVersions.delete(v); } }), v)));
    if (versions.length) setHint(cloneDriverHint, 'hintCloneDriverLoaded', { count: versions.length });
    else setHint(cloneDriverHint, 'hintCloneDriverEmpty');
  }
  function refreshCloneEditor() {
    clonePanel.hidden = existingMode.value !== 'clone';
    const rows = [...selectedInstances.values()];
    const key = clonePanel.hidden ? '' : `${session().account}|${rows.map(r => `${r.uuid}:${r.region_sign}`).sort().join('|')}`;
    if (key === cloneScopeKey) return;
    cloneScopeKey = key; cloneScopeGeneration++; cloneScopeReady = false;
    cancelAuto('clone-gpus');
    if (clonePanel.hidden || !rows.length) {
      cloneRegionNames = ''; cloneGpuPicker.setOptions([]); cloneRegions = [];
      setHint(cloneScopeHint, 'hintCloneSelectSource');
      return;
    }
    setHint(cloneScopeHint, 'hintCloneLoadingGpus');
    autoLoad('clone-gpus', loadCloneGpus);
  }
  async function loadCloneGpus() {
    const generation = cloneScopeGeneration, account = session().account, sources = [...selectedInstances.values()];
    if (!sources.length || clonePanel.hidden) return;
    const regionData = await api.regions(account);
    if (generation !== cloneScopeGeneration || account !== session().account) return;
    const regions = groupRegions(Array.isArray(regionData) ? regionData : []);
    const selected = sources.map(source => regions.find(r => r.signs.includes(source.region_sign)));
    if (selected.some(r => !r)) throw new Error(tr('errCloneRegionUnknown'));
    const uniqueRegions = [...new Map(selected.map(r => [r.id, r])).values()];
    const [catalog, ...regional] = await Promise.all([api.call('/api/v1/machine/gpu_type', undefined, account),
      ...uniqueRegions.map(r => api.call('/api/v1/machine/region/gpu_type', { region_sign_list: r.signs }, account))]);
    if (generation !== cloneScopeGeneration || account !== session().account) return;
    if (!Array.isArray(catalog) || !regional.every(Array.isArray)) throw new Error(tr('errInvalidResponse'));
    const common = regional.map(rows => new Set(regionalGpuOptions(rows, catalog).map(g => g.id)));
    cloneRegions = uniqueRegions; cloneScopeReady = true;
    cloneCommonCount = common.length;
    cloneRegionNames = uniqueRegions.map(r => r.name).join(currentLang === 'zh' ? '、' : ', ');
    cloneGpuPicker.setOptions(catalog.filter(g => common.every(set => set.has(g.gpu_name))).map(g => ({ ...g, id: g.gpu_name, name: g.gpu_name })));
    setHint(cloneScopeHint, 'hintCloneGpusLoaded', { regions: cloneRegionNames, extra: tr(common.length > 1 ? 'hintCloneGpusMulti' : 'hintCloneGpusSingle') });
  }
  function readCloneFilters() {
    if (!cloneScopeReady) throw new Error(tr('errCloneNotReady'));
    const c = { gpus: cloneGpuPicker.get().map(g => g.name), gpuCount: Number(cloneCount.value),
      driver: { mode: cloneDriverMode.value, value: cloneDriverMode.value === 'minimum' ? cloneDriverMinimum.value : cloneDriverMode.value === 'exact' ? [...cloneExactVersions].join(',') : '' },
      minExpandGb: Number(cloneMinExpand.value), expandGb: Number(cloneExpand.value), minMemoryGb: Number(cloneMemory.value) };
    validateNew({ ...c, regions: cloneRegions, image: { uuid: 'source-instance' } }); return c;
  }
  const cloneMemHint = el('p', { class: 'muted' }); bindText(cloneMemHint, 'hintCloneMem');
  const cloneDiskHint = el('p', { class: 'muted' }); bindText(cloneDiskHint, 'hintCloneDisk');
  clonePanel.append(section(null, 'secCloneFilter', 'descCloneFilter',
    cloneScopeHint, cloneGpuPicker.node,
    el('div', { class: 'grid' }, label('lblCloneGpuCount', cloneCount), label('lblCloneMinMem', cloneMemory)),
    cloneMemHint, label('lblCloneDriverFilter', cloneDriverMode),
    cloneDriverHint, cloneMinimumField, cloneDriverExact,
    el('div', { class: 'grid' }, label('lblCloneMinExpand', cloneMinExpand), label('lblCloneExpand', cloneExpand)),
    cloneDiskHint));
  updateCloneDriverMode();
