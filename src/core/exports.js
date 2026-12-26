  // 导出核心函数供 Node 单元测试加载；浏览器执行从后续模块开始。
  if (typeof module === 'object' && module.exports) {
    module.exports = { VERSION, SCRIPT_VERSION, CHANNEL, BUILD_SHA, NAME, GiB, MIN_INTERVAL_SECONDS, DEFAULT_SETTINGS, LOG_MAX_ENTRIES, I18N, detectBrowserLang, resolveLang, setLang, tr, Api, ApiError, Engine, fresh, compareVersion, matchesMachine, sortMachines, createPayload,
      cloneSourceConfig, cloneTargetConfig, clonePayload, cloneDataReady, applyCloneFilters,
      groupRegions, regionalGpuOptions, availableDrivers, formatInstanceStatus, instanceDisplay, flattenImages, imageCascadeLevels, isGpuRunning, validateNew, canRemoveTask, canEditTask, removeTask, updateTask, autoTaskName, startTask, pauseTask, priceRange, matchesPrice,
      normalizeSettings, buildExportData, applyImportedConfig, resetConfigState, parseVersionManifest,
      normalizeGpuLookupKey, defaultPriceModeFromProfile, normalizeRankingManifest, extractPaygPricing, bookableIdleCount, extractSpecOptions, aggregateMarketRanking, filterRankingEntries,
      sanitizeLogMeta, maskAccount, readMemoryInfo, appendLog, buildLogExportData, diagnoseMachines, formatProfileData, extractWxQrContent, normalizeWxLoginData, formatStoredUser,
      formatInstanceCardData, parseInstanceUsage, validateCustomSshPwd, formatTimedShutdownInput, summarizeInstancesKpi, filterManagedInstances, buildDebugMockInstances, buildDebugMockSnapshot,
      hasTransitionInstances, buildInstanceServiceUrls, validatePrivateImageName, validateSshPublicKey, buildChangeImagePayload, buildFileTransferPaths }; return;
  }
