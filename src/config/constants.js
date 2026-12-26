  const TARGET = '__TARGET__';
  const IS_WEB = TARGET === 'web';
  const IS_USERSCRIPT = TARGET === 'userscript';
  const VERSION = '__APP_VERSION__';
  const SCRIPT_VERSION = '__SCRIPT_VERSION__';
  const CHANNEL = '__CHANNEL__';
  const BUILD_SHA = '__BUILD_SHA__';
  const NAME = '__SCRIPT_NAME__';
  const REPO_URL = '__REPO_URL__';
  const RELEASES_URL = `${REPO_URL}/releases`;
  const STABLE_DOWNLOAD_URL = `${RELEASES_URL}/download/latest/autodl-helper.user.js`;
  const ALPHA_DOWNLOAD_URL = `${RELEASES_URL}/download/alpha/autodl-helper.user.js`;
  const VERSION_JSON_URL = CHANNEL === 'alpha'
    ? `${RELEASES_URL}/download/alpha/version.json`
    : `${RELEASES_URL}/download/latest/version.json`;
  const REPO_SLUG = REPO_URL.replace(/^https:\/\/github\.com\//, '').replace(/\/+$/, '');
  const RANKING_JSON_URL = `https://raw.githubusercontent.com/${REPO_SLUG}/main/data/gpu-ranking.json`;
  const RANKING_JSON_FALLBACK_URL = `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@main/data/gpu-ranking.json`;
  const KEY = 'autodl-helper-v1';
  const GiB = 1024 ** 3;
  const MIN_INTERVAL_SECONDS = 5;
  const LOG_MAX_ENTRIES = 500;
  const DEFAULT_SETTINGS = { intervalSeconds: 10, sound: false, desktop: true, language: 'auto', theme: 'auto', debugMode: false, debugMockStock: false, debugMockInstances: false };
