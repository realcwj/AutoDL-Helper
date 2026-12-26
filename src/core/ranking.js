  // GPU 性能天梯清单规范化与实时市场聚合（仅计算按量小时价，忽略包日/包周/包月）
  function normalizeGpuLookupKey(name) {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, '');
  }
  function defaultPriceModeFromProfile(loggedIn, member) {
    if (!loggedIn || !member || typeof member !== 'object') return 'normal';
    const level = String(member.member_level || '').trim();
    return level === 'member_user' || level === 'vip_user' ? 'member' : 'normal';
  }
  function normalizeRankingManifest(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
    const seenIds = new Set();
    const items = [];
    for (let i = 0; i < raw.items.length; i++) {
      const item = raw.items[i];
      if (!item || typeof item !== 'object') continue;
      const name = String(item.name || '').trim();
      if (!name) continue;
      const baseId = normalizeGpuLookupKey(name) || `gpu-${i + 1}`;
      const id = seenIds.has(baseId) ? `${baseId}-${i + 1}` : baseId;
      seenIds.add(id);
      const metrics = item.metrics && typeof item.metrics === 'object' ? item.metrics : item;
      const rankNum = Number(item.rank);
      const fp16 = Number(metrics.fp16);
      const fp32 = Number(metrics.fp32);
      const vramGb = Number(metrics.vramGb ?? metrics.vram);
      const realIdentity = String(item.realIdentity || '').trim();
      const realIdentityEn = String(item.realIdentityEn || '').trim();
      const info = String(item.info || '').trim();
      const infoEn = String(item.infoEn || '').trim();
      const arch = String(metrics.arch || '').trim();
      const archEn = String(metrics.archEn || '').trim();
      const fp16Label = String(metrics.fp16Label || '').trim();
      const fp16LabelEn = String(metrics.fp16LabelEn || '').trim();
      const fp32Label = String(metrics.fp32Label || '').trim();
      const fp32LabelEn = String(metrics.fp32LabelEn || '').trim();
      items.push({
        id,
        rank: Number.isFinite(rankNum) && rankNum > 0 ? rankNum : i + 1,
        tier: String(item.tier || '').trim() || 'C',
        name,
        aliases: Array.isArray(item.aliases) ? item.aliases.map(a => String(a || '').trim()).filter(Boolean) : [],
        realIdentity,
        realIdentityEn,
        info,
        infoEn,
        arch,
        archEn,
        vramGb: Number.isFinite(vramGb) && vramGb >= 0 ? vramGb : 0,
        fp16: Number.isFinite(fp16) && fp16 >= 0 ? fp16 : 0,
        fp16Label,
        fp16LabelEn,
        fp32: Number.isFinite(fp32) && fp32 >= 0 ? fp32 : 0,
        fp32Label,
        fp32LabelEn
      });
    }
    items.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
    const byName = new Map();
    const byKey = new Map();
    for (const it of items) {
      byName.set(it.name, it);
      byKey.set(normalizeGpuLookupKey(it.name), it);
      for (const alias of it.aliases) {
        byName.set(alias, it);
        byKey.set(normalizeGpuLookupKey(alias), it);
      }
    }
    const maxFp16 = items.reduce((mx, it) => Math.max(mx, it.fp16 || 0), 0) || 1;
    const maxFp32 = items.reduce((mx, it) => Math.max(mx, it.fp32 || 0), 0) || 1;
    return {
      updatedAt: String(raw.updatedAt || '').trim(),
      items,
      maxFp16,
      maxFp32,
      resolve(gpuName) {
        const clean = String(gpuName || '').trim();
        if (!clean) return null;
        return byName.get(clean) || byKey.get(normalizeGpuLookupKey(clean)) || null;
      }
    };
  }
  function extractPaygPricing(machine) {
    if (!machine || typeof machine !== 'object') return null;
    if (machine.payg === false) return null;
    const skuList = Array.isArray(machine.machine_sku_info) ? machine.machine_sku_info : [];
    const paygSku = skuList.find(s => s && s.type === 'payg');
    const levels = Array.isArray(paygSku?.level_config) ? paygSku.level_config : [];
    const normalLevel = levels.find(l => l && l.level_name === 'normal_user');
    const memberLevel = levels.find(l => l && l.level_name === 'member_user');
    const fallbackMilli = Number(paygSku?.current_price || machine.payg_price);
    const normalRaw = Number(normalLevel?.discounted_price ?? fallbackMilli);
    if (!Number.isFinite(normalRaw) || normalRaw <= 0) return null;
    const memberRaw = Number(memberLevel?.discounted_price ?? normalRaw);
    const normalMilli = Math.round(normalRaw);
    const memberMilli = Number.isFinite(memberRaw) && memberRaw > 0 ? Math.round(memberRaw) : normalMilli;
    return { normalMilli, memberMilli };
  }
  function bookableIdleCount(machine) {
    if (!machine || typeof machine !== 'object') return 0;
    const idle = Number(machine.gpu_idle_num);
    if (!Number.isFinite(idle) || idle <= 0) return 0;
    if ([3, 4, 5, 6].includes(Number(machine.on_line))) return 0;
    if (machine.max_instance_num != null && Number(machine.max_instance_num) <= Number(machine.binding_instance_num)) return 0;
    if (machine.health_status != null && Number(machine.health_status) !== 0) return 0;
    if (machine.heart_status != null && Number(machine.heart_status) !== 0) return 0;
    return idle;
  }
  function extractSpecOptions(rows, { gpuCount = 1, priceMode = 'normal' } = {}) {
    const list = Array.isArray(rows) ? rows : [];
    const count = Math.max(1, Math.floor(Number(gpuCount) || 1));
    let maxGpuCount = 0;
    let maxExpandGb = 0;
    const cpuPerGpuSet = new Set();
    const cpuTotalSet = new Set();
    const memTotalGbSet = new Set();
    const priceMilliSet = new Set();
    for (const m of list) {
      if (!m || typeof m !== 'object') continue;
      const gNum = Number(m.gpu_number);
      if (Number.isFinite(gNum) && gNum > maxGpuCount) maxGpuCount = Math.floor(gNum);
      const exp = Number(m.max_data_disk_expand_size);
      if (Number.isFinite(exp) && exp > 0) {
        const gb = Math.floor(exp / GiB);
        if (gb > maxExpandGb) maxExpandGb = gb;
      }
      const cpu = Number(m.cpu_per_gpu);
      if (Number.isFinite(cpu) && cpu > 0) {
        cpuPerGpuSet.add(cpu);
        cpuTotalSet.add(Number((cpu * count).toFixed(2)));
      }
      const mem = Number(m.mem_per_gpu);
      if (Number.isFinite(mem) && mem > 0) {
        const totalGb = Math.floor((mem * count) / GiB);
        if (totalGb > 0) memTotalGbSet.add(totalGb);
      }
      const p = extractPaygPricing(m);
      if (p) priceMilliSet.add(priceMode === 'member' ? p.memberMilli : p.normalMilli);
    }
    const sortNum = s => [...s].sort((a, b) => a - b);
    return {
      hostCount: list.length,
      gpuCounts: maxGpuCount > 0 ? Array.from({ length: maxGpuCount }, (_, i) => i + 1) : [1],
      cpuPerGpu: sortNum(cpuPerGpuSet),
      cpuTotals: sortNum(cpuTotalSet),
      memTotalsGb: sortNum(memTotalGbSet),
      priceMillis: sortNum(priceMilliSet),
      maxExpandGb,
      drivers: availableDrivers(list)
    };
  }
  function aggregateMarketRanking({ manifest = null, regions = [], gpuSummaries = [], machines = [], machineTags = [], hasMarket = null } = {}) {
    const marketAvailable = hasMarket === null ? (Array.isArray(machines) && machines.length > 0) : Boolean(hasMarket);
    const regionNameBySign = new Map();
    const regionOrder = [];
    const seenRegionNames = new Set();
    for (const r of Array.isArray(regions) ? regions : []) {
      if (!r || typeof r !== 'object') continue;
      const sign = String(r.region_sign || '').trim();
      const name = String(r.region_name || r.name || sign).trim();
      if (sign && name) regionNameBySign.set(sign, name);
      if (r.visible === 'all' && r.used_for === 'all' && name && !seenRegionNames.has(name)) {
        seenRegionNames.add(name);
        regionOrder.push(name);
      }
    }
    const summaryByKey = new Map();
    for (const row of Array.isArray(gpuSummaries) ? gpuSummaries : []) {
      if (!row || typeof row !== 'object') continue;
      for (const [rawName, info] of Object.entries(row)) {
        const cleanName = String(rawName || '').trim();
        if (!cleanName || !info || typeof info !== 'object') continue;
        const resolved = manifest ? manifest.resolve(cleanName) : null;
        const key = resolved ? resolved.id : `unranked:${normalizeGpuLookupKey(cleanName)}`;
        if (!summaryByKey.has(key)) summaryByKey.set(key, { name: cleanName, total: 0, idle: 0, chipCorp: '', cpuArch: '' });
        const acc = summaryByKey.get(key);
        const totalNum = Number(info.total_gpu_num);
        const idleNum = Number(info.idle_gpu_num);
        if (Number.isFinite(totalNum) && totalNum > 0) acc.total += totalNum;
        if (Number.isFinite(idleNum) && idleNum > 0) acc.idle += idleNum;
        if (!acc.chipCorp && info.chip_corp) acc.chipCorp = String(info.chip_corp);
        if (!acc.cpuArch && info.cpu_arch) acc.cpuArch = String(info.cpu_arch);
      }
    }
    const buckets = new Map();
    const ensureBucket = (key, meta, unranked) => {
      if (!buckets.has(key)) {
        buckets.set(key, {
          meta,
          unranked,
          regionMap: new Map(),
          totalGpus: 0,
          idleGpus: 0,
          rawIdleGpus: 0,
          hosts: 0,
          tags: new Set(),
          floatingPointRate: '',
          vramBytesMax: 0,
          chipCorp: '',
          cpuArch: ''
        });
      }
      return buckets.get(key);
    };
    if (manifest) {
      for (const item of manifest.items) ensureBucket(item.id, item, false);
    }
    for (const m of Array.isArray(machines) ? machines : []) {
      if (!m || typeof m !== 'object' || m.payg === false) continue;
      const rawName = String(m.gpu_name || '').trim();
      if (!rawName) continue;
      const resolved = manifest ? manifest.resolve(rawName) : null;
      const key = resolved ? resolved.id : `unranked:${normalizeGpuLookupKey(rawName)}`;
      const fallbackVram = Number(m.gpu_memory) > 0 ? Math.round(Number(m.gpu_memory) / GiB) : 0;
      const bucket = ensureBucket(key, resolved || {
        id: key,
        rank: 9999,
        tier: m.chip_corp === 'cpu' ? 'CPU' : '?',
        name: rawName,
        aliases: [],
        realIdentity: '',
        realIdentityEn: '',
        info: '',
        infoEn: '',
        arch: String(m.chip_corp || '').toUpperCase(),
        archEn: '',
        vramGb: fallbackVram,
        fp16: 0,
        fp16Label: '',
        fp16LabelEn: '',
        fp32: 0,
        fp32Label: '',
        fp32LabelEn: ''
      }, !resolved);
      const regionName = String(m.region_name || regionNameBySign.get(m.region_sign) || m.region_sign || '').trim() || 'Unknown';
      if (!seenRegionNames.has(regionName)) {
        seenRegionNames.add(regionName);
        regionOrder.push(regionName);
      }
      const gpuNum = Number(m.gpu_number);
      const rawIdleNum = Number(m.gpu_idle_num);
      const rawIdle = Number.isFinite(rawIdleNum) && rawIdleNum > 0 ? rawIdleNum : 0;
      const idle = bookableIdleCount(m);
      const totalNum = Math.max(Number.isFinite(gpuNum) && gpuNum > 0 ? gpuNum : 0, idle);
      const pricing = extractPaygPricing(m);
      const tags = Array.isArray(m.machine_tag_info) ? m.machine_tag_info.map(t => String(t || '').trim()).filter(Boolean) : [];
      const fpRate = String(m.floating_point_hash_rate || '').trim();
      const validFp = fpRate && fpRate.toUpperCase() !== 'N/A' ? fpRate : '';
      const vramBytes = Number(m.gpu_memory);
      bucket.hosts += 1;
      bucket.totalGpus += totalNum;
      bucket.idleGpus += idle;
      bucket.rawIdleGpus += rawIdle;
      if (Number.isFinite(vramBytes) && vramBytes > bucket.vramBytesMax) bucket.vramBytesMax = vramBytes;
      if (!bucket.chipCorp && m.chip_corp) bucket.chipCorp = String(m.chip_corp);
      if (!bucket.cpuArch && m.cpu_arch) bucket.cpuArch = String(m.cpu_arch);
      if (!bucket.floatingPointRate && validFp) bucket.floatingPointRate = validFp;
      for (const t of tags) bucket.tags.add(t);
      if (!bucket.regionMap.has(regionName)) {
        bucket.regionMap.set(regionName, {
          regionName,
          regionSigns: new Set(),
          hosts: 0,
          totalGpus: 0,
          idleGpus: 0,
          tags: new Set(),
          tierMap: new Map()
        });
      }
      const reg = bucket.regionMap.get(regionName);
      if (m.region_sign) reg.regionSigns.add(String(m.region_sign).trim());
      reg.hosts += 1;
      reg.totalGpus += totalNum;
      reg.idleGpus += idle;
      for (const t of tags) reg.tags.add(t);
      if (!pricing) continue;
      const tierKey = `${pricing.normalMilli}:${pricing.memberMilli}`;
      if (!reg.tierMap.has(tierKey)) {
        reg.tierMap.set(tierKey, {
          hourlyMilli: pricing.normalMilli,
          hourlyYuan: Number((pricing.normalMilli / 1000).toFixed(3)),
          memberHourlyMilli: pricing.memberMilli,
          memberHourlyYuan: Number((pricing.memberMilli / 1000).toFixed(3)),
          hosts: 0,
          totalGpus: 0,
          idleGpus: 0,
          cpuMin: Infinity,
          cpuMax: -Infinity,
          memMinGb: Infinity,
          memMaxGb: -Infinity,
          vramGb: 0,
          cudaMax: '',
          drivers: new Set(),
          diskTypes: new Set(),
          tags: new Set()
        });
      }
      const tier = reg.tierMap.get(tierKey);
      tier.hosts += 1;
      tier.totalGpus += totalNum;
      tier.idleGpus += idle;
      const cpu = Number(m.cpu_per_gpu);
      if (Number.isFinite(cpu) && cpu > 0) {
        if (cpu < tier.cpuMin) tier.cpuMin = cpu;
        if (cpu > tier.cpuMax) tier.cpuMax = cpu;
      }
      const memBytes = Number(m.mem_per_gpu);
      if (Number.isFinite(memBytes) && memBytes > 0) {
        const memGb = Math.round(memBytes / GiB);
        if (memGb < tier.memMinGb) tier.memMinGb = memGb;
        if (memGb > tier.memMaxGb) tier.memMaxGb = memGb;
      }
      if (Number.isFinite(vramBytes) && vramBytes > 0) {
        const vGb = Math.round(vramBytes / GiB);
        if (vGb > tier.vramGb) tier.vramGb = vGb;
      }
      const cuda = String(m.highest_cuda_version || '').trim();
      if (cuda && compareVersion(cuda, '0') !== null && (!tier.cudaMax || compareVersion(cuda, tier.cudaMax) > 0)) {
        tier.cudaMax = cuda;
      }
      const drv = String(m.driver_version || '').trim();
      if (drv && compareVersion(drv, '0') !== null) tier.drivers.add(drv);
      const disk = String(m.disk_type || '').trim();
      if (disk) tier.diskTypes.add(disk);
      for (const t of tags) tier.tags.add(t);
    }
    const regionTagSet = new Set();
    for (const t of Array.isArray(machineTags) ? machineTags : []) {
      const name = typeof t === 'string' ? t.trim() : String(t?.tag_name || '').trim();
      if (name) regionTagSet.add(name);
    }
    const items = [];
    for (const [key, b] of buckets.entries()) {
      const sum = summaryByKey.get(key) || null;
      const regionList = [];
      let minNormal = Infinity, maxNormal = 0, minMember = Infinity, maxMember = 0;
      for (const reg of b.regionMap.values()) {
        const tiers = [...reg.tierMap.values()].map(t => ({
          hourlyMilli: t.hourlyMilli,
          hourlyYuan: t.hourlyYuan,
          memberHourlyMilli: t.memberHourlyMilli,
          memberHourlyYuan: t.memberHourlyYuan,
          hosts: t.hosts,
          totalGpus: t.totalGpus,
          idleGpus: t.idleGpus,
          cpuMin: Number.isFinite(t.cpuMin) ? t.cpuMin : null,
          cpuMax: Number.isFinite(t.cpuMax) ? t.cpuMax : null,
          memMinGb: Number.isFinite(t.memMinGb) ? t.memMinGb : null,
          memMaxGb: Number.isFinite(t.memMaxGb) ? t.memMaxGb : null,
          vramGb: t.vramGb,
          cudaMax: t.cudaMax,
          drivers: [...t.drivers].sort((x, y) => compareVersion(y, x)),
          diskTypes: [...t.diskTypes].sort(),
          tags: [...t.tags].sort()
        })).sort((x, y) => x.hourlyMilli - y.hourlyMilli || y.idleGpus - x.idleGpus);
        let rMinNormal = Infinity, rMaxNormal = 0, rMinMember = Infinity, rMaxMember = 0;
        for (const t of tiers) {
          if (t.hourlyYuan < rMinNormal) rMinNormal = t.hourlyYuan;
          if (t.hourlyYuan > rMaxNormal) rMaxNormal = t.hourlyYuan;
          if (t.memberHourlyYuan < rMinMember) rMinMember = t.memberHourlyYuan;
          if (t.memberHourlyYuan > rMaxMember) rMaxMember = t.memberHourlyYuan;
        }
        if (rMinNormal < minNormal) minNormal = rMinNormal;
        if (rMaxNormal > maxNormal) maxNormal = rMaxNormal;
        if (rMinMember < minMember) minMember = rMinMember;
        if (rMaxMember > maxMember) maxMember = rMaxMember;
        regionList.push({
          regionName: reg.regionName,
          regionSigns: [...reg.regionSigns].filter(Boolean).sort(),
          hosts: reg.hosts,
          totalGpus: reg.totalGpus,
          idleGpus: reg.idleGpus,
          minHourlyYuan: rMinNormal < Infinity ? rMinNormal : null,
          maxHourlyYuan: rMaxNormal > 0 ? rMaxNormal : null,
          minMemberHourlyYuan: rMinMember < Infinity ? rMinMember : null,
          maxMemberHourlyYuan: rMaxMember > 0 ? rMaxMember : null,
          tags: [...reg.tags].sort(),
          tiers
        });
      }
      regionList.sort((a, bReg) => {
        const pa = a.minHourlyYuan ?? Infinity;
        const pb = bReg.minHourlyYuan ?? Infinity;
        if (pa !== pb) return pa - pb;
        return bReg.idleGpus - a.idleGpus || a.regionName.localeCompare(bReg.regionName);
      });
      const vramGb = b.meta.vramGb > 0 ? b.meta.vramGb : (b.vramBytesMax > 0 ? Math.round(b.vramBytesMax / GiB) : 0);
      const liveTags = [...b.tags].sort();
      for (const t of liveTags) regionTagSet.add(t);
      const listed = b.hosts > 0;
      if (marketAvailable && !listed) continue;
      items.push({
        ...b.meta,
        vramGb,
        listed,
        unranked: b.unranked,
        hosts: b.hosts,
        totalGpus: b.totalGpus,
        idleGpus: b.idleGpus,
        rawIdleGpus: b.rawIdleGpus,
        summaryTotalGpus: sum ? sum.total : null,
        summaryIdleGpus: sum ? sum.idle : null,
        chipCorp: b.chipCorp || sum?.chipCorp || '',
        cpuArch: b.cpuArch || sum?.cpuArch || '',
        regionCount: regionList.length,
        minHourlyYuan: minNormal < Infinity ? minNormal : null,
        maxHourlyYuan: maxNormal > 0 ? maxNormal : null,
        minMemberHourlyYuan: minMember < Infinity ? minMember : null,
        maxMemberHourlyYuan: maxMember > 0 ? maxMember : null,
        tags: liveTags,
        floatingPointRate: b.floatingPointRate,
        regions: regionList
      });
    }
    items.sort((a, b) => {
      if (a.unranked !== b.unranked) return a.unranked ? -1 : 1;
      if (!a.unranked) return a.rank - b.rank || a.name.localeCompare(b.name);
      return b.idleGpus - a.idleGpus || b.totalGpus - a.totalGpus || a.name.localeCompare(b.name);
    });
    const maxFp16 = Math.max(manifest?.maxFp16 || 0, items.reduce((mx, it) => Math.max(mx, it.fp16 || 0), 0), 1);
    const maxFp32 = Math.max(manifest?.maxFp32 || 0, items.reduce((mx, it) => Math.max(mx, it.fp32 || 0), 0), 1);
    let listedModels = 0, totalIdleGpus = 0, totalGpus = 0;
    let minHourlyModel = null, bestVramModel = null;
    for (const it of items) {
      if (!it.listed) continue;
      listedModels += 1;
      totalIdleGpus += it.idleGpus;
      totalGpus += it.totalGpus;
      if (it.minHourlyYuan != null && (!minHourlyModel || it.minHourlyYuan < minHourlyModel.price)) {
        minHourlyModel = { name: it.name, price: it.minHourlyYuan, region: it.regions[0]?.regionName || '' };
      }
      if (it.vramGb > 0 && it.minHourlyYuan > 0) {
        const ratio = it.vramGb / it.minHourlyYuan;
        if (!bestVramModel || ratio > bestVramModel.ratio) {
          bestVramModel = { name: it.name, ratio, vramGb: it.vramGb, price: it.minHourlyYuan };
        }
      }
    }
    return {
      maxFp16,
      maxFp32,
      items,
      stats: { totalModels: items.length, listedModels, totalIdleGpus, totalGpus, minHourlyModel, bestVramModel },
      availableRegions: regionOrder,
      availableTags: [...regionTagSet].sort()
    };
  }
  function filterRankingEntries(items, { search = '', category = 'all', onlyInStock = false, region = 'all', tag = 'all', priceMode = 'normal' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    const out = [];
    for (const item of Array.isArray(items) ? items : []) {
      if (category === 'vram48' && !(item.vramGb >= 48)) continue;
      if (category === 'vram20' && !(item.vramGb >= 20 && item.vramGb <= 32)) continue;
      if (category === 'vram16' && !(item.vramGb > 0 && item.vramGb <= 16)) continue;
      const matchedRegions = region && region !== 'all'
        ? (item.regions || []).filter(r => r.regionName === region)
        : (item.regions || []);
      if (region && region !== 'all' && !matchedRegions.length) continue;
      const scopedRegions = tag && tag !== 'all'
        ? matchedRegions.map(r => {
          const tiers = (r.tiers || []).filter(t => (t.tags || []).includes(tag));
          if (!tiers.length) return null;
          let rMinN = Infinity, rMaxN = 0, rMinM = Infinity, rMaxM = 0;
          let idle = 0, total = 0;
          for (const t of tiers) {
            idle += t.idleGpus || 0;
            total += t.totalGpus || 0;
            if (t.hourlyYuan < rMinN) rMinN = t.hourlyYuan;
            if (t.hourlyYuan > rMaxN) rMaxN = t.hourlyYuan;
            if (t.memberHourlyYuan < rMinM) rMinM = t.memberHourlyYuan;
            if (t.memberHourlyYuan > rMaxM) rMaxM = t.memberHourlyYuan;
          }
          return {
            ...r,
            idleGpus: idle,
            totalGpus: total,
            minHourlyYuan: rMinN < Infinity ? rMinN : null,
            maxHourlyYuan: rMaxN > 0 ? rMaxN : null,
            minMemberHourlyYuan: rMinM < Infinity ? rMinM : null,
            maxMemberHourlyYuan: rMaxM > 0 ? rMaxM : null,
            tiers
          };
        }).filter(Boolean)
        : matchedRegions;
      if (tag && tag !== 'all' && !scopedRegions.length) continue;
      const scopedIdle = region === 'all' && tag === 'all'
        ? item.idleGpus
        : scopedRegions.reduce((acc, r) => acc + r.idleGpus, 0);
      const scopedTotal = region === 'all' && tag === 'all'
        ? item.totalGpus
        : scopedRegions.reduce((acc, r) => acc + r.totalGpus, 0);
      if (onlyInStock && !(scopedIdle > 0)) continue;
      if (q) {
        const hay = [
          item.name,
          item.realIdentity,
          item.realIdentityEn,
          item.info,
          item.infoEn,
          item.arch,
          item.archEn,
          ...(item.tags || []),
          ...scopedRegions.map(r => r.regionName)
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) continue;
      }
      let minP = Infinity, maxP = 0;
      for (const r of scopedRegions) {
        const lo = priceMode === 'member' ? r.minMemberHourlyYuan : r.minHourlyYuan;
        const hi = priceMode === 'member' ? r.maxMemberHourlyYuan : r.maxHourlyYuan;
        if (lo != null && lo < minP) minP = lo;
        if (hi != null && hi > maxP) maxP = hi;
      }
      out.push({
        item,
        regions: scopedRegions,
        idleGpus: scopedIdle,
        totalGpus: scopedTotal,
        minHourlyYuan: minP < Infinity ? minP : null,
        maxHourlyYuan: maxP > 0 ? maxP : null
      });
    }
    return out;
  }
