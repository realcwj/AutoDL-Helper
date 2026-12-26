  const mcpState = {
    loaded: false,
    loading: false,
    saving: false,
    revealToken: false,
    error: '',
    config: {
      enabled: true,
      allowMutations: false,
      token: '',
      endpointPath: '/mcp',
      readTools: [],
      writeTools: []
    }
  };
  function mcpEndpointUrl() {
    const path = mcpState.config.endpointPath || '/mcp';
    try { return `${location.origin}${path}`; } catch { return `http://127.0.0.1:11451${path}`; }
  }
  function buildMcpAgentSnippet() {
    const url = mcpEndpointUrl();
    const token = mcpState.config.token || '<TOKEN>';
    return JSON.stringify({
      mcpServers: {
        autodl: {
          url,
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      }
    }, null, 2);
  }
  async function copyMcpText(text, okKey) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      pushBubble(tr(okKey), 'ok', { skipLog: true });
    } catch {
      pushBubble(tr('instCopyFail'), 'error', { skipLog: true });
    }
  }
  async function loadMcpConfig(force = false) {
    if (mcpState.loading && !force) return;
    mcpState.loading = true;
    mcpState.error = '';
    renderMcpWeb();
    try {
      const data = await apiJson('/api/mcp/config');
      mcpState.config = { ...mcpState.config, ...data };
      mcpState.loaded = true;
    } catch (err) {
      mcpState.error = err?.message || String(err);
    } finally {
      mcpState.loading = false;
      renderMcpWeb();
    }
  }
  async function saveMcpConfig(patch, okKey = 'mcpSaveOk') {
    mcpState.saving = true;
    renderMcpWeb();
    try {
      const data = await apiJson('/api/mcp/config', {
        method: 'POST',
        body: JSON.stringify(patch)
      });
      mcpState.config = { ...mcpState.config, ...data };
      mcpState.loaded = true;
      pushBubble(tr(okKey), 'ok', { skipLog: true });
    } catch (err) {
      pushBubble(err?.message || String(err), 'error', { skipLog: true });
    } finally {
      mcpState.saving = false;
      renderMcpWeb();
    }
  }
  function renderMcpWeb() {
    const c = mcpState.config;
    const isDebug = Boolean(read().settings?.debugMode);
    const statusCls = !c.enabled ? '' : (c.allowMutations ? 'warn' : 'ok');
    const statusTxt = !c.enabled ? tr('mcpStatusDisabled') : tr(c.allowMutations ? 'mcpStatusFull' : 'mcpStatusEnabled');
    const statusBadge = el('span', { class: `status-pill ${statusCls}`.trim() },
      el('span', { class: 'status-pill-dot' }),
      el('span', {}, statusTxt));
    const head = el('div', { class: 'mcp-web-head' },
      el('div', {},
        el('div', { class: 'mcp-web-title' }, biIcon('plug', 15), el('span', {}, tr('mcpWebTitle')), statusBadge),
        el('p', { class: 'muted', style: 'margin:4px 0 0' }, tr('mcpWebDesc'))),
      iconButton(tr('profileRefresh'), 'reset', () => { void loadMcpConfig(true); }, '', false, 12));

    const warnBanner = isDebug
      ? el('div', { class: 'mcp-web-warn' }, tr('mcpDebugWarnBanner'))
      : (!c.enabled ? el('div', { class: 'mcp-web-warn' }, tr('mcpDisabledHint')) : null);

    const errBanner = mcpState.error
      ? el('div', { class: 'profile-warn' }, tr('mcpLoadFailed', { msg: mcpState.error }))
      : null;

    const enableToggle = input('checkbox', '', { checked: Boolean(c.enabled) });
    enableToggle.disabled = mcpState.saving;
    enableToggle.addEventListener('change', () => {
      void saveMcpConfig({ enabled: enableToggle.checked });
    });

    const mutationToggle = input('checkbox', '', { checked: Boolean(c.allowMutations) });
    mutationToggle.disabled = mcpState.saving || !c.enabled;
    mutationToggle.addEventListener('change', () => {
      const nextVal = mutationToggle.checked;
      if (!nextVal) {
        void saveMcpConfig({ allowMutations: false });
        return;
      }
      mutationToggle.checked = false;
      void (async () => {
        const ok = await openConfirmDialog({
          title: tr('mcpAllowMutationsTitle'),
          desc: tr('mcpAllowMutationsConfirm'),
          confirmText: tr('confirmOk'),
          danger: true
        });
        if (!ok) return;
        await saveMcpConfig({ allowMutations: true });
      })();
    });

    const switchCard = el('section', { class: 'section' },
      el('div', { class: 'mcp-web-switches' },
        el('label', { class: 'switch-row', style: 'margin:0' },
          el('span', { class: 'switch-text' }, el('strong', {}, tr('mcpEnableLabel'))),
          el('span', { class: 'switch' }, enableToggle, el('span', { class: 'slider' }))),
        el('label', { class: `switch-row${!c.enabled ? ' is-disabled' : ''}`, style: 'margin:0;padding-top:8px;border-top:1px solid var(--divider)' },
          el('span', { class: 'switch-text' },
            el('strong', {}, tr('mcpAllowMutationsLabel')),
            el('div', { class: 'muted', style: 'font-size:11.5px;margin-top:2px' }, tr('mcpAllowMutationsHint'))),
          el('span', { class: 'switch' }, mutationToggle, el('span', { class: 'slider' })))));

    const endpointInp = el('input', {
      type: 'text',
      class: 'mcp-web-input',
      readonly: true,
      value: mcpEndpointUrl(),
      onclick: () => endpointInp.select()
    });
    const endpointCard = el('section', { class: 'section' },
      el('div', { class: 'field-label', style: 'margin-bottom:6px' }, tr('mcpEndpointLabel')),
      el('div', { class: 'mcp-web-row' },
        endpointInp,
        iconButton(tr('mcpEndpointCopy'), 'clipboard', () => { void copyMcpText(mcpEndpointUrl(), 'mcpEndpointCopied'); }, '', false, 12)));

    const tokenVal = c.token || '';
    const tokenInp = el('input', {
      type: mcpState.revealToken ? 'text' : 'password',
      class: 'mcp-web-input',
      readonly: true,
      value: tokenVal,
      onclick: () => tokenInp.select()
    });
    const tokenCard = el('section', { class: 'section' },
      el('div', { class: 'field-label', style: 'margin-bottom:6px' }, tr('mcpTokenLabel')),
      el('div', { class: 'mcp-web-row' },
        tokenInp,
        iconButton(tr(mcpState.revealToken ? 'mcpTokenHide' : 'mcpTokenShow'), mcpState.revealToken ? 'eyeSlash' : 'eye', () => {
          mcpState.revealToken = !mcpState.revealToken;
          renderMcpWeb();
        }, '', false, 12),
        iconButton(tr('mcpTokenCopy'), 'clipboard', () => { if (tokenVal) void copyMcpText(tokenVal, 'mcpTokenCopied'); }, '', false, 12),
        iconButton(tr('mcpTokenReset'), 'reset', () => {
          void (async () => {
            const ok = await openConfirmDialog({
              title: tr('mcpTokenResetTitle'),
              desc: tr('mcpTokenResetDesc'),
              confirmText: tr('mcpTokenReset'),
              danger: true
            });
            if (!ok) return;
            await saveMcpConfig({ rotateToken: true }, 'mcpTokenResetOk');
          })();
        }, 'danger', false, 12)));

    const snippetText = buildMcpAgentSnippet();
    const snippetCard = el('section', { class: 'section' },
      el('div', { class: 'inst-sub-head', style: 'margin-bottom:6px' },
        el('div', {},
          el('div', { class: 'field-label' }, tr('mcpSnippetTitle')),
          el('div', { class: 'muted', style: 'font-size:11.5px;margin-top:2px' }, tr('mcpSnippetHint'))),
        iconButton(tr('mcpSnippetCopy'), 'clipboard', () => { void copyMcpText(snippetText, 'mcpSnippetCopied'); }, 'primary', false, 12)),
      el('pre', { class: 'mcp-web-pre' }, mcpState.revealToken ? snippetText : snippetText.replace(tokenVal, tokenVal ? '••••••••••••••••••••••••' : '<TOKEN>')));

    const readTools = Array.isArray(c.readTools) ? c.readTools : [];
    const writeTools = Array.isArray(c.writeTools) ? c.writeTools : [];
    const toolsCard = el('div', { class: 'mcp-web-grid' },
      el('section', { class: 'section' },
        el('div', { class: 'field-label', style: 'margin-bottom:8px' }, `${tr('mcpReadToolsTitle')} (${readTools.length})`),
        el('div', { class: 'mcp-web-tools' }, ...readTools.map(t => el('span', { class: `mcp-web-tool${c.enabled ? '' : ' is-off'}` }, t)))),
      el('section', { class: 'section' },
        el('div', { class: 'field-label', style: 'margin-bottom:8px' }, `${tr('mcpWriteToolsTitle')} (${writeTools.length})`),
        el('div', { class: 'mcp-web-tools' }, ...writeTools.map(t => el('span', { class: `mcp-web-tool is-write${c.enabled && c.allowMutations ? '' : ' is-off'}` }, t)))));

    views.mcp.replaceChildren(el('div', { class: 'mcp-web-wrap' }, head, warnBanner, errBanner, switchCard, el('div', { class: 'mcp-web-grid' }, endpointCard, tokenCard), snippetCard, toolsCard));
  }
  onMcpTabEnter = () => {
    if (!mcpState.loaded) void loadMcpConfig(false);
    else renderMcpWeb();
  };
  bindLang(() => { if (activeTab === 'mcp') renderMcpWeb(); });
  renderMcpWeb();
