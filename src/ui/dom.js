  const host = document.createElement('div'); host.id = 'autodl-helper-host';
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  const applyTheme = pref => {
    if (pref === 'light' || pref === 'dark') host.setAttribute('data-theme', pref);
    else host.removeAttribute('data-theme');
  };
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'class') node.className = value;
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(x => x != null)); return node;
  };
  const svgNode = markup => {
    const tpl = document.createElement('template');
    tpl.innerHTML = markup;
    return tpl.content.firstElementChild;
  };
  const biIcon = (name, size = 14) =>
    svgNode(`<svg class="bi" width="${size}" height="${size}" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${BI_ICONS[name] || ''}</svg>`);
  const langBindings = [];
  const bindLang = fn => { fn(); langBindings.push(fn); return fn; };
  const bindText = (node, key, vars) => bindLang(() => { node.textContent = tr(key, vars); });
  const hintState = new WeakMap();
  const setHint = (node, key, vars) => { hintState.set(node, { key, vars }); node.textContent = tr(key, vars); };
  const bindHint = (node, key, vars) => {
    hintState.set(node, { key, vars });
    return bindLang(() => { const st = hintState.get(node); if (st) node.textContent = tr(st.key, st.vars); });
  };
  const button = (textOrKey, fn, cls = '', isKey = false) => {
    const b = el('button', { type: 'button', onclick: fn, class: cls }, isKey ? '' : textOrKey);
    if (isKey) bindText(b, textOrKey);
    return b;
  };
  const iconButton = (textOrKey, iconName, fn, cls = '', isKey = false, size = 13) => {
    const span = el('span', {}, isKey ? '' : textOrKey);
    if (isKey) bindText(span, textOrKey);
    return el('button', { type: 'button', onclick: fn, class: `btn-with-icon ${cls}`.trim() }, biIcon(iconName, size), span);
  };
  const input = (type, value, attrs = {}) => el('input', { type, value, ...attrs });
  const label = (key, field) => {
    const span = el('span', { class: 'field-label' });
    bindLang(() => { const text = tr(key); span.textContent = text; field.setAttribute('aria-label', text); });
    return el('label', {}, span, field);
  };
  const switchRow = (key, checkbox) => {
    const span = el('span', { class: 'switch-text' });
    bindText(span, key);
    return el('label', { class: 'check switch-row' }, span, el('span', { class: 'switch' }, checkbox, el('span', { class: 'slider' })));
  };
  const section = (step, titleKey, descKey, ...children) => {
    const titleNode = el('span');
    bindText(titleNode, titleKey);
    const descNode = descKey ? el('p', { class: 'muted' }) : null;
    if (descNode) bindText(descNode, descKey);
    return el('section', { class: 'section' },
      el('h3', { class: 'section-title' }, ...(step ? [el('span', { class: 'step' }, String(step))] : []), titleNode),
      descNode, ...children);
  };
  const iconSection = (iconName, titleKey, descKey, ...children) => {
    const titleNode = el('span');
    bindText(titleNode, titleKey);
    const descNode = descKey ? el('p', { class: 'muted' }) : null;
    if (descNode) bindText(descNode, descKey);
    return el('section', { class: 'section' },
      el('h3', { class: 'section-title' }, biIcon(iconName, 14), titleNode),
      descNode, ...children);
  };
  const safeAction = fn => async () => { try { await fn(); } catch (error) { notice(error.message, 'error'); } };
  async function copyTextToClipboard(text) {
    const val = String(text ?? '');
    if (!val) throw new Error(tr('instCopyFail'));
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(val);
        return;
      } catch { /* 非 HTTPS、权限受限或焦点丢失时回退到 execCommand。 */ }
    }
    const ta = document.createElement('textarea');
    ta.value = val;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = Boolean(document.execCommand?.('copy')); }
    finally { ta.remove(); }
    if (!ok) throw new Error(tr('instCopyFail'));
  }
