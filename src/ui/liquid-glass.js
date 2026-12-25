  const LG_NS = 'http://www.w3.org/2000/svg';
  const { abs: lgAbs, min: lgMin, max: lgMax, hypot: lgHypot, pow: lgPow, round: lgRound } = Math;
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
  const lgMapCache = new Map();
  function quantizeLgSize(size) {
    return size > 220 ? lgMax(224, lgRound(size / 16) * 16) : lgMax(16, lgRound(size));
  }
  function getDisplacementMap(width, height, radius, bevel) {
    const qw = quantizeLgSize(width);
    const qh = quantizeLgSize(height);
    const key = `${qw}x${qh}r${radius}b${bevel}`;
    const cached = lgMapCache.get(key);
    if (cached) return cached;
    const ratio = lgMax(qw, qh) > 220 ? 0.25 : 1;
    const invRatio = 1 / ratio;
    const mw = lgMax(16, lgRound(qw * ratio));
    const mh = lgMax(16, lgRound(qh * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = mw;
    canvas.height = mh;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(mw, mh);
    const data = img.data;
    const hw = qw * 0.5, hh = qh * 0.5;
    const r = lgMin(radius, hw, hh);
    const b = lgMax(4, lgMin(bevel, lgMin(hw, hh)));
    const bInv = 1 / b;
    const edgeX = hw - r, edgeY = hh - r;
    // 全部 Math 方法与坐标均已本地绑定，避免 Tampermonkey 沙箱 Proxy 在像素循环中产生属性拦截开销。
    for (let py = 0; py < mh; py++) {
      const y = (py + 0.5) * invRatio - hh;
      const ay = lgAbs(y) - edgeY;
      const my = ay > 0 ? ay : 0;
      const yNeg = y < 0;
      let i = py * mw * 4;
      for (let px = 0; px < mw; px++) {
        const x = (px + 0.5) * invRatio - hw;
        const ax = lgAbs(x) - edgeX;
        const mx = ax > 0 ? ax : 0;
        const inside = ax > ay ? ax : ay;
        const d = (inside < 0 ? inside : 0) + (mx > 0 || my > 0 ? lgHypot(mx, my) : 0) - r;
        if (d > 0 || d <= -b) {
          data[i] = 128;
          data[i + 1] = 128;
          data[i + 2] = 128;
          data[i + 3] = 255;
        } else {
          // 解析法求圆角矩形 SDF 梯度，配合凸面 squircle 菲涅尔折射曲线。
          const t = -d * bInv;
          const oneMinus = 1 - t;
          const t2 = t * t;
          const strength = lgPow(oneMinus, 1.55) * (1 - t2 * t2);
          let gx, gy;
          if (ax > 0 && ay > 0) {
            const gl = lgHypot(mx, my) || 1;
            gx = (x < 0 ? -mx : mx) / gl;
            gy = (yNeg ? -my : my) / gl;
          } else if (ax > ay) {
            gx = x < 0 ? -1 : 1;
            gy = 0;
          } else {
            gx = 0;
            gy = yNeg ? -1 : 1;
          }
          const rx = lgRound(128 - gx * strength * 127);
          const ry = lgRound(128 - gy * strength * 127);
          data[i] = rx < 0 ? 0 : rx > 255 ? 255 : rx;
          data[i + 1] = ry < 0 ? 0 : ry > 255 ? 255 : ry;
          data[i + 2] = 128;
          data[i + 3] = 255;
        }
        i += 4;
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
    const w = lgRound(width), h = lgRound(height);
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
  let lastPanelGlassKey = '';
  let panelGlassAnimating = false;
  function suspendPanelGlass() {
    panelGlassAnimating = true;
    panel.style.backdropFilter = '';
    panel.style.webkitBackdropFilter = '';
  }
  function updatePanelGlass(force = false) {
    if (!lgDefs || panel.hidden) return;
    panelGlassAnimating = false;
    const w = panel.offsetWidth, h = panel.offsetHeight;
    if (w < 100 || h < 100) return;
    const radius = w <= 560 ? 24 : 28;
    const key = `${lgRound(w)}x${lgRound(h)}r${radius}`;
    if (!force && key === lastPanelGlassKey && lgDefs.querySelector('#adlh-lg-panel')) {
      const val = 'url(#adlh-lg-panel)';
      if (panel.style.backdropFilter !== val) {
        panel.style.backdropFilter = val;
        panel.style.webkitBackdropFilter = val;
      }
      return;
    }
    lastPanelGlassKey = key;
    applyLiquidGlassFilter(panel, 'adlh-lg-panel', {
      width: w, height: h, radius, bevel: 42, scale: 52, blur: 3.4, saturate: 1.55, chroma: 0.06
    });
  }
  applyLiquidGlassFilter(launcher, 'adlh-lg-fab', {
    width: 56, height: 56, radius: 28, bevel: 25, scale: 46, blur: 0.35, saturate: 1.65, chroma: 0.12
  });
  if (lgDefs) {
    const warmupPanelMap = () => {
      const vw = window.innerWidth || 1280, vh = window.innerHeight || 820;
      const w = vw <= 560 ? vw - 24 : vw <= 720 ? vw - 32 : lgMin(980, vw - 104);
      const h = vw <= 560 ? lgMin(660, vh - 96) : lgMin(660, vh - 112);
      if (w >= 100 && h >= 100) getDisplacementMap(w, h, vw <= 560 ? 24 : 28, 42);
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warmupPanelMap, { timeout: 1200 });
    else setTimeout(warmupPanelMap, 600);
  }
  let lgResizeTimer = null;
  if (typeof ResizeObserver === 'function' && lgDefs) {
    new ResizeObserver(() => {
      clearTimeout(lgResizeTimer);
      lgResizeTimer = setTimeout(() => {
        if (!panelGlassAnimating && !panel.hidden) updatePanelGlass();
      }, 150);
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
