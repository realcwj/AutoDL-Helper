  // 创建与克隆
  function createPayload(task, machine) {
    const c = task.config, disk = c.expandGb * GiB;
    const img = c.image || {};
    const isCommunity = img.type === 'community';
    const isApp = img.type === 'app';
    return { instance_info: { machine_id: machine.machine_id, charge_type: 'payg', req_gpu_amount: c.gpuCount,
      base_image_uuid: img.type === 'base' ? img.uuid : '',
      private_image_uuid: img.type === 'private' ? img.uuid : '',
      reproduction_uuid: isCommunity ? String(img.uuid || '') : '',
      reproduction_id: isCommunity ? (Number(img.image_id) || 0) : 0,
      cg_application_uuid: isApp ? String(img.uuid || '') : '',
      cg_application_info: isApp
        ? {
            image_name: String(img.app_name || img.name || ''),
            current_version_id: Number(img.version_id) || 0,
            current_version: String(img.version || ''),
            image_id: Number(img.image_id) || 0
          }
        : { image_name: '', current_version_id: 0, current_version: '', image_id: 0 },
      instance_name: task.marker, expand_data_disk: disk },
    price_info: { coupon_id_list: [], machine_id: machine.machine_id, charge_type: 'payg',
      duration: 1, num: c.gpuCount, expand_data_disk: disk } };
  }
  function isGpuRunning(row) { return row.status === 'running' && row.start_mode === 'gpu'; }
  function cloneSourceConfig(source, snapshot, regions) {
    const machine = snapshot.machine_info_snapshot, image = snapshot.image;
    const region = groupRegions(regions).find(r => r.signs.includes(source.region_sign));
    const gpu = machine?.gpu_name || source.snapshot_gpu_alias_name;
    const extra = Number(snapshot.expand_data_disk_size ?? source.expand_data_disk_size);
    const base = Number(machine?.max_instance_disk_size);
    if (!region || !gpu || !image || !Number.isInteger(source.req_gpu_amount) || source.req_gpu_amount < 1 ||
      !Number.isFinite(extra) || extra < 0 || !Number.isFinite(base) || base <= 0) {
      throw new Error(tr('errCloneSourceInfo'));
    }
    return { gpus: [gpu], gpuCount: source.req_gpu_amount, regions: [region], driver: { mode: 'any', value: '' },
      minExpandGb: 0, expandGb: Math.ceil(extra / GiB), sourceDataBytes: base + extra,
      image: { type: source.private_image_uuid ? 'private' : 'base', uuid: source.private_image_uuid || image.image_name || '',
        name: tr('sourceSystemDisk'), chip_corp: image.chip_corp, cpu_arch: image.cpu_arch, cuda: image.cuda_version },
      cloneImage: { base_image_uuid: image.image_type === 'public' ? image.image_name : '',
        private_image_uuid: source.private_image_uuid || '', reproduction_uuid: source.reproduction_uuid || '',
        reproduction_id: Number(source.reproduction_id) || 0, cg_application_uuid: snapshot.cg_application_uuid || '',
        cg_application_info: snapshot.cg_application_info || {} } };
  }
  function cloneTargetConfig(c, machine) {
    const base = Number(machine.max_instance_disk_size);
    if (!Number.isFinite(base) || base <= 0) return null;
    const expandGb = Math.max(c.expandGb, Math.ceil(Math.max(0, c.sourceDataBytes - base) / GiB));
    return { ...c, expandGb };
  }
  function applyCloneFilters(sourceConfig, filters) {
    if (!filters) return sourceConfig; // 未指定目标筛选时直接沿用源实例配置。
    const c = { ...sourceConfig, gpus: [...filters.gpus], gpuCount: filters.gpuCount,
      driver: { ...filters.driver }, minExpandGb: filters.minExpandGb, minMemoryGb: filters.minMemoryGb || 0,
      expandGb: Math.max(sourceConfig.expandGb, filters.expandGb) };
    validateNew({ ...c, image: { uuid: 'source-instance' } });
    return c; // 地区、镜像及源盘容量始终由源实例决定。
  }
  function clonePayload(task, machine) {
    const c = cloneTargetConfig(task.config, machine);
    if (!c) throw new Error(tr('errTargetDiskUnknown'));
    const payload = createPayload({ ...task, config: c }, machine);
    payload.instance_uuid = task.sourceUuid;
    Object.assign(payload.instance_info, c.cloneImage, { copy_data_disk_after_clone: true,
      keep_src_user_service_address_after_clone: false, ft_sparse: false });
    return payload;
  }
  function cloneDataReady(row) {
    return ['Succeed', 'Success'].includes(row.additional_info?.copy_data_disk_after_clone_status);
  }
  const shutdownStates = new Set(['shutdown', 'shutdown_by_starting_error', 'shutdown_by_running_error']);
