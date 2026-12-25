  const LG_NS = 'http://www.w3.org/2000/svg';
  const canSvgBackdrop = (() => {
    try {
      const ua = navigator.userAgent || '';
      return /Chrome|Chromium|Edg\//.test(ua) && !/Firefox/.test(ua) && Boolean(globalThis.CSS?.supports?.('backdrop-filter', 'url(#x)'));
    } catch { return false; }
  })();
  const createLgSvgNode = (tag, attrs = {}) => {
    const node = document.createElementNS(LG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  let lgDefs = null;
  if (canSvgBackdrop) {
    const lgSvg = createLgSvgNode('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    lgSvg.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;overflow:hidden';
    lgDefs = createLgSvgNode('defs');
    lgSvg.appendChild(lgDefs);
    root.appendChild(lgSvg);
  }
  const sdfRoundRect = (x, y, hw, hh, r) => {
    const dx = Math.abs(x) - hw + r;
    const dy = Math.abs(y) - hh + r;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - r;
  };
  const lgMapCache = new Map();
  function getDisplacementMap(width, height, radius, bevel) {
    const key = `${width}x${height}r${radius}b${bevel}`;
    if (lgMapCache.has(key)) return lgMapCache.get(key);
    const ratio = Math.max(width, height) > 220 ? 0.5 : 1;
    const mw = Math.max(16, Math.round(width * ratio));
    const mh = Math.max(16, Math.round(height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = mw;
    canvas.height = mh;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(mw, mh);
    const data = img.data;
    const hw = width / 2, hh = height / 2;
    const r = Math.min(radius, hw, hh);
    const b = Math.max(4, Math.min(bevel, Math.min(hw, hh)));
    const eps = 1;
    for (let py = 0; py < mh; py++) {
      const y = (py + 0.5) / ratio - hh;
      for (let px = 0; px < mw; px++) {
        const x = (px + 0.5) / ratio - hw;
        const d = sdfRoundRect(x, y, hw, hh, r);
        let dispX = 0, dispY = 0;
        if (d <= 0 && d > -b) {
          // 凸面 squircle 菲涅尔折射曲线：边缘折射最强，中心平坦保证文字清晰。
          const t = Math.min(1, Math.max(0, -d / b));
          const oneMinus = 1 - t;
          const strength = Math.pow(oneMinus, 1.55) * (1 - Math.pow(t, 4));
          const gx = sdfRoundRect(x + eps, y, hw, hh, r) - sdfRoundRect(x - eps, y, hw, hh, r);
          const gy = sdfRoundRect(x, y + eps, hw, hh, r) - sdfRoundRect(x, y - eps, hw, hh, r);
          const gl = Math.hypot(gx, gy) || 1;
          dispX = -(gx / gl) * strength;
          dispY = -(gy / gl) * strength;
        }
        const i = (py * mw + px) * 4;
        data[i] = Math.max(0, Math.min(255, Math.round(128 + dispX * 127)));
        data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + dispY * 127)));
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL('image/png');
    if (lgMapCache.size > 24) lgMapCache.delete(lgMapCache.keys().next().value);
    lgMapCache.set(key, url);
    return url;
  }
  function applyLiquidGlassFilter(target, id, { width, height, radius, bevel, scale, blur = 1.2, saturate = 1.55, chroma = 0.06 }) {
    if (!lgDefs || width < 16 || height < 16) return;
    const w = Math.round(width), h = Math.round(height);
    const href = getDisplacementMap(w, h, radius, bevel);
    let filter = lgDefs.querySelector(`#${id}`);
    if (filter) filter.remove();
    const sr = scale, sg = scale * (1 - chroma), sb = scale * (1 - chroma * 2);
    filter = createLgSvgNode('filter', {
      id, x: '0%', y: '0%', width: '100%', height: '100%',
      filterUnits: 'objectBoundingBox', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB'
    });
    const feImg = createLgSvgNode('feImage', { href, x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'map' });
    feImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href);
    filter.append(
      feImg,
      createLgSvgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: sr, xChannelSelector: 'R', yChannelSelector: 'G', result: 'dr' }),
      createLgSvgNode('feColorMatrix', { in: 'dr', type: 'matrix', values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'r' }),
      createLgSvgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: sg, xChannelSelector: 'R', yChannelSelector: 'G', result: 'dg' }),
      createLgSvgNode('feColorMatrix', { in: 'dg', type: 'matrix', values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'g' }),
      createLgSvgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: sb, xChannelSelector: 'R', yChannelSelector: 'G', result: 'db' }),
      createLgSvgNode('feColorMatrix', { in: 'db', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', result: 'b' }),
      createLgSvgNode('feBlend', { in: 'r', in2: 'g', mode: 'screen', result: 'rg' }),
      createLgSvgNode('feBlend', { in: 'rg', in2: 'b', mode: 'screen', result: 'rgb' }),
      createLgSvgNode('feGaussianBlur', { in: 'rgb', stdDeviation: blur, result: 'soft' }),
      createLgSvgNode('feColorMatrix', { in: 'soft', type: 'saturate', values: saturate })
    );
    lgDefs.appendChild(filter);
    const val = `url(#${id})`;
    target.style.backdropFilter = val;
    target.style.webkitBackdropFilter = val;
  }
  function updatePanelGlass() {
    if (!lgDefs || panel.hidden) return;
    const w = panel.offsetWidth, h = panel.offsetHeight;
    if (w < 100 || h < 100) return;
    const radius = w <= 560 ? 24 : 28;
    applyLiquidGlassFilter(panel, 'adlh-lg-panel', {
      width: w, height: h, radius, bevel: 42, scale: 52, blur: 3.4, saturate: 1.55, chroma: 0.06
    });
  }
  applyLiquidGlassFilter(launcher, 'adlh-lg-fab', {
    width: 56, height: 56, radius: 28, bevel: 25, scale: 46, blur: 0.35, saturate: 1.65, chroma: 0.12
  });
  let lgResizeTimer = null;
  if (typeof ResizeObserver === 'function' && lgDefs) {
    new ResizeObserver(() => {
      clearTimeout(lgResizeTimer);
      lgResizeTimer = setTimeout(updatePanelGlass, 60);
    }).observe(panel);
  }
  panel.addEventListener('pointermove', e => {
    const r = panel.getBoundingClientRect();
    if (!r.width || !r.height) return;
    panel.style.setProperty('--lg-mx', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
    panel.style.setProperty('--lg-my', `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
  });
  let lgToastSeq = 0;
  function attachPillGlass(elNode, prefix, bevel = 16, scale = 32, blur = 1.0) {
    if (!lgDefs) return;
    requestAnimationFrame(() => {
      const r = elNode.getBoundingClientRect();
      if (r.width >= 20 && r.height >= 18) {
        const fid = `${prefix}-${++lgToastSeq % 8}`;
        applyLiquidGlassFilter(elNode, fid, { width: r.width, height: r.height, radius: Math.min(20, r.height / 2), bevel, scale, blur, saturate: 1.5 });
      }
    });
  }
