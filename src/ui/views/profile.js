  let profileGeneration = 0;
  const profileState = { account: '', loggedIn: false, loading: false, fetchedAt: 0, user: null, member: null, wallet: null, errors: [] };
  async function loadProfile(force = false) {
    const s = session();
    if (!s.token || !s.account) {
      profileGeneration++;
      Object.assign(profileState, { account: '', loggedIn: false, loading: false, fetchedAt: 0, user: null, member: null, wallet: null, errors: [] });
      renderProfile();
      syncRankingPriceDefault();
      syncCreateSpecOptions();
      return;
    }
    if (!force && profileState.loading && profileState.account === s.account) return;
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
      Object.assign(profileState, { loggedIn: false, loading: false, fetchedAt: Date.now(), user: null, member: null, wallet: null, errors: [] });
      renderProfile();
      syncRankingPriceDefault();
      syncCreateSpecOptions();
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
  function renderProfile() {
    const s = session();
    const hasSession = Boolean(s.token && s.account);
    if (!hasSession || (!profileState.loading && profileState.fetchedAt > 0 && !profileState.loggedIn)) {
      const loginLink = el('a', { class: 'btn-link', href: 'https://www.autodl.com/login', target: '_self', rel: 'noopener noreferrer' },
        biIcon('boxArrowInRight', 13), el('span', {}, tr('profileGoLogin')));
      views.profile.replaceChildren(el('div', { class: 'profile-empty' },
        biIcon('personCircle', 34),
        el('strong', {}, tr('profileLoggedOutTitle')),
        el('p', {}, tr('profileLoggedOutDesc')),
        el('div', { class: 'profile-empty-actions' },
          loginLink,
          iconButton(tr('profileRefresh'), 'reset', () => { void loadProfile(true); }, '', false, 12))));
      return;
    }
    const statusText = profileState.loading ? tr('profileLoading') :
      profileState.fetchedAt ? tr('profileUpdatedAt', { time: formatDateTime(profileState.fetchedAt).slice(11) }) : '';
    const toolbar = el('div', { class: 'profile-toolbar' },
      el('span', { class: 'muted' }, statusText),
      iconButton(tr('profileRefresh'), 'reset', () => { void loadProfile(true); }, '', false, 12));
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
      ...(warn ? [warn] : []),
      walletRow,
      el('div', { class: 'profile-sections' },
        buildSec('personCircle', 'profileSecBasic', data.basicFields),
        buildSec('patchCheck', 'profileSecMember', data.memberFields),
        buildSec('wallet2', 'profileSecWallet', data.walletFields)));
  }
