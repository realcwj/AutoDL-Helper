  const mcpState = {
    loaded: false,
    loading: false,
    saving: false,
    revealToken: false,
    subTab: 'connect',
    toolFilter: '',
    toolKindFilter: 'all',
    selectedTool: '',
    promptFilter: '',
    promptKindFilter: 'all',
    selectedPrompt: '',
    error: '',
    config: {
      enabled: true,
      allowMutations: false,
      token: '',
      endpointPath: '/mcp',
      instructions: '',
      readTools: [],
      writeTools: [],
      readToolSpecs: [],
      writeToolSpecs: [],
      prompts: [],
      promptSpecs: []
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
      await copyTextToClipboard(text);
      pushBubble(tr(okKey), 'ok', { skipLog: true });
    } catch {
      pushBubble(tr('instCopyFail'), 'error', { skipLog: true });
    }
  }
  function formatSchemaType(schema) {
    if (!schema || typeof schema !== 'object') return 'any';
    const rawType = Array.isArray(schema.type) ? schema.type.join(' | ') : (schema.type || 'any');
    let out = rawType;
    if (schema.type === 'array' && schema.items) {
      const itemType = Array.isArray(schema.items.type) ? schema.items.type.join('|') : (schema.items.type || 'object');
      out = `array<${itemType}>`;
    }
    if (Array.isArray(schema.enum) && schema.enum.length) {
      out += ` (${schema.enum.map(v => JSON.stringify(v)).join(' | ')})`;
    }
    const bounds = [];
    if (schema.minimum !== undefined) bounds.push(`>= ${schema.minimum}`);
    if (schema.maximum !== undefined) bounds.push(`<= ${schema.maximum}`);
    if (bounds.length) out += ` [${bounds.join(', ')}]`;
    return out;
  }
  function buildMcpToolSpecs(list, fallbackNames) {
    if (Array.isArray(list) && list.length) return list;
    return (Array.isArray(fallbackNames) ? fallbackNames : []).map(name => ({
      name,
      description: '',
      inputSchema: { type: 'object', properties: {} }
    }));
  }
  function buildMcpPromptSpecs(list, fallbackNames) {
    if (Array.isArray(list) && list.length) return list;
    return (Array.isArray(fallbackNames) ? fallbackNames : []).map(name => ({
      name,
      description: '',
      arguments: [],
      samplePrompt: ''
    }));
  }
  async function loadMcpConfig(force = false) {
    if (mcpState.loading && !force) return;
    mcpState.loading = true;
    mcpState.error = '';
    renderMcpWeb();
    try {
      const data = await apiJson('/api/mcp/config');
      mcpState.config = { ...mcpState.config, ...data };
      const allRead = buildMcpToolSpecs(mcpState.config.readToolSpecs, mcpState.config.readTools);
      const allWrite = buildMcpToolSpecs(mcpState.config.writeToolSpecs, mcpState.config.writeTools);
      if (!mcpState.selectedTool && allRead[0]?.name) mcpState.selectedTool = allRead[0].name;
      else if (mcpState.selectedTool && !allRead.concat(allWrite).some(t => t.name === mcpState.selectedTool)) {
        mcpState.selectedTool = allRead[0]?.name || '';
      }
      const pSpecs = buildMcpPromptSpecs(mcpState.config.promptSpecs, mcpState.config.prompts);
      if (!mcpState.selectedPrompt && pSpecs[0]?.name) mcpState.selectedPrompt = pSpecs[0].name;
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
  function buildHighlightedJson(jsonText) {
    const frag = document.createDocumentFragment();
    const tokenRe = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/g;
    let last = 0;
    let m;
    while ((m = tokenRe.exec(jsonText)) !== null) {
      if (m.index > last) frag.append(jsonText.slice(last, m.index));
      if (m[1]) {
        if (m[2]) {
          frag.append(el('span', { class: 'json-key' }, m[1]));
          frag.append(el('span', { class: 'json-punct' }, m[2]));
        } else {
          frag.append(el('span', { class: 'json-str' }, m[1]));
        }
      } else if (m[3]) {
        frag.append(el('span', { class: m[3] === 'null' ? 'json-null' : 'json-bool' }, m[3]));
      } else if (/^[\d-]/.test(m[0])) {
        frag.append(el('span', { class: 'json-num' }, m[0]));
      } else {
        frag.append(el('span', { class: 'json-punct' }, m[0]));
      }
      last = tokenRe.lastIndex;
    }
    if (last < jsonText.length) frag.append(jsonText.slice(last));
    return frag;
  }
  function renderToolInspector(spec, isWrite, cfg) {
    if (!spec) {
      return el('div', { class: 'mcp-web-inspector' },
        el('div', { class: 'mcp-web-empty' }, tr('mcpSelectToolHint')));
    }
    const schema = spec.inputSchema && typeof spec.inputSchema === 'object' ? spec.inputSchema : { type: 'object', properties: {} };
    const props = schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
    const requiredSet = new Set(Array.isArray(schema.required) ? schema.required : []);
    const entries = Object.entries(props);
    const schemaJson = JSON.stringify(schema, null, 2);

    const statusNote = !cfg.enabled
      ? el('div', { class: 'mcp-web-note' }, tr('mcpToolDisabledNote'))
      : (isWrite && !cfg.allowMutations ? el('div', { class: 'mcp-web-note' }, tr('mcpToolWriteLockedNote')) : null);

    const paramBlock = entries.length
      ? el('div', { class: 'mcp-web-table-wrap' },
        el('table', { class: 'mcp-web-table' },
          el('thead', {},
            el('tr', {},
              el('th', {}, tr('mcpToolParamName')),
              el('th', {}, tr('mcpToolParamType')),
              el('th', {}, tr('mcpToolParamReq')),
              el('th', {}, tr('mcpToolParamDesc')))),
          el('tbody', {}, ...entries.map(([key, prop]) =>
            el('tr', {},
              el('td', {}, el('code', { class: 'mcp-web-code' }, key)),
              el('td', {}, el('code', { class: 'mcp-web-code' }, formatSchemaType(prop))),
              el('td', { class: 'is-req' }, requiredSet.has(key)
                ? el('span', { class: 'mcp-web-req' }, tr('mcpToolReqYes'))
                : el('span', { class: 'mcp-web-opt' }, tr('mcpToolReqNo'))),
              el('td', {}, String(prop?.description || '—')))))))
      : el('p', { class: 'muted', style: 'margin:0;font-size:12px' }, tr('mcpToolNoParams'));

    const rawBlock = el('div', { class: 'mcp-web-schema-block' },
      el('div', { class: 'field-label', style: 'margin-bottom:6px;font-size:11.5px' }, tr('mcpToolRawSchema')),
      el('pre', { class: 'mcp-web-pre mcp-web-schema-pre is-json' }, buildHighlightedJson(schemaJson)));

    return el('div', { class: 'mcp-web-inspector' },
      el('div', { class: 'mcp-web-insp-head' },
        el('div', { class: 'mcp-web-insp-title' },
          el('span', { class: 'mcp-web-insp-name' }, spec.name),
          el('span', { class: `mcp-web-badge${isWrite ? ' is-write' : ''}` }, tr(isWrite ? 'mcpToolBadgeWrite' : 'mcpToolBadgeRead')))),
      statusNote,
      spec.description ? el('p', { class: 'mcp-web-insp-desc' }, spec.description) : null,
      paramBlock,
      rawBlock);
  }
  function renderPromptInspector(spec, cfg) {
    if (!spec) {
      return el('div', { class: 'mcp-web-inspector' },
        el('div', { class: 'mcp-web-empty' }, tr('mcpSelectPromptHint')));
    }
    const isInit = spec.kind === 'init';
    const statusNote = !cfg.enabled
      ? el('div', { class: 'mcp-web-note' }, tr('mcpToolDisabledNote'))
      : null;
    const args = Array.isArray(spec.arguments) ? spec.arguments : [];
    const argsBlock = args.length
      ? el('div', { class: 'mcp-web-table-wrap' },
        el('table', { class: 'mcp-web-table' },
          el('thead', {},
            el('tr', {},
              el('th', {}, tr('mcpToolParamName')),
              el('th', {}, tr('mcpToolParamType')),
              el('th', {}, tr('mcpToolParamReq')),
              el('th', {}, tr('mcpToolParamDesc')))),
          el('tbody', {}, ...args.map(a =>
            el('tr', {},
              el('td', {}, el('code', { class: 'mcp-web-code' }, a.name)),
              el('td', {}, el('code', { class: 'mcp-web-code' }, 'string')),
              el('td', { class: 'is-req' }, a.required
                ? el('span', { class: 'mcp-web-req' }, tr('mcpToolReqYes'))
                : el('span', { class: 'mcp-web-opt' }, tr('mcpToolReqNo'))),
              el('td', {}, String(a.description || '—')))))))
      : el('p', { class: 'muted', style: 'margin:0;font-size:12px' }, tr('mcpToolNoParams'));

    const bodyText = spec.samplePrompt || '';
    const previewBlock = bodyText
      ? el('div', { class: 'mcp-web-schema-block' },
        el('div', { class: 'field-label', style: 'margin-bottom:6px;font-size:11.5px' }, tr(isInit ? 'mcpInstructionsTitle' : 'mcpPromptPreviewTitle')),
        el('pre', { class: 'mcp-web-pre mcp-web-schema-pre is-code' }, bodyText))
      : null;

    return el('div', { class: 'mcp-web-inspector' },
      el('div', { class: 'mcp-web-insp-head' },
        el('div', { class: 'mcp-web-insp-title' },
          el('span', { class: 'mcp-web-insp-name' }, spec.name),
          el('span', { class: 'mcp-web-badge' }, tr(isInit ? 'mcpInitBadge' : 'mcpPromptBadge')))),
      statusNote,
      spec.description ? el('p', { class: 'mcp-web-insp-desc' }, spec.description) : null,
      argsBlock,
      previewBlock);
  }
  function renderMcpWeb() {
    const c = mcpState.config;
    const isDebug = Boolean(read().settings?.debugMode);
    const readSpecs = buildMcpToolSpecs(c.readToolSpecs, c.readTools);
    const writeSpecs = buildMcpToolSpecs(c.writeToolSpecs, c.writeTools);
    const promptSpecs = buildMcpPromptSpecs(c.promptSpecs, c.prompts);
    const totalTools = readSpecs.length + writeSpecs.length;

    const statusCls = !c.enabled ? '' : (c.allowMutations ? 'warn' : 'ok');
    const statusTxt = !c.enabled ? tr('mcpStatusDisabled') : tr(c.allowMutations ? 'mcpStatusFull' : 'mcpStatusEnabled');
    const statusBadge = el('span', { class: `status-pill ${statusCls}`.trim() },
      el('span', { class: 'status-pill-dot' }),
      el('span', {}, statusTxt));

    const head = el('div', { class: 'mcp-web-head' },
      el('div', {},
        el('div', { class: 'mcp-web-title' }, biIcon('plug', 15), el('span', {}, tr('mcpWebTitle')), statusBadge),
        el('p', { class: 'muted', style: 'margin:3px 0 0' }, tr('mcpWebDesc'))),
      iconButton(tr('profileRefresh'), 'reset', () => { void loadMcpConfig(true); }, '', false, 12));

    const initEntry = c.instructions
      ? [{
        name: 'initialize.instructions',
        kind: 'init',
        description: tr('mcpInstructionsHint'),
        arguments: [],
        samplePrompt: c.instructions
      }]
      : [];
    const totalPrompts = promptSpecs.length + initEntry.length;

    const subBar = el('div', { class: 'inst-sub-bar' },
      el('div', { class: 'inst-sub-tabs', role: 'tablist' },
        ...[
          ['connect', 'mcpSubConnect', null],
          ['tools', 'mcpSubTools', totalTools],
          ['prompts', 'mcpSubPrompts', totalPrompts]
        ].map(([id, lblKey, count]) => el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(mcpState.subTab === id),
          class: mcpState.subTab === id ? 'selected' : '',
          onclick: () => {
            if (mcpState.subTab === id) return;
            mcpState.subTab = id;
            renderMcpWeb();
          }
        }, el('span', {}, tr(lblKey)), ...(count !== null ? [el('span', { class: 'mcp-web-sub-count' }, String(count))] : [])))));

    const warnBanner = isDebug
      ? el('div', { class: 'mcp-web-warn' }, tr('mcpDebugWarnBanner'))
      : (!c.enabled ? el('div', { class: 'mcp-web-warn' }, tr('mcpDisabledHint')) : null);

    const errBanner = mcpState.error
      ? el('div', { class: 'profile-warn' }, tr('mcpLoadFailed', { msg: mcpState.error }))
      : null;

    let bodyNode;
    if (mcpState.subTab === 'connect') {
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
        el('div', { class: 'field-label', style: 'margin-bottom:8px' }, tr('mcpPermissionsTitle')),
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
      const tokenVal = c.token || '';
      const tokenInp = el('input', {
        type: mcpState.revealToken ? 'text' : 'password',
        class: 'mcp-web-input',
        readonly: true,
        value: tokenVal,
        onclick: () => tokenInp.select()
      });

      const credCard = el('section', { class: 'section' },
        el('div', { class: 'field-label', style: 'margin-bottom:8px' }, tr('mcpCredentialsTitle')),
        el('div', { class: 'mcp-web-cred-list' },
          el('div', { class: 'mcp-web-cred-row' },
            el('span', { class: 'mcp-web-cred-lbl' }, tr('mcpEndpointLabel')),
            endpointInp,
            el('div', { class: 'mcp-web-cred-actions' },
              iconButton(tr('mcpEndpointCopy'), 'clipboard', () => { void copyMcpText(mcpEndpointUrl(), 'mcpEndpointCopied'); }, '', false, 12))),
          el('div', { class: 'mcp-web-cred-row' },
            el('span', { class: 'mcp-web-cred-lbl' }, tr('mcpTokenLabel')),
            tokenInp,
            el('div', { class: 'mcp-web-cred-actions' },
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
              }, 'danger', false, 12)))));

      const snippetText = buildMcpAgentSnippet();
      const snippetDisplay = mcpState.revealToken ? snippetText : snippetText.replace(tokenVal, tokenVal ? '••••••••••••••••••••••••' : '<TOKEN>');
      const snippetCard = el('section', { class: 'section' },
        el('div', { class: 'inst-sub-head', style: 'margin-bottom:8px' },
          el('div', {},
            el('div', { class: 'field-label' }, tr('mcpSnippetTitle')),
            el('div', { class: 'muted', style: 'font-size:11.5px;margin-top:2px' }, tr('mcpSnippetHint'))),
          iconButton(tr('mcpSnippetCopy'), 'clipboard', () => { void copyMcpText(snippetText, 'mcpSnippetCopied'); }, 'primary', false, 12)),
        el('pre', { class: 'mcp-web-pre is-json' }, buildHighlightedJson(snippetDisplay)));

      bodyNode = el('div', { class: 'mcp-web-wrap' }, switchCard, credCard, snippetCard);
    } else if (mcpState.subTab === 'tools') {
      const listCard = el('section', { class: 'section mcp-web-list-card' });
      const inspectorHost = el('div');
      const pillsHost = el('div', { class: 'mcp-web-filter-pills' });
      const clearBtn = button(tr('mcpSearchClear'), () => {
        mcpState.toolFilter = '';
        searchInp.value = '';
        clearBtn.hidden = true;
        updateToolsWorkbench();
        searchInp.focus();
      });
      clearBtn.hidden = !mcpState.toolFilter;

      function updateToolsWorkbench() {
        const q = mcpState.toolFilter.trim().toLowerCase();
        const matchSpec = s => !q || s.name.toLowerCase().includes(q) || String(s.description || '').toLowerCase().includes(q);
        const rMatches = readSpecs.filter(matchSpec);
        const wMatches = writeSpecs.filter(matchSpec);
        const showRead = mcpState.toolKindFilter === 'all' || mcpState.toolKindFilter === 'read';
        const showWrite = mcpState.toolKindFilter === 'all' || mcpState.toolKindFilter === 'write';
        const visibleRead = showRead ? rMatches : [];
        const visibleWrite = showWrite ? wMatches : [];
        const visibleAll = [
          ...visibleRead.map(s => ({ spec: s, isWrite: false })),
          ...visibleWrite.map(s => ({ spec: s, isWrite: true }))
        ];

        pillsHost.replaceChildren(
          ...[
            ['all', 'mcpFilterAll', rMatches.length + wMatches.length, false],
            ['read', 'mcpFilterRead', rMatches.length, false],
            ['write', 'mcpFilterWrite', wMatches.length, true]
          ].map(([kind, lblKey, cnt, isWrite]) => el('button', {
            type: 'button',
            class: `${isWrite ? 'is-write ' : ''}${mcpState.toolKindFilter === kind ? 'selected' : ''}`.trim(),
            onclick: () => {
              mcpState.toolKindFilter = kind;
              updateToolsWorkbench();
            }
          }, el('span', {}, tr(lblKey)), el('span', { class: 'mcp-web-sub-count' }, String(cnt)))));

        if (visibleAll.length && !visibleAll.some(x => x.spec.name === mcpState.selectedTool)) {
          mcpState.selectedTool = visibleAll[0].spec.name;
        }

        const mkRow = (spec, isWrite) => {
          const selected = mcpState.selectedTool === spec.name;
          const off = isWrite ? !(c.enabled && c.allowMutations) : !c.enabled;
          return el('button', {
            type: 'button',
            class: `mcp-web-list-item${isWrite ? ' is-write' : ''}${off ? ' is-off' : ''}${selected ? ' is-selected' : ''}`,
            'aria-pressed': String(selected),
            onclick: () => {
              mcpState.selectedTool = spec.name;
              updateToolsWorkbench();
            }
          },
          el('span', { class: 'mcp-web-list-top' },
            el('span', { class: `mcp-web-dot${isWrite ? ' is-write' : ''}${off ? ' is-off' : ''}` }),
            el('span', { class: 'mcp-web-item-name' }, spec.name)),
          spec.description ? el('span', { class: 'mcp-web-item-desc' }, spec.description) : null);
        };

        const items = [];
        if (visibleRead.length) {
          items.push(el('div', { class: 'mcp-web-list-group' }, `${tr('mcpFilterRead')} (${visibleRead.length})`));
          for (const s of visibleRead) items.push(mkRow(s, false));
        }
        if (visibleWrite.length) {
          items.push(el('div', { class: 'mcp-web-list-group' }, `${tr('mcpFilterWrite')} (${visibleWrite.length})`));
          for (const s of visibleWrite) items.push(mkRow(s, true));
        }
        if (!items.length) {
          listCard.replaceChildren(el('div', { class: 'mcp-web-empty' }, tr('mcpToolsEmptyFilter')));
        } else {
          listCard.replaceChildren(...items);
        }

        const activeEntry = visibleAll.find(x => x.spec.name === mcpState.selectedTool)
          || readSpecs.map(s => ({ spec: s, isWrite: false })).concat(writeSpecs.map(s => ({ spec: s, isWrite: true }))).find(x => x.spec.name === mcpState.selectedTool)
          || null;
        inspectorHost.replaceChildren(renderToolInspector(activeEntry?.spec || null, Boolean(activeEntry?.isWrite), c));
      }

      const searchInp = el('input', {
        type: 'search',
        class: 'mcp-web-search',
        value: mcpState.toolFilter,
        placeholder: tr('mcpToolsSearchPh'),
        'aria-label': tr('mcpToolsSearchPh'),
        oninput: () => {
          mcpState.toolFilter = searchInp.value;
          clearBtn.hidden = !mcpState.toolFilter;
          updateToolsWorkbench();
        }
      });
      const toolsBar = el('div', { class: 'mcp-web-tools-bar' },
        pillsHost,
        el('div', { class: 'mcp-web-search-wrap' }, searchInp, clearBtn));

      updateToolsWorkbench();
      bodyNode = el('div', { class: 'mcp-web-wrap' },
        toolsBar,
        el('div', { class: 'mcp-web-workbench' }, listCard, inspectorHost));
    } else {
      const listCard = el('section', { class: 'section mcp-web-list-card' });
      const promptInspHost = el('div');
      const pillsHost = el('div', { class: 'mcp-web-filter-pills' });
      const clearBtn = button(tr('mcpSearchClear'), () => {
        mcpState.promptFilter = '';
        searchInp.value = '';
        clearBtn.hidden = true;
        updatePromptsWorkbench();
        searchInp.focus();
      });
      clearBtn.hidden = !mcpState.promptFilter;

      function updatePromptsWorkbench() {
        const q = mcpState.promptFilter.trim().toLowerCase();
        const matchEntry = s => !q || s.name.toLowerCase().includes(q) || String(s.description || '').toLowerCase().includes(q) || String(s.samplePrompt || '').toLowerCase().includes(q);
        const pMatches = promptSpecs.filter(matchEntry);
        const iMatches = initEntry.filter(matchEntry);
        const showPrompt = mcpState.promptKindFilter === 'all' || mcpState.promptKindFilter === 'prompt';
        const showInit = mcpState.promptKindFilter === 'all' || mcpState.promptKindFilter === 'init';
        const visiblePrompts = showPrompt ? pMatches : [];
        const visibleInit = showInit ? iMatches : [];
        const visibleAll = [...visiblePrompts, ...visibleInit];

        pillsHost.replaceChildren(
          ...[
            ['all', 'mcpFilterAll', pMatches.length + iMatches.length],
            ['prompt', 'mcpPromptBadge', pMatches.length],
            ['init', 'mcpPromptFilterInit', iMatches.length]
          ].map(([kind, lblKey, cnt]) => el('button', {
            type: 'button',
            class: mcpState.promptKindFilter === kind ? 'selected' : '',
            onclick: () => {
              mcpState.promptKindFilter = kind;
              updatePromptsWorkbench();
            }
          }, el('span', {}, tr(lblKey)), el('span', { class: 'mcp-web-sub-count' }, String(cnt)))));

        if (visibleAll.length && !visibleAll.some(x => x.name === mcpState.selectedPrompt)) {
          mcpState.selectedPrompt = visibleAll[0].name;
        }

        const mkRow = entry => {
          const selected = mcpState.selectedPrompt === entry.name;
          return el('button', {
            type: 'button',
            class: `mcp-web-list-item${c.enabled ? '' : ' is-off'}${selected ? ' is-selected' : ''}`,
            'aria-pressed': String(selected),
            onclick: () => {
              mcpState.selectedPrompt = entry.name;
              updatePromptsWorkbench();
            }
          },
          el('span', { class: 'mcp-web-list-top' },
            el('span', { class: `mcp-web-dot${c.enabled ? '' : ' is-off'}` }),
            el('span', { class: 'mcp-web-item-name' }, entry.name)),
          entry.description ? el('span', { class: 'mcp-web-item-desc' }, entry.description) : null);
        };

        const items = [];
        if (visiblePrompts.length) {
          items.push(el('div', { class: 'mcp-web-list-group' }, `${tr('mcpPromptBadge')} (${visiblePrompts.length})`));
          for (const p of visiblePrompts) items.push(mkRow(p));
        }
        if (visibleInit.length) {
          items.push(el('div', { class: 'mcp-web-list-group' }, `${tr('mcpPromptFilterInit')} (${visibleInit.length})`));
          for (const it of visibleInit) items.push(mkRow(it));
        }
        if (!items.length) {
          listCard.replaceChildren(el('div', { class: 'mcp-web-empty' }, tr('mcpPromptsEmptyFilter')));
        } else {
          listCard.replaceChildren(...items);
        }

        const activeEntry = visibleAll.find(p => p.name === mcpState.selectedPrompt)
          || promptSpecs.concat(initEntry).find(p => p.name === mcpState.selectedPrompt)
          || null;
        promptInspHost.replaceChildren(renderPromptInspector(activeEntry, c));
      }

      const searchInp = el('input', {
        type: 'search',
        class: 'mcp-web-search',
        value: mcpState.promptFilter,
        placeholder: tr('mcpPromptsSearchPh'),
        'aria-label': tr('mcpPromptsSearchPh'),
        oninput: () => {
          mcpState.promptFilter = searchInp.value;
          clearBtn.hidden = !mcpState.promptFilter;
          updatePromptsWorkbench();
        }
      });
      const promptsBar = el('div', { class: 'mcp-web-tools-bar' },
        pillsHost,
        el('div', { class: 'mcp-web-search-wrap' }, searchInp, clearBtn));

      updatePromptsWorkbench();
      bodyNode = el('div', { class: 'mcp-web-wrap' },
        promptsBar,
        el('div', { class: 'mcp-web-workbench' }, listCard, promptInspHost));
    }

    views.mcp.replaceChildren(el('div', { class: 'mcp-web-wrap' },
      head,
      subBar,
      warnBanner,
      errBanner,
      bodyNode));
  }
  onMcpTabEnter = () => {
    if (!mcpState.loaded) void loadMcpConfig(false);
    else renderMcpWeb();
  };
  bindLang(() => { if (activeTab === 'mcp') renderMcpWeb(); });
  renderMcpWeb();
