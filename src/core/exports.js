  // 无需构建即可在 Node 中测试业务逻辑；浏览器执行从此处开始。
  if (typeof module === 'object' && module.exports) {
    module.exports = { VERSION, SCRIPT_VERSION, CHANNEL, BUILD_SHA, NAME, DEFAULT_SETTINGS, LOG_MAX_ENTRIES, I18N, detectBrowserLang, resolveLang, setLang, tr, Api, ApiError, Engine, fresh, compareVersion, matchesMachine, sortMachines, createPayload,
      cloneSourceConfig, cloneTargetConfig, clonePayload, cloneDataReady, applyCloneFilters,
      groupRegions, regionalGpuOptions, availableDrivers, instanceDisplay, flattenImages, imageCascadeLevels, isGpuRunning, validateNew, canRemoveTask, removeTask, autoTaskName, startTask, pauseTask, priceRange, matchesPrice,
      normalizeSettings, buildExportData, applyImportedConfig, resetConfigState, parseVersionManifest,
      sanitizeLogMeta, maskAccount, readMemoryInfo, appendLog, buildLogExportData, diagnoseMachines, formatProfileData }; return;
  }
