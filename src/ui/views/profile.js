  let profileGeneration = 0, wxGeneration = 0, wxPollTimer = null, wxSyncNeeded = false;
  const WX_POLL_INTERVAL_MS = 2000;
  const WX_MAX_WAIT_MS = 180_000;
  const profileState = { account: '', loggedIn: false, loading: false, fetchedAt: 0, user: null, member: null, wallet: null, errors: [] };
  const wxState = { status: 'idle', uuid: '', qrcodeUrl: '', qrContent: '', startedAt: 0, errorMsg: '' };
  let wxQrNodes = null;
  function clearWxTimer() {
    clearTimeout(wxPollTimer);
    wxPollTimer = null;
  }
  stopWxLoginPolling = () => {
    clearWxTimer();
  };
  function updateWxCardUi() {
    if (!wxQrNodes) return;
    const { img, overlay, overlayText, overlayBtn, statusDot, statusText, statusWrap, refreshBtn, titleEl, subEl, refreshLabel, infoTitle, infoDesc, loginLabel, checkLabel, linkRow, linkLabel, linkInput, copyBtn, copyLabel } = wxQrNodes;
    if (titleEl) titleEl.textContent = tr('profileWxTitle');
    if (subEl) subEl.textContent = tr('profileWxSubtitle');
    if (refreshLabel) refreshLabel.textContent = tr('profileWxRefreshQr');
    if (linkLabel) linkLabel.textContent = tr('profileWxLinkLabel');
    if (copyLabel) copyLabel.textContent = tr('profileWxCopyLink');
    if (infoTitle) infoTitle.textContent = tr('profileLoggedOutTitle');
    if (infoDesc) infoDesc.textContent = tr('profileLoggedOutDesc');
    if (loginLabel) loginLabel.textContent = tr('profileGoLogin');
    if (checkLabel) checkLabel.textContent = tr('profileCheckLogin');
    img.alt = tr('profileWxTitle');
    const hasQr = Boolean(wxState.qrcodeUrl);
    const qrSrc = hasQr ? resolveWxQrImageUrl(wxState.qrcodeUrl) : '';
    const hasContent = Boolean(wxState.qrContent);
    img.hidden = !hasQr;
    if (hasQr && img.getAttribute('src') !== qrSrc) img.setAttribute('src', qrSrc);
    if (!hasQr) img.removeAttribute('src');
    if (linkRow) linkRow.hidden = !hasContent;
    if (linkInput) linkInput.value = hasContent ? wxState.qrContent : '';
    if (copyBtn) copyBtn.disabled = !hasContent || wxState.status === 'exchanging' || wxState.status === 'success';
    statusWrap.className = 'profile-wx-status';
    statusDot.hidden = true;
    overlay.replaceChildren();
    overlay.hidden = true;
    refreshBtn.disabled = wxState.status === 'loading' || wxState.status === 'exchanging' || wxState.status === 'success';
    if (wxState.status === 'idle') {
      overlay.hidden = false;
      overlayText.textContent = tr('profileWxSubtitle');
      overlayBtn.textContent = tr('profileWxLoadQr');
      overlay.append(overlayText, overlayBtn);
      statusText.textContent = '';
    } else if (wxState.status === 'loading') {
      overlay.hidden = false;
      overlayText.textContent = tr('profileWxLoading');
      overlay.append(el('span', { class: 'profile-wx-spinner', 'aria-hidden': 'true' }), overlayText);
      statusText.textContent = tr('profileWxLoading');
    } else if (wxState.status === 'polling') {
      statusDot.hidden = false;
      statusText.textContent = tr('profileWxWaiting');
    } else if (wxState.status === 'exchanging') {
      overlay.hidden = false;
      overlayText.textContent = tr('profileWxExchanging');
      overlay.append(el('span', { class: 'profile-wx-spinner', 'aria-hidden': 'true' }), overlayText);
      statusText.textContent = tr('profileWxExchanging');
    } else if (wxState.status === 'success') {
      overlay.hidden = false;
      overlayText.textContent = tr('profileWxSuccess');
      overlay.append(biIcon('checkLg', 26), overlayText);
      statusWrap.className = 'profile-wx-status tone-ok';
      statusText.textContent = (CAN_SYNC_CONSOLE_PAGE && (location.pathname === '/login' || location.pathname === '/wx-login'))
        ? tr('profileWxRedirecting')
        : tr('profileWxSuccess');
    } else if (wxState.status === 'expired') {
      overlay.hidden = false;
      overlayText.textContent = tr('profileWxExpired');
      overlayBtn.textContent = tr('profileWxRefreshQr');
      overlay.append(overlayText, overlayBtn);
      statusText.textContent = tr('profileWxExpired');
    } else if (wxState.status === 'error') {
      overlay.hidden = false;
      overlayText.textContent = wxState.errorMsg || tr('profileWxError');
      overlayBtn.textContent = tr('profileWxRefreshQr');
      overlay.append(overlayText, overlayBtn);
      statusWrap.className = 'profile-wx-status tone-err';
      statusText.textContent = wxState.errorMsg || tr('profileWxError');
    }
  }
  function isWxPollAllowed() {
    if (!panelOpen || activeTab !== 'profile' || document.hidden) return false;
    const s = session();
    return !(s.token && s.account && profileState.loggedIn);
  }
  function scheduleWxPoll(gen) {
    clearWxTimer();
    if (gen !== wxGeneration || wxState.status !== 'polling' || !isWxPollAllowed()) return;
    if (Date.now() - wxState.startedAt > WX_MAX_WAIT_MS) {
      wxState.status = 'expired';
      updateWxCardUi();
      return;
    }
    wxPollTimer = setTimeout(() => { void pollWxLogin(gen); }, WX_POLL_INTERVAL_MS);
  }
  async function pollWxLogin(gen) {
    if (gen !== wxGeneration || wxState.status !== 'polling' || !isWxPollAllowed()) return;
    if (Date.now() - wxState.startedAt > WX_MAX_WAIT_MS) {
      wxState.status = 'expired';
      updateWxCardUi();
      return;
    }
    try {
      const res = await api.wxLoginPoll(wxState.uuid, '');
      if (gen !== wxGeneration || wxState.status !== 'polling') return;
      if (res && typeof res.ticket === 'string' && res.ticket.trim()) {
        clearWxTimer();
        wxState.status = 'exchanging';
        updateWxCardUi();
        const { token } = await api.wxPassport(res.ticket.trim(), {});
        if (gen !== wxGeneration) return;
        await saveRuntimeSession({ token, user: res.user });
        wxState.status = 'success';
        updateWxCardUi();
        pushBubble(tr('profileWxLoginOkBubble'), 'ok');
        if (CAN_SYNC_CONSOLE_PAGE && (location.pathname === '/login' || location.pathname === '/wx-login')) {
          setTimeout(() => {
            if (session().token) location.assign('/console/homepage/personal');
          }, 700);
          return;
        }
        wxSyncNeeded = CAN_SYNC_CONSOLE_PAGE;
        renderTasks();
        await loadProfile(true);
        if (typeof syncCreateSpecOptions === 'function') syncCreateSpecOptions();
        if (session().token) autoLoad('regions', loadRegions, 0);
        return;
      }
      scheduleWxPoll(gen);
    } catch (error) {
      if (gen !== wxGeneration || wxState.status !== 'polling') return;
      if (error instanceof ApiError && ['AuthorizeFailed', 'RequestParameterIsWrong'].includes(error.code)) {
        wxState.status = 'expired';
        updateWxCardUi();
        return;
      }
      scheduleWxPoll(gen);
    }
  }
  async function startWxLogin(force = false) {
    if (!force && wxState.status === 'polling' && wxState.uuid && Date.now() - wxState.startedAt <= WX_MAX_WAIT_MS) {
      scheduleWxPoll(wxGeneration);
      updateWxCardUi();
      return;
    }
    if (!force && (wxState.status === 'loading' || wxState.status === 'exchanging')) return;
    clearWxTimer();
    const gen = ++wxGeneration;
    Object.assign(wxState, { status: 'loading', uuid: '', qrcodeUrl: '', qrContent: '', startedAt: Date.now(), errorMsg: '' });
    updateWxCardUi();
    try {
      const data = await api.wxLoginStart();
      if (gen !== wxGeneration) return;
      Object.assign(wxState, { status: 'polling', uuid: data.uuid, qrcodeUrl: data.qrcodeUrl, qrContent: data.qrContent || '', startedAt: Date.now(), errorMsg: '' });
      updateWxCardUi();
      scheduleWxPoll(gen);
    } catch (error) {
      if (gen !== wxGeneration) return;
      Object.assign(wxState, { status: 'error', errorMsg: error?.message || tr('profileWxError') });
      updateWxCardUi();
    }
  }
  onProfileTabVisible = () => {
    const s = session();
    if (s.token && s.account) {
      clearWxTimer();
      return;
    }
    if (wxState.status === 'idle') void startWxLogin(false);
    else if (wxState.status === 'polling' && wxState.uuid) scheduleWxPoll(wxGeneration);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearWxTimer();
    else if (panelOpen && activeTab === 'profile') onProfileTabVisible();
  });
  function buildWxLoginCard() {
    const img = el('img', { alt: tr('profileWxTitle'), referrerpolicy: 'no-referrer', hidden: true });
    img.addEventListener('error', () => {
      if (!wxState.qrcodeUrl || wxState.status !== 'polling') return;
      clearWxTimer();
      wxState.status = 'error';
      wxState.errorMsg = tr('profileWxError');
      updateWxCardUi();
    });
    const overlayText = el('span');
    const overlayBtn = el('button', { type: 'button', class: 'primary', onclick: () => { void startWxLogin(true); } });
    const overlay = el('div', { class: 'profile-wx-overlay', hidden: true });
    const statusDot = el('span', { class: 'profile-wx-dot', hidden: true, 'aria-hidden': 'true' });
    const statusText = el('span');
    const statusWrap = el('div', { class: 'profile-wx-status' }, statusDot, statusText);
    const titleEl = el('span', {}, tr('profileWxTitle'));
    const subEl = el('div', { class: 'profile-wx-sub' }, tr('profileWxSubtitle'));
    const refreshBtn = iconButton(tr('profileWxRefreshQr'), 'reset', () => { void startWxLogin(true); }, 'profile-wx-refresh', false, 12);
    const refreshLabel = refreshBtn.querySelector('span');
    const linkLabel = el('div', { class: 'profile-wx-link-lbl' }, tr('profileWxLinkLabel'));
    const linkInput = el('input', { type: 'text', class: 'profile-wx-link-input', readonly: true, 'aria-label': tr('profileWxLinkLabel'), onclick: () => linkInput.select() });
    const copyBtn = iconButton(tr('profileWxCopyLink'), 'clipboard', () => {
      if (!wxState.qrContent) return;
      void (async () => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(wxState.qrContent);
          } else {
            const ta = document.createElement('textarea');
            ta.value = wxState.qrContent;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          pushBubble(tr('profileWxLinkCopied'), 'ok', { skipLog: true });
        } catch {
          pushBubble(tr('instCopyFail'), 'error', { skipLog: true });
        }
      })();
    }, 'profile-wx-copy-btn', false, 11);
    const copyLabel = copyBtn.querySelector('span');
    const linkRow = el('div', { class: 'profile-wx-link-box', hidden: true },
      linkLabel,
      linkInput);
    wxQrNodes = { img, overlay, overlayText, overlayBtn, statusDot, statusText, statusWrap, refreshBtn, titleEl, subEl, refreshLabel, linkRow, linkLabel, linkInput, copyBtn, copyLabel };
    updateWxCardUi();
    return el('div', { class: 'profile-wx-card' },
      el('div', { class: 'profile-wx-head' }, biIcon('qrCodeScan', 14), titleEl),
      subEl,
      el('div', { class: 'profile-wx-qr-frame' }, img, overlay),
      statusWrap,
      el('div', { class: 'profile-wx-actions' }, refreshBtn, copyBtn),
      linkRow);
  }
  async function loadProfile(force = false) {
    const s = session();
    if (!s.token || !s.account) {
      profileGeneration++;
      wxSyncNeeded = false;
      Object.assign(profileState, { account: '', loggedIn: false, loading: false, fetchedAt: 0, user: null, member: null, wallet: null, errors: [] });
      renderProfile();
      syncRankingPriceDefault();
      syncCreateSpecOptions();
      return;
    }
    if (!force && profileState.loading && profileState.account === s.account) return;
    clearWxTimer();
    const gen = ++profileGeneration;
    profileState.account = s.account;
    profileState.loggedIn = true;
    profileState.loading = true;
    renderProfile();
    const [uRes, mRes, wRes] = await Promise.allSettled([
      api.userDetail(s.account),
      api.memberDetail(s.account),
      api.wallet(s.account)
    ]);
    if (gen !== profileGeneration || session().account !== s.account) return;
    const results = [['profileSrcUser', uRes], ['profileSrcMember', mRes], ['profileSrcWallet', wRes]];
    const authFailed = results.every(([, r]) => r.status === 'rejected' && ['AuthorizeFailed', 'HTTP401', 'HTTP403'].includes(r.reason?.code));
    if (authFailed) {
      wxSyncNeeded = false;
      Object.assign(profileState, { loggedIn: false, loading: false, fetchedAt: Date.now(), user: null, member: null, wallet: null, errors: [] });
      renderProfile();
      syncRankingPriceDefault();
      syncCreateSpecOptions();
      if (panelOpen && activeTab === 'profile' && wxState.status === 'idle') void startWxLogin(false);
      return;
    }
    const errors = [];
    for (const [labelKey, r] of results) {
      if (r.status === 'rejected') errors.push(labelKey);
    }
    profileState.user = uRes.status === 'fulfilled' ? uRes.value : null;
    profileState.member = mRes.status === 'fulfilled' ? mRes.value : null;
    profileState.wallet = wRes.status === 'fulfilled' ? wRes.value : null;
    profileState.errors = errors;
    profileState.loading = false;
    profileState.fetchedAt = Date.now();
    renderProfile();
    syncRankingPriceDefault();
    syncCreateSpecOptions();
  }
  async function handleLogout() {
    const ok = await openConfirmDialog({
      title: tr('instConfirmTitleLogout'),
      desc: tr('profileConfirmLogout'),
      confirmText: tr('profileLogout'),
      danger: true
    });
    if (!ok) return;
    const s = session();
    const isDebug = Boolean(read().settings?.debugMode);
    if (!isDebug && s.token && s.account) {
      try { await api.logout(s.account); } catch { /* 即使服务端退出异常仍清理本地会话 */ }
    }
    await clearRuntimeSession();
    wxSyncNeeded = false;
    profileGeneration++;
    Object.assign(profileState, { account: '', loggedIn: false, loading: false, fetchedAt: 0, user: null, member: null, wallet: null, errors: [] });
    Object.assign(wxState, { status: 'idle', uuid: '', qrcodeUrl: '', qrContent: '', startedAt: 0, errorMsg: '' });
    pushBubble(tr(isDebug ? 'profileLogoutDebugSkipped' : 'profileLogoutOk'), isDebug ? 'warn' : 'ok');
    renderProfile();
    renderTasks();
    syncRankingPriceDefault();
    syncCreateSpecOptions();
    if (panelOpen && activeTab === 'profile') onProfileTabVisible();
  }
  function renderProfile() {
    const s = session();
    const hasSession = Boolean(s.token && s.account);
    if (!hasSession || (!profileState.loading && profileState.fetchedAt > 0 && !profileState.loggedIn)) {
      if (wxQrNodes && views.profile.querySelector('.profile-empty')) {
        updateWxCardUi();
        return;
      }
      const loginLabel = el('span', {}, tr('profileGoLogin'));
      const loginLink = el('a', { class: 'btn-link', href: 'https://www.autodl.com/login', target: '_self', rel: 'noopener noreferrer' },
        biIcon('boxArrowInRight', 13), loginLabel);
      const infoTitle = el('strong', {}, tr('profileLoggedOutTitle'));
      const infoDesc = el('p', {}, IS_WEB ? tr('profileWxWebHint') : tr('profileLoggedOutDesc'));
      const checkBtn = iconButton(tr('profileCheckLogin'), 'reset', () => { void loadProfile(true); }, '', false, 12);
      const checkLabel = checkBtn.querySelector('span');
      const infoCol = el('div', { class: 'profile-empty-info' },
        biIcon('personCircle', 34),
        infoTitle,
        infoDesc,
        el('div', { class: 'profile-empty-actions' }, IS_WEB ? checkBtn : loginLink, IS_WEB ? null : checkBtn));
      const wxCard = buildWxLoginCard();
      Object.assign(wxQrNodes, { infoTitle, infoDesc, loginLabel, checkLabel });
      views.profile.replaceChildren(el('div', { class: 'profile-empty' }, infoCol, wxCard));
      return;
    }
    wxQrNodes = null;
    const statusText = profileState.loading ? tr('profileLoading') :
      profileState.fetchedAt ? tr('profileUpdatedAt', { time: formatDateTime(profileState.fetchedAt).slice(11) }) : '';
    const toolbar = el('div', { class: 'profile-toolbar' },
      el('span', { class: 'muted' }, statusText),
      el('div', { style: 'display:flex;align-items:center;gap:6px' },
        iconButton(tr('profileRefresh'), 'reset', () => { void loadProfile(true); }, '', false, 12),
        iconButton(tr('profileLogout'), 'boxArrowInRight', () => { void handleLogout(); }, 'danger', false, 12)));
    const syncBanner = wxSyncNeeded
      ? el('div', { class: 'profile-sync-banner' },
          el('span', {}, tr('profileWxLoginOkBubble')),
          el('button', { type: 'button', class: 'primary', onclick: () => location.reload() }, tr('profileWxSyncPage')))
      : null;
    const warn = profileState.errors.length
      ? el('div', { class: 'profile-warn' }, tr('profilePartialError', { items: profileState.errors.map(k => tr(k)).join('、') }))
      : null;
    const data = formatProfileData(profileState.user, profileState.member, profileState.wallet);
    const walletRow = el('div', { class: 'profile-wallet-grid' }, ...data.walletCards.map(c =>
      el('div', { class: `profile-wallet-card${c.tone ? ` tone-${c.tone}` : ''}` },
        el('div', { class: 'profile-wallet-val' }, c.value),
        el('div', { class: 'profile-wallet-lbl' }, tr(c.labelKey)))));
    const buildFieldGrid = fields => el('div', { class: 'profile-grid' }, ...fields.map(f => {
      const valNode = el('div', { class: `profile-val${f.mono ? ' mono' : ''}` });
      if (f.value && f.badgeTone) valNode.append(el('span', { class: `profile-badge tone-${f.badgeTone}` }, f.value));
      else valNode.textContent = f.value;
      return el('div', { class: `profile-field${f.span2 ? ' span-2' : ''}` },
        el('div', { class: 'profile-lbl' }, tr(f.labelKey)),
        valNode);
    }));
    const buildSec = (iconName, titleKey, fields) => el('section', { class: 'section' },
      el('h3', { class: 'section-title' }, biIcon(iconName, 14), el('span', {}, tr(titleKey))),
      buildFieldGrid(fields));
    views.profile.replaceChildren(
      toolbar,
      ...(syncBanner ? [syncBanner] : []),
      ...(warn ? [warn] : []),
      walletRow,
      el('div', { class: 'profile-sections' },
        buildSec('personCircle', 'profileSecBasic', data.basicFields),
        buildSec('patchCheck', 'profileSecMember', data.memberFields),
        buildSec('wallet2', 'profileSecWallet', data.walletFields)));
  }
