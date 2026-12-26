  const DARK_VARS = `
    --fg:#f5f7fb;--fg-strong:#ffffff;--fg-body:rgba(245,248,255,.94);--fg-muted:rgba(226,232,245,.76);--fg-subtle:rgba(214,224,240,.64);--placeholder:rgba(205,216,235,.46);
    --panel-bg:radial-gradient(260px circle at var(--lg-mx,22%) var(--lg-my,8%),rgba(255,255,255,.18),transparent 70%),radial-gradient(ellipse 85% 42% at 14% 0%,rgba(255,255,255,.14),transparent 60%),radial-gradient(ellipse 65% 48% at 92% 96%,rgba(56,145,255,.24),transparent 66%),linear-gradient(155deg,rgba(16,20,30,.64) 0%,rgba(10,13,20,.56) 100%);
    --panel-filter:blur(24px) saturate(210%) brightness(.95);
    --panel-border:rgba(255,255,255,.32);
    --panel-shadow:inset 0 1.5px 1px rgba(255,255,255,.5),inset 0 -1.5px 1px rgba(255,255,255,.1),inset 1.5px 0 1px rgba(255,255,255,.24),inset -1.5px 0 1px rgba(120,190,255,.22),0 0 0 1px rgba(0,0,0,.36),0 26px 64px rgba(0,0,0,.5);
    --edge-top:rgba(16,20,30,.86);--edge-mid:rgba(16,20,30,.5);
    --divider:rgba(255,255,255,.12);
    --scroll-thumb:rgba(255,255,255,.32);--scroll-thumb-hover:rgba(255,255,255,.48);
    --surface:rgba(16,20,30,.58);--surface-border:rgba(255,255,255,.2);--surface-shadow:inset 0 1px 0 rgba(255,255,255,.24),0 6px 18px rgba(0,0,0,.2);
    --well:rgba(0,0,0,.22);--well-border:rgba(255,255,255,.13);
    --btn-bg:linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,.06));--btn-bg-hover:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,.12));--btn-border:rgba(255,255,255,.2);--btn-border-hover:rgba(255,255,255,.34);--btn-fg:#f8fafc;
    --btn-shadow:inset 0 1px 0 rgba(255,255,255,.24),0 2px 6px rgba(0,0,0,.2);
    --danger-bg:rgba(255,69,58,.18);--danger-bg-hover:rgba(255,69,58,.3);--danger-border:rgba(255,95,86,.42);--danger-border-hover:rgba(255,115,106,.6);--danger-fg:#ff9a92;--danger-fg-hover:#ffc0ba;
    --primary-bg:linear-gradient(160deg,rgba(48,148,255,.92),rgba(10,104,230,.86));--primary-bg-hover:linear-gradient(160deg,rgba(68,160,255,.96),rgba(20,118,242,.92));--primary-border:rgba(155,212,255,.5);--primary-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 6px 18px rgba(10,112,245,.36);--primary-shadow-hover:inset 0 1px 0 rgba(255,255,255,.5),0 8px 22px rgba(10,112,245,.46);
    --tabs-bg:rgba(0,0,0,.24);--tabs-border:rgba(255,255,255,.12);--tabs-shadow:inset 0 1px 2px rgba(0,0,0,.28);--tab-fg:rgba(235,242,255,.76);--tab-hover-bg:rgba(255,255,255,.1);--tab-active-bg:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,.12));--tab-active-fg:#ffffff;--tab-active-shadow:inset 0 1px 0 rgba(255,255,255,.36),0 2px 10px rgba(0,0,0,.28);
    --input-bg:rgba(0,0,0,.24);--input-bg-focus:rgba(0,0,0,.38);--input-border:rgba(255,255,255,.18);--opt-bg:#1c222e;
    --menu-bg:linear-gradient(155deg,rgba(32,39,54,.86),rgba(20,25,36,.82));--menu-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 0 0 1px rgba(0,0,0,.42),0 16px 36px rgba(0,0,0,.48);
    --focus-border:rgba(100,210,255,.78);--focus-ring:rgba(100,210,255,.22);
    --check-bg:rgba(0,0,0,.28);--check-border:rgba(255,255,255,.32);
    --switch-bg:rgba(255,255,255,.22);--switch-border:rgba(255,255,255,.18);--switch-thumb-shadow:0 2px 6px rgba(0,0,0,.32);
    --chip-sel-bg:rgba(10,132,255,.28);--chip-sel-border:rgba(110,214,255,.6);--chip-sel-fg:#cceeff;--chip-sel-shadow:inset 0 1px 0 rgba(255,255,255,.28);
    --step-bg:rgba(10,132,255,.28);--step-border:rgba(110,214,255,.42);--step-fg:#9be0ff;
    --accent-blue:#9adfff;--accent-blue-bg:rgba(100,210,255,.18);--accent-blue-border:rgba(100,210,255,.38);
    --accent-green:#96f2ae;--dot-green:#34c759;--accent-green-bg:rgba(52,199,89,.2);--accent-green-border:rgba(52,199,89,.42);
    --accent-amber:#ffe885;--dot-amber:#ffd60a;--accent-amber-bg:rgba(255,214,10,.18);--accent-amber-border:rgba(255,214,10,.42);
    --accent-red:#ffa8a2;--dot-red:#ff453a;--accent-red-bg:rgba(255,69,58,.2);--accent-red-border:rgba(255,69,58,.44);
    --json-bg:rgba(13,17,23,.78);--json-key:#79c0ff;--json-str:#7ee787;--json-num:#f2cc60;--json-bool:#ff7b72;--json-punct:rgba(201,209,217,.65);
    --neutral-bg:rgba(255,255,255,.12);--neutral-border:rgba(255,255,255,.18);--neutral-fg:rgba(240,245,255,.84);
    --card-bg:rgba(255,255,255,.065);--card-border:rgba(255,255,255,.15);
    --card-active-bg:linear-gradient(155deg,rgba(24,84,140,.32),rgba(255,255,255,.05));--card-active-border:rgba(110,214,255,.38);
    --card-success-bg:linear-gradient(155deg,rgba(28,108,58,.34),rgba(255,255,255,.05));--card-success-border:rgba(52,199,89,.46);
    --card-cancel-bg:rgba(255,255,255,.05);--card-cancel-border:rgba(255,255,255,.14);
    --card-recon-bg:linear-gradient(155deg,rgba(112,86,24,.34),rgba(255,255,255,.05));--card-recon-border:rgba(255,214,10,.46);
    --empty-bg:rgba(255,255,255,.05);--empty-border:rgba(255,255,255,.18);
    --bubble-bg:linear-gradient(155deg,rgba(36,42,58,.62),rgba(20,24,34,.52));--bubble-border:rgba(255,255,255,.26);--bubble-fg:#f8fafc;--bubble-shadow:inset 0 1.5px 1px rgba(255,255,255,.36),0 12px 32px rgba(0,0,0,.38);
    --bubble-ok-bg:linear-gradient(155deg,rgba(24,78,48,.66),rgba(14,44,28,.54));--bubble-ok-border:rgba(52,199,89,.52);--bubble-ok-fg:rgba(232,255,240,.98);
    --bubble-info-bg:linear-gradient(155deg,rgba(20,58,108,.86),rgba(14,38,76,.78));
    --bubble-warn-bg:linear-gradient(155deg,rgba(88,68,22,.66),rgba(48,36,12,.54));--bubble-warn-border:rgba(255,214,10,.48);--bubble-warn-fg:rgba(255,246,208,.98);
    --bubble-err-bg:linear-gradient(155deg,rgba(98,32,36,.68),rgba(52,16,20,.56));--bubble-err-border:rgba(255,69,58,.58);--bubble-err-fg:rgba(255,232,230,.98);
    --fab-bg:radial-gradient(circle at 28% 22%,rgba(255,255,255,.42),rgba(255,255,255,0) 54%),radial-gradient(circle at 78% 82%,rgba(80,170,255,.26),transparent 58%),linear-gradient(155deg,rgba(48,56,74,.32),rgba(18,22,30,.24));
    --fab-bg-hover:radial-gradient(circle at 28% 22%,rgba(255,255,255,.54),rgba(255,255,255,0) 56%),radial-gradient(circle at 78% 82%,rgba(80,170,255,.34),transparent 60%),linear-gradient(155deg,rgba(58,68,90,.42),rgba(22,28,38,.32));
    --fab-filter:blur(18px) saturate(230%) brightness(1.04);
    --fab-border:rgba(255,255,255,.34);--fab-border-hover:rgba(255,255,255,.5);--fab-fg:#ffffff;
    --fab-shadow:inset 0 1.5px 1.5px rgba(255,255,255,.56),inset 0 -2px 6px rgba(0,0,0,.28),0 14px 36px rgba(0,0,0,.42);
    --fab-shadow-hover:inset 0 1.5px 1.5px rgba(255,255,255,.68),inset 0 -2px 6px rgba(0,0,0,.28),0 18px 44px rgba(0,0,0,.5);
    --fab-rim:rgba(24,28,38,.86);
    --close-bg:rgba(255,255,255,.1);--close-bg-hover:rgba(255,255,255,.24);--close-border:rgba(255,255,255,.2);
    --um-backdrop:rgba(6,9,16,.54);
  `;
  const style = el('style', {}, `
    :host{
      all:initial;
      color-scheme:light dark;
      position:fixed;right:22px;bottom:22px;z-index:2147483640;
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
      font-size:13.5px;line-height:1.55;pointer-events:none;
      --fg:#111827;--fg-strong:#0b1220;--fg-body:#1e293b;--fg-muted:#3f4e63;--fg-subtle:#4e5e75;--placeholder:#6e7d92;
      --panel-bg:radial-gradient(260px circle at var(--lg-mx,22%) var(--lg-my,8%),rgba(255,255,255,.5),transparent 70%),radial-gradient(ellipse 85% 42% at 14% 0%,rgba(255,255,255,.56),transparent 60%),radial-gradient(ellipse 65% 48% at 92% 96%,rgba(110,185,255,.22),transparent 66%),linear-gradient(155deg,rgba(255,255,255,.42) 0%,rgba(238,245,255,.34) 100%);
      --panel-filter:blur(22px) saturate(210%) brightness(1.04);
      --panel-border:rgba(255,255,255,.8);
      --panel-shadow:inset 0 1.5px 1px rgba(255,255,255,.96),inset 0 -1.5px 1px rgba(15,23,42,.1),inset 1.5px 0 1px rgba(255,255,255,.76),inset -1.5px 0 1px rgba(150,205,255,.52),0 0 0 1px rgba(15,23,42,.1),0 24px 60px rgba(15,23,42,.2),0 6px 18px rgba(30,64,175,.08);
      --edge-top:rgba(246,250,255,.84);--edge-mid:rgba(246,250,255,.48);
      --divider:rgba(15,23,42,.08);
      --scroll-thumb:rgba(15,23,42,.24);--scroll-thumb-hover:rgba(15,23,42,.38);
      --surface:rgba(255,255,255,.68);--surface-border:rgba(255,255,255,.82);--surface-shadow:inset 0 1px 0 rgba(255,255,255,.94),0 0 0 1px rgba(15,23,42,.05),0 6px 18px rgba(15,23,42,.05);
      --well:rgba(255,255,255,.28);--well-border:rgba(15,23,42,.1);
      --btn-bg:linear-gradient(180deg,rgba(255,255,255,.74),rgba(244,248,255,.5));--btn-bg-hover:linear-gradient(180deg,rgba(255,255,255,.92),rgba(240,246,255,.72));--btn-border:rgba(255,255,255,.72);--btn-border-hover:rgba(15,23,42,.18);--btn-fg:#111827;
      --btn-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 1px rgba(15,23,42,.08),0 2px 6px rgba(15,23,42,.06);
      --danger-bg:rgba(239,68,68,.12);--danger-bg-hover:rgba(239,68,68,.2);--danger-border:rgba(220,38,38,.3);--danger-border-hover:rgba(220,38,38,.48);--danger-fg:#b91c1c;--danger-fg-hover:#991b1b;
      --primary-bg:linear-gradient(160deg,rgba(32,138,255,.92),rgba(0,102,230,.86));--primary-bg-hover:linear-gradient(160deg,rgba(52,150,255,.96),rgba(10,114,245,.92));--primary-border:rgba(255,255,255,.42);--primary-shadow:inset 0 1px 0 rgba(255,255,255,.48),0 6px 18px rgba(0,102,230,.3);--primary-shadow-hover:inset 0 1px 0 rgba(255,255,255,.56),0 8px 22px rgba(0,102,230,.38);
      --tabs-bg:rgba(15,23,42,.065);--tabs-border:rgba(255,255,255,.5);--tabs-shadow:inset 0 1px 2px rgba(15,23,42,.09);--tab-fg:#3f4e63;--tab-hover-bg:rgba(255,255,255,.36);--tab-active-bg:linear-gradient(180deg,rgba(255,255,255,.88),rgba(244,248,255,.68));--tab-active-fg:#0b1220;--tab-active-shadow:0 2px 10px rgba(15,23,42,.12),inset 0 1px 0 rgba(255,255,255,.98);
      --input-bg:rgba(255,255,255,.46);--input-bg-focus:rgba(255,255,255,.78);--input-border:rgba(15,23,42,.14);--opt-bg:#f8fafc;
      --menu-bg:linear-gradient(155deg,rgba(255,255,255,.84),rgba(242,247,255,.76));--menu-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 0 0 1px rgba(15,23,42,.08),0 14px 32px rgba(15,23,42,.18);
      --focus-border:rgba(0,122,255,.72);--focus-ring:rgba(0,122,255,.22);
      --check-bg:rgba(255,255,255,.62);--check-border:rgba(15,23,42,.26);
      --switch-bg:rgba(15,23,42,.18);--switch-border:rgba(255,255,255,.45);--switch-thumb-shadow:0 2px 6px rgba(15,23,42,.24);
      --chip-sel-bg:rgba(0,122,255,.15);--chip-sel-border:rgba(0,122,255,.46);--chip-sel-fg:#0052b3;--chip-sel-shadow:inset 0 1px 0 rgba(255,255,255,.65);
      --step-bg:rgba(0,122,255,.14);--step-border:rgba(0,122,255,.3);--step-fg:#0059c2;
      --accent-blue:#005ec2;--accent-blue-bg:rgba(0,122,255,.13);--accent-blue-border:rgba(0,122,255,.3);
      --accent-green:#146c35;--dot-green:#22c55e;--accent-green-bg:rgba(34,197,94,.16);--accent-green-border:rgba(22,163,74,.34);
      --accent-amber:#8c5d00;--dot-amber:#d97706;--accent-amber-bg:rgba(245,158,11,.16);--accent-amber-border:rgba(217,119,6,.34);
      --accent-red:#b91c1c;--dot-red:#dc2626;--accent-red-bg:rgba(239,68,68,.13);--accent-red-border:rgba(220,38,38,.32);
      --json-bg:#f6f8fa;--json-key:#0550ae;--json-str:#116329;--json-num:#9a6700;--json-bool:#cf222e;--json-punct:#64748b;
      --neutral-bg:rgba(15,23,42,.075);--neutral-border:rgba(15,23,42,.12);--neutral-fg:#3f4e63;
      --card-bg:rgba(255,255,255,.36);--card-border:rgba(255,255,255,.62);
      --card-active-bg:linear-gradient(155deg,rgba(219,238,255,.48),rgba(255,255,255,.3));--card-active-border:rgba(0,122,255,.36);
      --card-success-bg:linear-gradient(155deg,rgba(214,248,226,.5),rgba(255,255,255,.3));--card-success-border:rgba(22,163,74,.38);
      --card-cancel-bg:rgba(241,245,252,.36);--card-cancel-border:rgba(255,255,255,.52);
      --card-recon-bg:linear-gradient(155deg,rgba(255,244,210,.52),rgba(255,255,255,.32));--card-recon-border:rgba(217,119,6,.4);
      --empty-bg:rgba(255,255,255,.22);--empty-border:rgba(15,23,42,.16);
      --bubble-bg:linear-gradient(155deg,rgba(255,255,255,.62),rgba(240,246,255,.48));--bubble-border:rgba(255,255,255,.74);--bubble-fg:#111827;--bubble-shadow:inset 0 1.5px 1px rgba(255,255,255,.94),0 0 0 1px rgba(15,23,42,.08),0 12px 30px rgba(15,23,42,.16);
      --bubble-info-bg:linear-gradient(155deg,rgba(232,244,255,.9),rgba(214,234,255,.8));
      --bubble-ok-bg:linear-gradient(155deg,rgba(220,252,231,.68),rgba(205,246,220,.52));--bubble-ok-border:rgba(22,163,74,.4);--bubble-ok-fg:#14532d;
      --bubble-warn-bg:linear-gradient(155deg,rgba(255,246,214,.7),rgba(254,236,184,.54));--bubble-warn-border:rgba(217,119,6,.42);--bubble-warn-fg:#78350f;
      --bubble-err-bg:linear-gradient(155deg,rgba(254,226,226,.7),rgba(254,208,208,.56));--bubble-err-border:rgba(220,38,38,.42);--bubble-err-fg:#7f1d1d;
      --fab-bg:radial-gradient(circle at 28% 22%,rgba(255,255,255,.72),rgba(255,255,255,0) 52%),radial-gradient(circle at 78% 82%,rgba(110,190,255,.26),transparent 58%),linear-gradient(155deg,rgba(255,255,255,.22),rgba(230,242,255,.12));
      --fab-bg-hover:radial-gradient(circle at 28% 22%,rgba(255,255,255,.88),rgba(255,255,255,0) 56%),radial-gradient(circle at 78% 82%,rgba(110,190,255,.36),transparent 60%),linear-gradient(155deg,rgba(255,255,255,.34),rgba(224,238,255,.2));
      --fab-filter:blur(18px) saturate(230%) brightness(1.06);
      --fab-border:rgba(255,255,255,.78);--fab-border-hover:rgba(255,255,255,.95);--fab-fg:#111827;
      --fab-shadow:inset 0 1.5px 1.5px rgba(255,255,255,.98),inset 0 -2px 6px rgba(30,64,175,.1),0 0 0 1px rgba(15,23,42,.1),0 14px 34px rgba(15,23,42,.18);
      --fab-shadow-hover:inset 0 1.5px 1.5px #fff,inset 0 -2px 6px rgba(30,64,175,.12),0 0 0 1px rgba(15,23,42,.12),0 18px 40px rgba(15,23,42,.24);
      --fab-rim:rgba(255,255,255,.92);
      --close-bg:rgba(255,255,255,.42);--close-bg-hover:rgba(255,255,255,.76);--close-border:rgba(255,255,255,.68);
      --um-backdrop:rgba(15,23,42,.28);
      color:var(--fg);
    }
    :host([data-theme="light"]){color-scheme:light}
    :host([data-theme="dark"]){color-scheme:dark;${DARK_VARS}}
    @media(prefers-color-scheme:dark){
      :host(:not([data-theme="light"])){${DARK_VARS}}
    }
    *,*::before,*::after{box-sizing:border-box}
    [hidden]{display:none!important}
    button,input,select{font:inherit}
    button{cursor:pointer;border:1px solid var(--btn-border);border-radius:9999px;padding:6px 13px;background:var(--btn-bg);color:var(--btn-fg);box-shadow:var(--btn-shadow);transition:background .18s ease,border-color .18s ease,color .18s ease,transform .16s cubic-bezier(.22,1,.36,1),box-shadow .18s ease}
    button:hover:not(:disabled){background:var(--btn-bg-hover);border-color:var(--btn-border-hover)}
    button:active:not(:disabled){transform:scale(.96)}
    button:disabled{opacity:.45;cursor:not-allowed}
    button:focus-visible,input:focus-visible,select:focus-visible{outline:none;box-shadow:0 0 0 3px var(--focus-ring)}
    .primary{background:var(--primary-bg);border-color:var(--primary-border);color:#fff;font-weight:600;box-shadow:var(--primary-shadow)}
    .primary:hover:not(:disabled){background:var(--primary-bg-hover);border-color:var(--primary-border);box-shadow:var(--primary-shadow-hover)}
    .danger{background:var(--danger-bg);border-color:var(--danger-border);color:var(--danger-fg)}
    .danger:hover:not(:disabled){background:var(--danger-bg-hover);border-color:var(--danger-border-hover);color:var(--danger-fg-hover)}

    .root{display:flex;flex-direction:column;align-items:flex-end;gap:12px;pointer-events:none}

    /* 悬浮聊天气泡通知栈（折叠态） */
    .chat-stack{position:fixed;right:22px;bottom:92px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:340px;pointer-events:none}
    .bubble{pointer-events:auto;cursor:pointer;max-width:340px;padding:9px 15px;border-radius:20px 20px 7px 20px;font-size:12.5px;font-weight:500;line-height:1.45;letter-spacing:.01em;color:var(--bubble-fg);background:var(--bubble-bg);backdrop-filter:blur(24px) saturate(220%);-webkit-backdrop-filter:blur(24px) saturate(220%);border:1px solid var(--bubble-border);box-shadow:var(--bubble-shadow);word-break:break-word;transform-origin:bottom right;animation:bubbleIn .28s cubic-bezier(.22,1,.36,1) forwards}
    .bubble.out{animation:bubbleToFab .36s cubic-bezier(.4,0,.2,1) forwards}
    .bubble.kind-info{border-color:var(--accent-blue-border);background:var(--bubble-info-bg);color:var(--accent-blue)}
    .bubble.kind-ok{border-color:var(--bubble-ok-border);background:var(--bubble-ok-bg);color:var(--bubble-ok-fg)}
    .bubble.kind-warn{border-color:var(--bubble-warn-border);background:var(--bubble-warn-bg);color:var(--bubble-warn-fg)}
    .bubble.kind-error{border-color:var(--bubble-err-border);background:var(--bubble-err-bg);color:var(--bubble-err-fg)}
    @keyframes bubbleIn{from{opacity:0;transform:translateY(10px) scale(.92)}to{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes bubbleToFab{0%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(34px) scale(.28)}}

    /* 展开态通知浮层（展示后飞入“运行日志”页签） */
    .notice-layer{position:fixed;inset:0;z-index:2147483647;pointer-events:none}
    .notice-toast{position:fixed;pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:8px;max-width:min(680px,calc(100vw - 64px));padding:8px 14px;border-radius:14px;font-size:12.5px;font-weight:500;line-height:1.45;color:var(--bubble-fg);background:var(--bubble-bg);backdrop-filter:blur(24px) saturate(220%);-webkit-backdrop-filter:blur(24px) saturate(220%);border:1px solid var(--bubble-border);box-shadow:var(--bubble-shadow);word-break:break-word;transform-origin:center center;animation:noticeIn .26s cubic-bezier(.22,1,.36,1) forwards;transition:transform .54s cubic-bezier(.5,.02,.24,1),opacity .48s cubic-bezier(.4,0,.2,1)}
    .notice-toast.kind-info{border-color:var(--accent-blue-border);background:var(--bubble-info-bg);color:var(--accent-blue)}
    .notice-toast.kind-ok{border-color:var(--bubble-ok-border);background:var(--bubble-ok-bg);color:var(--bubble-ok-fg)}
    .notice-toast.kind-warn{border-color:var(--bubble-warn-border);background:var(--bubble-warn-bg);color:var(--bubble-warn-fg)}
    .notice-toast.kind-error{border-color:var(--bubble-err-border);background:var(--bubble-err-bg);color:var(--bubble-err-fg)}
    .notice-toast.flying{pointer-events:none;animation:none}
    .notice-dot{width:7px;height:7px;border-radius:50%;flex:none;background:#8e8e93}
    .notice-toast.kind-info .notice-dot{background:#0a84ff;box-shadow:0 0 7px rgba(10,132,255,.6)}
    .notice-toast.kind-ok .notice-dot{background:var(--dot-green);box-shadow:0 0 7px var(--dot-green)}
    .notice-toast.kind-warn .notice-dot{background:var(--dot-amber);box-shadow:0 0 7px var(--dot-amber)}
    .notice-toast.kind-error .notice-dot{background:var(--dot-red);box-shadow:0 0 7px var(--dot-red)}
    @keyframes noticeIn{from{opacity:0;transform:translate(-50%,-10px) scale(.94)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
    @keyframes logTabPulse{0%{box-shadow:0 0 0 0 rgba(10,132,255,.45)}55%{box-shadow:0 0 0 7px rgba(10,132,255,.16)}100%{box-shadow:0 0 0 0 rgba(10,132,255,0)}}
    .tabs button.tab-log-hit{animation:logTabPulse .56s cubic-bezier(.22,1,.36,1)}

    /* Liquid Glass 固定尺寸展开面板（桌面端右下角停靠气泡左上角，macOS 弹性缩放动画） */
    .panel{position:relative;margin-right:66px;margin-bottom:-2px;width:min(980px,calc(100vw - 104px));height:min(660px,calc(100vh - 112px));overflow:hidden;padding:0;border-radius:28px;color:var(--fg);background:var(--panel-bg);backdrop-filter:var(--panel-filter);-webkit-backdrop-filter:var(--panel-filter);border:1px solid var(--panel-border);box-shadow:var(--panel-shadow);pointer-events:auto;transform-origin:calc(100% + 38px) calc(100% + 38px);opacity:0;transform:translate3d(18px,20px,0) scale(.18,.14)}
    .root.open .panel{animation:panelMacOpen .44s cubic-bezier(.22,1,.36,1) forwards;will-change:transform,opacity}
    .root.closing .panel{animation:panelMacClose .26s cubic-bezier(.4,0,.85,.25) forwards;pointer-events:none;will-change:transform,opacity}
    .panel > .top,.panel > .panel-body{opacity:0;transform:translate3d(0,6px,0);transition:opacity .12s ease,transform .12s ease}
    .root.open .panel > .top,.root.open .panel > .panel-body{opacity:1;transform:translate3d(0,0,0);transition:opacity .26s cubic-bezier(.22,1,.36,1) .1s,transform .32s cubic-bezier(.22,1,.36,1) .08s}
    .root.closing .panel > .top,.root.closing .panel > .panel-body{opacity:0;transform:translate3d(4px,6px,0);transition:opacity .1s ease,transform .12s ease}
    @keyframes panelMacOpen{
      0%{opacity:0;transform:translate3d(18px,20px,0) scale(.18,.14);border-radius:160px}
      38%{opacity:1}
      74%{opacity:1;transform:translate3d(-2px,-2px,0) scale(1.012,1.012);border-radius:28px}
      100%{opacity:1;transform:translate3d(0,0,0) scale(1,1);border-radius:28px}
    }
    @keyframes panelMacClose{
      0%{opacity:1;transform:translate3d(0,0,0) scale(1,1);border-radius:28px}
      65%{opacity:.88}
      100%{opacity:0;transform:translate3d(18px,20px,0) scale(.16,.12);border-radius:160px}
    }
    .panel-body{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable;padding:110px 16px 14px;scroll-padding-top:110px;scrollbar-width:thin;scrollbar-color:var(--scroll-thumb) transparent}
    .panel-body::-webkit-scrollbar,.picks::-webkit-scrollbar,.driver-choices::-webkit-scrollbar{width:6px;height:6px}
    .panel-body::-webkit-scrollbar-thumb,.picks::-webkit-scrollbar-thumb,.driver-choices::-webkit-scrollbar-thumb{background:var(--scroll-thumb);border-radius:9999px}
    .panel-body::-webkit-scrollbar-thumb:hover,.picks::-webkit-scrollbar-thumb:hover,.driver-choices::-webkit-scrollbar-thumb:hover{background:var(--scroll-thumb-hover)}
    .panel-body::-webkit-scrollbar-track{background:transparent;margin:20px 0}
    .picks::-webkit-scrollbar-track,.driver-choices::-webkit-scrollbar-track{background:transparent}

    /* 渐进式高斯模糊悬浮顶栏（随滚动渐显，顶部不模糊，滚入后于子功能栏下方柔和收尾） */
    .top{position:absolute;top:0;left:0;right:0;z-index:5;padding:12px 16px 10px;background:none;border:0;box-shadow:none;pointer-events:none}
    .top > .head,.top > .header-meta,.top > .tabs{position:relative;z-index:2;pointer-events:auto}
    .top-edge{position:absolute;top:0;left:0;right:0;height:calc(100% + 44px);z-index:0;pointer-events:none;border-radius:28px 28px 0 0;overflow:hidden}
    .top-edge-layer{position:absolute;inset:0;pointer-events:none;opacity:var(--edge-opacity,0);transition:opacity .12s linear}
    .top-edge-b1{backdrop-filter:blur(26px) saturate(190%);-webkit-backdrop-filter:blur(26px) saturate(190%);mask-image:linear-gradient(to bottom,#000 0%,#000 44%,transparent 72%);-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 44%,transparent 72%)}
    .top-edge-b2{backdrop-filter:blur(14px) saturate(170%);-webkit-backdrop-filter:blur(14px) saturate(170%);mask-image:linear-gradient(to bottom,#000 0%,#000 60%,transparent 86%);-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 60%,transparent 86%)}
    .top-edge-b3{backdrop-filter:blur(5px) saturate(145%);-webkit-backdrop-filter:blur(5px) saturate(145%);mask-image:linear-gradient(to bottom,#000 0%,#000 72%,transparent 100%);-webkit-mask-image:linear-gradient(to bottom,#000 0%,#000 72%,transparent 100%)}
    .top-edge-wash{background:linear-gradient(to bottom,var(--edge-top) 0%,var(--edge-mid) 54%,transparent 100%)}
    .head,.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .head strong{font-size:15px;font-weight:650;letter-spacing:-.01em;color:var(--fg-strong)}
    .title-group{display:inline-flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap}
    .ver-pill{position:relative;display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:600;line-height:1.35;font-variant-numeric:tabular-nums;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--fg-muted);box-shadow:none;white-space:nowrap;cursor:pointer;transition:background-color .16s ease,border-color .16s ease,color .16s ease,transform .16s cubic-bezier(.22,1,.36,1)}
    .ver-pill:hover:not(:disabled){background:var(--btn-bg-hover);border-color:var(--focus-border);color:var(--accent-blue);transform:translateY(-1px)}
    .ver-pill:active:not(:disabled){transform:scale(.95)}
    .ver-pill.alpha{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber);text-transform:lowercase;letter-spacing:.02em}
    .ver-pill.alpha:hover:not(:disabled){background:var(--accent-amber-bg);border-color:var(--dot-amber);color:var(--accent-amber);filter:brightness(1.06)}
    .ver-pill.has-update::after{content:"";position:absolute;top:-2px;right:-2px;width:8px;height:8px;border-radius:9999px;background:var(--dot-red);box-shadow:0 0 0 2px var(--fab-rim),0 0 7px var(--dot-red)}
    .status-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg);white-space:nowrap}
    .status-pill-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:#8e8e93}
    .status-pill.ok{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .status-pill.ok .status-pill-dot{background:var(--dot-green);box-shadow:0 0 7px var(--dot-green)}
    .status-pill.warn{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .status-pill.warn .status-pill-dot{background:var(--dot-amber);box-shadow:0 0 7px var(--dot-amber)}
    .status-pill.err{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .status-pill.err .status-pill-dot{background:var(--dot-red);box-shadow:0 0 7px var(--dot-red);animation:dotPulse 1.8s ease-in-out infinite}
    .bi{display:inline-block;flex:none;vertical-align:middle}
    .btn-with-icon{display:inline-flex;align-items:center;justify-content:center;gap:6px}
    .head-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
    .repo-pill{height:28px;padding:0 11px;border-radius:9999px;border:1px solid var(--close-border);background:var(--close-bg);color:var(--fg-body);display:inline-flex;align-items:center;gap:6px;flex-shrink:0;text-decoration:none;font-size:12px;font-weight:500;white-space:nowrap;transition:background-color .16s ease,border-color .16s ease,color .16s ease,transform .16s cubic-bezier(.22,1,.36,1)}
    .repo-pill:hover{background:var(--close-bg-hover);border-color:var(--focus-border);color:var(--accent-blue);transform:translateY(-1px)}
    .close-btn{width:28px;height:28px;padding:0;border-radius:9999px;border:1px solid var(--close-border);background:var(--close-bg);color:var(--fg-body);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;transition:background-color .16s ease,color .16s ease,transform .16s cubic-bezier(.22,1,.36,1)}
    .close-btn:hover:not(:disabled){background:var(--close-bg-hover);color:var(--fg-strong);transform:scale(1.06)}
    .header-meta{margin-top:4px;display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .sub-caption{color:var(--fg-subtle);font-size:11.5px}
    .status-line{color:var(--fg-muted);font-size:12px;font-variant-numeric:tabular-nums}

    /* 分段胶囊导航 */
    .tabs{position:relative;display:grid;grid-template-columns:repeat(8,1fr);margin:9px 0 0;padding:4px;border-radius:9999px;background:var(--tabs-bg);border:1px solid var(--tabs-border);box-shadow:var(--tabs-shadow);user-select:none}
    .tabs-thumb,.seg-thumb{position:absolute;top:4px;left:4px;height:calc(100% - 8px);border-radius:9999px;background:var(--tab-active-bg);box-shadow:var(--tab-active-shadow);transition:transform .26s cubic-bezier(.22,1,.36,1);pointer-events:none}
    .tabs-thumb{width:calc((100% - 8px) / 8)}
    .tabs button{position:relative;z-index:1;min-width:0;border:0;box-shadow:none;border-radius:9999px;padding:6px 4px;background:transparent;color:var(--tab-fg);font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;gap:4px}
    .tabs button span{min-width:0;overflow:hidden;text-overflow:ellipsis}
    .tabs button .bi{opacity:.78;transition:opacity .18s ease}
    .tabs button.selected .bi,.tabs button:hover:not(:disabled) .bi{opacity:1}
    .tabs button:hover:not(:disabled){background:transparent;color:var(--fg-strong)}
    .tabs button.selected{color:var(--tab-active-fg);font-weight:600}
    .tabs button:active:not(:disabled){transform:none}

    /* 内联提示栏 */
    .notice{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;border-radius:14px;padding:8px 12px;margin:10px 0 0;font-size:12.5px;line-height:1.45;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);white-space:pre-wrap;overflow-wrap:anywhere}
    .notice.kind-ok{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .notice.kind-error{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .notice-close{width:20px;height:20px;padding:0;border:0;border-radius:9999px;background:transparent;color:inherit;opacity:.75;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
    .notice-close:hover:not(:disabled){background:var(--neutral-bg);opacity:1}

    /* 统计玻璃卡 */
    .profile-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;flex-wrap:wrap}
    .profile-toolbar .muted{margin:0}
    .profile-toolbar button{padding:4px 12px;font-size:12px}
    .profile-wallet-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 10px}
    .profile-wallet-card{padding:11px 10px;border-radius:16px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow);display:flex;flex-direction:column;gap:3px;min-width:0}
    .profile-wallet-val{font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--fg-strong);line-height:1.25;min-height:1.25em;overflow-wrap:anywhere}
    .profile-wallet-card.tone-blue .profile-wallet-val{color:var(--accent-blue)}
    .profile-wallet-card.tone-green .profile-wallet-val{color:var(--accent-green)}
    .profile-wallet-lbl{font-size:11px;color:var(--fg-muted)}
    .profile-sections{display:flex;flex-direction:column;gap:10px}
    .profile-sections .section{margin:0;padding:12px 14px}
    .profile-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:6px}
    .profile-field{background:var(--well);border:1px solid var(--well-border);border-radius:12px;padding:7px 10px;min-width:0;display:flex;flex-direction:column;gap:3px}
    .profile-field.span-2{grid-column:1 / -1}
    .profile-lbl{font-size:11px;color:var(--fg-subtle);line-height:1.2}
    .profile-val{font-size:12.5px;font-weight:550;color:var(--fg-strong);line-height:1.35;min-height:1.35em;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;display:flex;align-items:center}
    .profile-val.mono{font:11.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-body);min-height:1.35em}
    .profile-badge{display:inline-flex;align-items:center;padding:1px 8px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg);white-space:nowrap}
    .profile-badge.tone-ok{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .profile-badge.tone-blue{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .profile-empty{display:grid;grid-template-columns:minmax(0,1fr) 316px;align-items:center;gap:32px;max-width:780px;min-height:368px;margin:18px auto 0;padding:30px 32px;border-radius:22px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow)}
    .profile-empty-info{display:flex;flex-direction:column;align-items:flex-start;gap:11px;text-align:left;min-width:0}
    .profile-empty-info > .bi{color:var(--accent-blue);opacity:.9}
    .profile-empty-info strong{font-size:19px;font-weight:700;color:var(--fg-strong);letter-spacing:-.01em}
    .profile-empty-info p{margin:0;font-size:12.5px;line-height:1.65;color:var(--fg-muted);max-width:340px}
    .profile-empty-actions{display:flex;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap}
    .profile-empty-actions a.btn-link{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:8px 17px;border-radius:9999px;text-decoration:none;font-size:12.5px;font-weight:600;background:var(--primary-bg);border:1px solid var(--primary-border);box-shadow:var(--primary-shadow);color:#fff;white-space:nowrap}
    .profile-empty-actions a.btn-link:hover{background:var(--primary-bg-hover)}
    .profile-empty-actions button{padding:8px 15px;font-size:12.5px}
    .profile-wx-card{display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 18px 16px;border-radius:18px;background:var(--well);border:1px solid var(--well-border);text-align:center}
    .profile-wx-head{display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:650;color:var(--fg-strong)}
    .profile-wx-head .bi{color:var(--accent-green)}
    .profile-wx-sub{font-size:11.5px;color:var(--fg-muted);margin:-4px 0 2px}
    .profile-wx-qr-frame{position:relative;width:184px;height:184px;border-radius:14px;background:#fff;border:1px solid rgba(15,23,42,.12);padding:8px;display:flex;align-items:center;justify-content:center;overflow:hidden;box-shadow:0 4px 14px rgba(15,23,42,.08)}
    .profile-wx-qr-frame img{width:100%;height:100%;object-fit:contain;display:block;border-radius:8px}
    .profile-wx-qr-frame img[hidden]{display:none}
    .profile-wx-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:14px;background:rgba(255,255,255,.94);color:#334155;font-size:12px;line-height:1.45;font-weight:550}
    .profile-wx-overlay[hidden]{display:none}
    .profile-wx-overlay button{padding:5px 12px;font-size:12px}
    .profile-wx-status{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:550;color:var(--fg-muted);min-height:18px}
    .profile-wx-status.tone-ok{color:var(--accent-green)}
    .profile-wx-status.tone-err{color:var(--accent-red)}
    .profile-wx-dot{width:6px;height:6px;border-radius:50%;background:var(--dot-green);box-shadow:0 0 6px var(--dot-green);animation:dotPulse 1.8s ease-in-out infinite}
    .profile-wx-dot[hidden]{display:none}
    .profile-wx-spinner{width:22px;height:22px;border-radius:50%;border:2.5px solid rgba(37,99,235,.18);border-top-color:#2563eb;animation:adlhSpin .75s linear infinite}
    .profile-wx-refresh{padding:5px 12px;font-size:11.5px}
    .profile-sync-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;margin:0 0 10px;border-radius:12px;background:var(--accent-green-bg);border:1px solid var(--accent-green-border);color:var(--accent-green);font-size:12px;flex-wrap:wrap}
    .profile-sync-banner button{padding:4px 11px;font-size:11.5px}
    .profile-warn{padding:8px 12px;margin:0 0 10px;border-radius:12px;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);font-size:12px}
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:2px 0 12px}
    .stat-card{padding:10px 8px;border-radius:18px;text-align:center;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow)}
    .stat-val{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--fg-strong);line-height:1.2}
    .stat-card.active .stat-val{color:var(--accent-blue)}
    .stat-card.success .stat-val{color:var(--accent-green)}
    .stat-card.cancelled .stat-val{color:var(--fg-muted)}
    .stat-label{margin-top:2px;font-size:11px;color:var(--fg-muted)}

    /* 内凹玻璃分组 */
    .section{background:var(--surface);border:1px solid var(--surface-border);border-radius:20px;padding:14px;margin:12px 0;min-width:0;box-shadow:var(--surface-shadow)}
    .section-title{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;margin:0 0 6px;color:var(--fg-strong)}
    .section-title + .muted{margin:0 0 10px}
    .step{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border-radius:9999px;background:var(--step-bg);border:1px solid var(--step-border);color:var(--step-fg);font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums}
    .section .picks{margin:10px 0}
    .section label:last-child{margin-bottom:0}
    .section .grid label{margin:6px 0}
    .section fieldset{border:0;padding:0;margin:0;min-width:0}
    .section fieldset:disabled{opacity:.66}
    .section-footer{border-top:1px solid var(--divider);padding-top:12px;margin-top:12px}
    .section-footer button{width:100%;padding:10px 16px;font-size:13.5px}
    .picker-title{color:var(--fg-muted);font-size:11.5px;font-weight:500}
    .muted{color:var(--fg-muted);font-size:12px;line-height:1.5;white-space:pre-line;margin:4px 0}

    /* 表单控件 */
    label{display:flex;flex-direction:column;gap:5px;margin:10px 0}
    .field-label{font-size:11.5px;font-weight:500;color:var(--fg-muted);padding-left:6px}
    input,select{width:100%;border:1px solid var(--input-border);border-radius:12px;padding:7px 12px;background:var(--input-bg);color:var(--fg);font-size:13px;outline:none;transition:border-color .18s ease,background-color .18s ease,box-shadow .18s ease;font-variant-numeric:tabular-nums}
    input::placeholder{color:var(--placeholder)}
    input:focus,select:focus{border-color:var(--focus-border);background-color:var(--input-bg-focus);box-shadow:0 0 0 3px var(--focus-ring)}
    input:disabled,select:disabled{opacity:.5;cursor:not-allowed}
    select{cursor:pointer;padding-right:10px}
    select option{background:var(--opt-bg);color:var(--fg)}
    input[type=checkbox]{appearance:none;-webkit-appearance:none;width:16px;height:16px;margin:0;padding:0;border-radius:5px;border:1px solid var(--check-border);background:var(--check-bg);cursor:pointer;flex:none;transition:background-color .16s ease,border-color .16s ease}
    input[type=checkbox]:hover:not(:disabled){border-color:var(--focus-border)}
    input[type=checkbox]:checked{border-color:#0a84ff;background:#0a84ff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23ffffff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='2.2 6.4 4.8 9 9.8 3.2'/%3E%3C/svg%3E") center/11px 11px no-repeat}

    /* iOS 胶囊开关 */
    .switch-row{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;margin:8px 0;padding:3px 4px;cursor:pointer;user-select:none}
    .switch-text{font-size:13px;color:var(--fg-body)}
    .switch{position:relative;display:inline-block;width:42px;height:24px;flex-shrink:0}
    .switch input{opacity:0;width:0;height:0;position:absolute;margin:0}
    .slider{position:absolute;inset:0;border-radius:9999px;background:var(--switch-bg);border:1px solid var(--switch-border);transition:background .22s ease,border-color .22s ease}
    .slider::before{content:"";position:absolute;width:18px;height:18px;left:2px;top:2px;border-radius:9999px;background:#fff;box-shadow:var(--switch-thumb-shadow);transition:transform .24s cubic-bezier(.22,1,.36,1)}
    .switch input:checked + .slider{background:#34c759;border-color:rgba(255,255,255,.24)}
    .switch input:checked + .slider::before{transform:translateX(18px)}
    .switch input:focus-visible + .slider{box-shadow:0 0 0 3px var(--focus-ring)}

    /* 选择器与实例卡片 */
    .check{display:flex;flex-direction:row;align-items:center;margin:8px 0;cursor:pointer}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .picks{display:flex;gap:7px;flex-wrap:wrap;max-height:164px;overflow-y:auto;padding:2px 0}
    .picks button{padding:5px 12px;font-size:12.5px;border-radius:9999px;background:var(--btn-bg);border-color:var(--btn-border)}
    .picks button.selected{background:var(--chip-sel-bg);border-color:var(--chip-sel-border);color:var(--chip-sel-fg);font-weight:600;box-shadow:var(--chip-sel-shadow)}
    .ordered-list{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px}
    .ordered-list:empty{display:none}
    .ordered{margin:0;display:inline-flex;gap:6px;align-items:center;background:var(--well);border:1px solid var(--well-border);border-radius:9999px;padding:3px 7px 3px 4px;font-size:12px;color:var(--fg-body);cursor:default;user-select:none;-webkit-user-select:none;touch-action:none;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease,opacity .16s ease}
    .ordered-list.draggable .ordered{cursor:grab}
    .ordered-list.draggable .ordered:hover{border-color:var(--focus-border);background:var(--btn-bg-hover)}
    .ordered:focus-visible{outline:none;border-color:var(--focus-border);box-shadow:0 0 0 3px var(--focus-ring)}
    .ordered.drag-placeholder{opacity:.28;border-style:dashed;border-color:var(--focus-border);background:transparent}
    .ordered.drag-ghost{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;cursor:grabbing!important;opacity:.96;border-color:var(--chip-sel-border);background:var(--chip-sel-bg);color:var(--chip-sel-fg);backdrop-filter:blur(14px) saturate(180%);-webkit-backdrop-filter:blur(14px) saturate(180%);box-shadow:0 12px 28px rgba(15,23,42,.24);will-change:transform;transition:none}
    .ordered .bi{color:var(--fg-subtle);opacity:.65}
    .ordered.drag-ghost .bi{color:currentColor;opacity:.88}
    .ordered-idx{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:9999px;background:var(--accent-blue-bg);color:var(--accent-blue);font-size:10.5px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}
    .ordered-name{color:inherit;white-space:nowrap}
    /* 创建新实例竖向渐进式步骤流 */
    .create-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;flex-wrap:wrap}
    .create-bar .seg-control{flex:0 0 264px;padding:3px}
    .create-bar .seg-thumb{top:3px;left:3px;height:calc(100% - 6px);width:calc((100% - 6px) / 2)}
    .create-bar .seg-control button{padding:5px 12px;font-size:12.5px}
    .create-bar .new-lead{flex:1 1 240px;margin:0;font-size:11.5px;color:var(--fg-subtle);text-align:right}
    .new-flow{display:flex;flex-direction:column}
    .step-reveal{display:grid;grid-template-rows:0fr;opacity:0;transform:translateY(-10px);margin-top:0;pointer-events:none;transition:grid-template-rows .36s cubic-bezier(.22,1,.36,1),opacity .28s ease,transform .34s cubic-bezier(.22,1,.36,1),margin-top .36s cubic-bezier(.22,1,.36,1)}
    .step-reveal > .step-reveal-inner{overflow:hidden;min-height:0}
    .step-reveal.revealed{grid-template-rows:1fr;opacity:1;transform:translateY(0);margin-top:10px;pointer-events:auto}
    .new-card{display:flex;flex-direction:column;gap:0;margin:0;padding:13px 16px;border-radius:18px}
    .new-step-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap}
    .new-step-head .section-title{margin:0;font-size:13.5px}
    .new-step-head .muted{margin:0;font-size:11.5px;color:var(--fg-subtle);text-align:right}
    .new-card .picker-title{display:none}
    .new-card .picks{margin:0;max-height:132px;gap:7px}
    .new-card .picks button{padding:5px 12px;font-size:12.5px}
    .new-card .ordered-list{margin-top:8px}
    .new-card .muted{font-size:11.5px;line-height:1.4;margin:3px 0 0}
    .new-card fieldset{border:0;padding:0;margin:0;min-width:0}
    .new-card fieldset:disabled{opacity:.6}
    .filter-group{padding:10px 0}
    .filter-group:first-child{padding-top:0}
    .filter-group:last-child{padding-bottom:0}
    .filter-group + .filter-group{border-top:1px solid var(--divider)}
    .filter-group-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap}
    .filter-group-title{font-size:11.5px;font-weight:600;color:var(--fg-subtle);letter-spacing:.02em}
    .filter-group-head .muted{margin:0;font-size:11px;color:var(--fg-subtle)}
    .compute-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
    .pair-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .new-card label{margin:0;gap:4px}
    .new-card .field-label{font-size:11.5px;padding-left:4px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .new-card input,.new-card select{padding:6px 11px;font-size:13px;border-radius:11px}
    .new-card .driver-choices{grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px;margin:6px 0 0;max-height:92px;overflow-y:auto}
    .new-card .driver-choices label.check{min-height:30px;padding:4px 9px;font-size:12px;border-radius:10px}
    .driver-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:end}
    .driver-row:has(> :nth-child(2)[hidden]){grid-template-columns:1fr}
    .image-grid{display:grid;grid-template-columns:160px minmax(0,1fr);gap:10px}
    .image-top-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .image-source-group{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .image-source-group .field-label{padding-left:2px;white-space:nowrap}
    .image-path-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:9999px;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue);font-size:11.5px;font-weight:600;max-width:100%;overflow-wrap:anywhere}
    .image-path-pill[hidden]{display:none}
    .image-cascade{display:flex;flex-direction:column;gap:8px;margin-top:10px}
    .image-cascade[hidden],.image-priv-wrap[hidden]{display:none}
    .image-level-row{display:flex;flex-direction:column;gap:4px;padding-top:8px;border-top:1px solid var(--divider)}
    .image-level-row .field-label,.image-priv-wrap .field-label{padding-left:2px}
    .image-priv-wrap{display:flex;flex-direction:column;gap:4px;margin-top:10px;padding-top:8px;border-top:1px solid var(--divider)}
    .new-submit-card{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:nowrap;margin:0;padding:11px 16px;border-radius:18px}
    .new-submit-card input{flex:1;min-width:0;padding:7px 13px;border-radius:12px;font-size:13px}
    .new-submit-meta{font-size:11.5px;color:var(--fg-subtle);white-space:nowrap;flex:none}
    .new-submit-card button{flex:none;padding:8px 22px;font-size:13px;white-space:nowrap}
    .new-submit-card button.btn-cancel-edit{padding:8px 15px}
    .new-submit-card button[hidden]{display:none}
    .edit-task-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;padding:10px 14px;border-radius:16px;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue);flex-wrap:wrap}
    .edit-task-banner[hidden]{display:none}
    .edit-banner-info{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 260px}
    .edit-banner-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:12.5px}
    .edit-banner-title{font-weight:650;color:var(--fg-strong);overflow-wrap:anywhere}
    .edit-banner-hint{font-size:11.5px;color:var(--fg-muted);line-height:1.4}
    .edit-task-banner button{padding:5px 12px;font-size:12px;flex:none}
    .edit-other-flow{display:flex;flex-direction:column;gap:10px}
    .edit-other-flow .section{margin:0}
    .edit-readonly-box{display:flex;flex-direction:column;gap:3px;padding:9px 12px;border-radius:13px;background:var(--well);border:1px solid var(--well-border);margin:8px 0}
    .edit-warn-note{margin:8px 0 0;padding:7px 10px;border-radius:12px;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);font-size:11.5px;line-height:1.45}
    .edit-warn-note[hidden]{display:none}
    .instance-option{background:var(--well);border:1px solid var(--well-border);border-radius:14px;padding:10px 12px;gap:10px;transition:background .18s ease,border-color .18s ease}
    .instance-option:hover{background:var(--btn-bg-hover);border-color:var(--btn-border-hover)}
    .instance-option:has(input:checked){background:var(--chip-sel-bg);border-color:var(--chip-sel-border)}
    .instance-detail{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
    .instance-detail strong{font-size:13px;color:var(--fg-strong);overflow-wrap:anywhere}
    .instance-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .state-badge{border-radius:9999px;padding:1px 8px;font-size:11px;font-weight:600;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg)}
    .state-running{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .state-shutdown{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .state-pending{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .driver-choices{display:grid;grid-template-columns:repeat(auto-fill,minmax(136px,1fr));gap:8px;margin:10px 0}
    .driver-choices label.check{display:flex;align-items:center;gap:8px;margin:0;padding:7px 11px;min-height:36px;background:var(--well);border:1px solid var(--well-border);border-radius:12px;font-size:12.5px;color:var(--fg-body);font-variant-numeric:tabular-nums;transition:background .18s ease,border-color .18s ease}
    .driver-choices label.check:hover{background:var(--btn-bg-hover)}
    .driver-choices label:has(input:checked){background:var(--chip-sel-bg);border-color:var(--chip-sel-border);color:var(--chip-sel-fg)}

    /* 任务卡片与日志 */
    .card{border:1px solid var(--card-border);background:var(--card-bg);border-radius:18px;padding:13px 14px;margin:10px 0;overflow-wrap:anywhere;box-shadow:var(--surface-shadow);transition:border-color .2s ease,background .2s ease}
    .card.active{border-color:var(--card-active-border);background:var(--card-active-bg)}
    .card.success{border-color:var(--card-success-border);background:var(--card-success-bg)}
    .card.idle,.card.cancelled{border-color:var(--card-cancel-border);background:var(--card-cancel-bg)}
    .card.reconciling{border-color:var(--card-recon-border);background:var(--card-recon-bg)}
    .card.menu-open{position:relative;z-index:30}
    .card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .card-heading{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap;flex:1 1 260px}
    .card-title{font-size:13.5px;font-weight:650;color:var(--fg-strong)}
    .kind-tag{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font-size:10.5px;font-weight:600;background:var(--well);border:1px solid var(--well-border);color:var(--fg-muted);white-space:nowrap}
    .task-btns{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .task-btns > button{padding:4px 11px;font-size:12px}
    .split-btn{position:relative;display:inline-flex;align-items:stretch;border-radius:9999px;background:var(--primary-bg);border:1px solid var(--primary-border);box-shadow:var(--primary-shadow);color:#fff}
    .split-btn:hover:not(.is-disabled){background:var(--primary-bg-hover);box-shadow:var(--primary-shadow-hover)}
    .split-btn.is-disabled{opacity:.5;pointer-events:none}
    .split-btn > button{border:0;box-shadow:none;background:transparent;color:#fff;font-weight:600;margin:0;border-radius:0}
    .split-btn > button:hover:not(:disabled){background:rgba(255,255,255,.14);border-color:transparent}
    .split-btn .split-main{padding:4px 8px 4px 12px;border-radius:9999px 0 0 9999px;font-size:12px}
    .split-btn .split-caret{padding:4px 8px 4px 6px;border-radius:0 9999px 9999px 0;border-left:1px solid rgba(255,255,255,.28);display:inline-flex;align-items:center;justify-content:center}
    .split-menu{position:absolute;top:calc(100% + 6px);right:0;padding:8px 10px;border-radius:16px;background:var(--menu-bg);border:1px solid var(--panel-border);box-shadow:var(--menu-shadow);backdrop-filter:blur(22px) saturate(180%);-webkit-backdrop-filter:blur(22px) saturate(180%);z-index:40;display:flex;align-items:center;gap:6px;white-space:nowrap}
    .split-menu.up{top:auto;bottom:calc(100% + 6px)}
    .split-menu[hidden]{display:none}
    .split-menu-label{font-size:11.5px;color:var(--fg-muted);font-weight:500}
    .run-stepper{display:inline-flex;align-items:center;border-radius:9999px;background:var(--well);border:1px solid var(--well-border);padding:2px;gap:2px}
    .run-stepper button{width:24px;height:24px;padding:0;border:0;box-shadow:none;border-radius:9999px;background:transparent;color:var(--fg);display:inline-flex;align-items:center;justify-content:center}
    .run-stepper button:hover:not(:disabled){background:var(--btn-bg-hover);color:var(--accent-blue)}
    .run-stepper input{width:38px;padding:2px 2px;border:0;border-radius:8px;background:transparent;box-shadow:none;text-align:center;font-size:12.5px;font-weight:650;color:var(--fg-strong);font-variant-numeric:tabular-nums;-moz-appearance:textfield}
    .run-stepper input::-webkit-inner-spin-button,.run-stepper input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
    .run-stepper input:focus{background:var(--input-bg-focus);box-shadow:none}
    .split-menu .run-go{padding:5px 12px;font-size:12px;font-weight:600;border-radius:9999px;white-space:nowrap}
    .mcp-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:260px;margin-top:8px;padding:28px 24px;border-radius:20px;background:var(--empty-bg);border:1px dashed var(--empty-border);color:var(--fg-muted);text-align:center}
    .mcp-placeholder .bi{color:var(--fg-subtle);opacity:.72}
    .mcp-placeholder strong{font-size:15.5px;font-weight:650;color:var(--fg-strong)}
    .mcp-placeholder .mcp-placeholder-desc{max-width:460px;font-size:13px;line-height:1.6;color:var(--fg-muted)}
    .mcp-placeholder .btn-link{margin-top:4px;padding:7px 14px;border-radius:9999px;font-size:12.5px;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
    .mcp-web-wrap{display:flex;flex-direction:column;gap:10px}
    .mcp-web-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .mcp-web-title{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:var(--fg-strong);flex-wrap:wrap}
    .mcp-web-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .mcp-web-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .mcp-web-cred-list{display:flex;flex-direction:column;gap:8px}
    .mcp-web-cred-row{display:grid;grid-template-columns:86px minmax(0,1fr) auto;align-items:center;gap:10px}
    .mcp-web-cred-lbl{font-size:12px;font-weight:600;color:var(--fg-muted);white-space:nowrap}
    .mcp-web-cred-actions{display:inline-flex;align-items:center;gap:6px;flex-wrap:nowrap}
    .mcp-web-input{width:100%;min-width:0;height:34px;padding:0 11px;border-radius:10px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--fg-strong);font:12px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;box-sizing:border-box}
    .mcp-web-pre{margin:0;padding:11px 13px;border-radius:12px;border:1px solid var(--surface-border);background:var(--well);color:var(--fg);font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre-wrap;word-break:break-word;overflow-x:auto}
    .mcp-web-pre.is-json,.mcp-web-pre.is-code{background:var(--json-bg);border-color:var(--well-border);tab-size:2}
    .json-key{color:var(--json-key);font-weight:550}
    .json-str{color:var(--json-str)}
    .json-num{color:var(--json-num)}
    .json-bool,.json-null{color:var(--json-bool);font-weight:550}
    .json-punct{color:var(--json-punct)}
    .mcp-web-sub-count{display:inline-flex;align-items:center;padding:0 6px;min-width:18px;height:17px;border-radius:9999px;font-size:10.5px;font-weight:650;background:var(--well);color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .inst-sub-tabs button.selected .mcp-web-sub-count{background:var(--surface);color:var(--accent-blue)}
    .mcp-web-tools-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 11px;border-radius:14px;background:var(--surface);border:1px solid var(--surface-border)}
    .mcp-web-filter-pills{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap}
    .mcp-web-filter-pills button{height:28px;padding:0 10px;border-radius:9999px;border:1px solid transparent;background:transparent;box-shadow:none;color:var(--fg-muted);font-size:12px;font-weight:550;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:background .15s ease,color .15s ease,border-color .15s ease}
    .mcp-web-filter-pills button:hover{background:var(--well);color:var(--fg-strong)}
    .mcp-web-filter-pills button.selected{background:var(--chip-sel-bg);border-color:var(--chip-sel-border);color:var(--chip-sel-fg);font-weight:650}
    .mcp-web-filter-pills button.is-write.selected{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .mcp-web-search-wrap{display:inline-flex;align-items:center;gap:6px;flex:1 1 220px;max-width:340px;min-width:180px}
    .mcp-web-search{flex:1;min-width:0;height:30px;padding:0 11px;border-radius:9999px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--fg-strong);font-size:12px;box-sizing:border-box}
    .mcp-web-workbench{display:grid;grid-template-columns:minmax(250px,310px) minmax(0,1fr);gap:10px;align-items:start}
    .mcp-web-list-card{position:sticky;top:8px;padding:8px;display:flex;flex-direction:column;gap:4px;max-height:clamp(340px,calc(100vh - 300px),580px);overflow-y:auto}
    .mcp-web-list-group{padding:6px 8px 3px;font-size:10.5px;font-weight:700;letter-spacing:.03em;color:var(--fg-subtle);text-transform:uppercase}
    .mcp-web-list-item{width:100%;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 10px;border-radius:11px;border:1px solid transparent;background:transparent;box-shadow:none;text-align:left;cursor:pointer;transition:background .14s ease,border-color .14s ease}
    .mcp-web-list-item:hover{background:var(--well);border-color:var(--well-border)}
    .mcp-web-list-item.is-selected{background:var(--chip-sel-bg);border-color:var(--chip-sel-border)}
    .mcp-web-list-item.is-write.is-selected{background:var(--accent-amber-bg);border-color:var(--accent-amber-border)}
    .mcp-web-list-item.is-off{opacity:.62}
    .mcp-web-list-top{width:100%;display:flex;align-items:center;gap:6px;min-width:0}
    .mcp-web-dot{width:6px;height:6px;border-radius:50%;flex:0 0 6px;background:var(--accent-green)}
    .mcp-web-dot.is-write{background:var(--accent-amber)}
    .mcp-web-dot.is-off{background:var(--fg-subtle);opacity:.65}
    .mcp-web-item-name{font:600 12px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-strong);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .mcp-web-list-item.is-selected .mcp-web-item-name{color:var(--chip-sel-fg)}
    .mcp-web-list-item.is-write.is-selected .mcp-web-item-name{color:var(--accent-amber)}
    .mcp-web-item-desc{width:100%;font-size:11.5px;line-height:1.35;color:var(--fg-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mcp-web-inspector{display:flex;flex-direction:column;gap:11px;padding:14px 16px;border-radius:16px;border:1px solid var(--surface-border);background:var(--surface);min-width:0}
    .mcp-web-insp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-bottom:9px;border-bottom:1px solid var(--divider)}
    .mcp-web-insp-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
    .mcp-web-insp-name{font:650 13.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-strong);word-break:break-all}
    .mcp-web-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:600;border:1px solid var(--accent-blue-border);background:var(--accent-blue-bg);color:var(--accent-blue)}
    .mcp-web-badge.is-write{border-color:var(--accent-amber-border);background:var(--accent-amber-bg);color:var(--accent-amber)}
    .mcp-web-insp-desc{margin:0;font-size:12.5px;line-height:1.6;color:var(--fg)}
    .mcp-web-note{padding:8px 11px;border-radius:10px;border:1px solid var(--accent-amber-border);background:var(--accent-amber-bg);color:var(--accent-amber);font-size:12px;line-height:1.45}
    .mcp-web-table-wrap{overflow-x:auto;border-radius:10px;border:1px solid var(--divider)}
    .mcp-web-table{width:100%;border-collapse:collapse;font-size:12px;line-height:1.45}
    .mcp-web-table th{text-align:left;font-weight:600;color:var(--fg-muted);background:var(--well);padding:7px 10px;border-bottom:1px solid var(--divider);white-space:nowrap}
    .mcp-web-table td{padding:7px 10px;border-bottom:1px solid var(--divider);color:var(--fg);vertical-align:top}
    .mcp-web-table td:first-child,.mcp-web-table td.is-req{white-space:nowrap}
    .mcp-web-table tr:last-child td{border-bottom:none}
    .mcp-web-code{font:11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-strong);word-break:break-word}
    .mcp-web-table td:first-child .mcp-web-code{white-space:nowrap;word-break:normal}
    .mcp-web-req{display:inline-flex;padding:1px 6px;border-radius:9999px;font-size:10.5px;font-weight:600;background:var(--accent-red-bg);border:1px solid var(--accent-red-border);color:var(--accent-red)}
    .mcp-web-opt{color:var(--fg-subtle);font-size:11px}
    .mcp-web-schema-block{display:flex;flex-direction:column}
    .mcp-web-schema-pre{max-height:360px;overflow-y:auto}
    .mcp-web-warn{padding:9px 12px;border-radius:12px;border:1px solid var(--accent-amber-border);background:var(--accent-amber-bg);color:var(--accent-amber);font-size:12px;line-height:1.5}
    .mcp-web-switches{display:flex;flex-direction:column;gap:8px}
    .mcp-web-empty{padding:24px 16px;text-align:center;color:var(--fg-muted);font-size:12.5px}
    .root.is-web{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;pointer-events:none}
    .root.is-web .panel{margin:0;width:min(1320px,calc(100vw - 32px));height:calc(100vh - 32px);max-height:1080px;opacity:1;transform:none;animation:none}
    .root.is-web .panel > .top,.root.is-web .panel > .panel-body{opacity:1;transform:none;transition:none}
    .root.is-web .chat-stack{position:fixed;top:16px;right:20px;bottom:auto;z-index:80}
    .root.is-web .launcher{display:none!important}
    .web-lock-btn{height:30px;padding:0 12px;font-size:12px;border-radius:9999px;display:inline-flex;align-items:center;gap:5px}
    .web-auth-screen{position:fixed;inset:0;z-index:2147483645;display:flex;align-items:center;justify-content:center;padding:20px;background:var(--bg,#eef2f7);pointer-events:auto}
    :host([data-theme="dark"]) .web-auth-screen{background:#0d1117}
    .web-auth-card{position:relative;width:min(400px,100%);padding:28px 26px 22px;border-radius:24px;background:var(--menu-bg);border:1px solid var(--panel-border);box-shadow:var(--panel-shadow);display:flex;flex-direction:column;gap:16px}
    .web-auth-lang{position:absolute;top:14px;right:14px;display:inline-flex;align-items:center;padding:2px;border-radius:9999px;background:var(--seg-bg,rgba(15,23,42,.06));border:1px solid var(--surface-border);gap:2px}
    .web-auth-lang button{height:24px;min-width:28px;padding:0 8px;border:none;border-radius:9999px;background:transparent;color:var(--fg-muted);font-size:11px;font-weight:600;cursor:pointer;box-shadow:none;transition:background .15s ease,color .15s ease}
    .web-auth-lang button:hover:not(.selected){color:var(--fg-strong);background:transparent}
    .web-auth-lang button.selected{background:var(--surface,#fff);color:var(--accent-blue);box-shadow:0 1px 3px rgba(15,23,42,.12)}
    .web-auth-head{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
    .web-auth-icon{width:46px;height:46px;margin-bottom:2px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue)}
    .web-auth-eyebrow{display:inline-flex;align-items:center;padding:2px 9px;border-radius:9999px;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue);font-size:11px;font-weight:650;letter-spacing:.04em}
    .web-auth-head strong{font-size:18px;letter-spacing:-.01em;color:var(--fg-strong)}
    .web-auth-head span:not(.web-auth-eyebrow){font-size:12.5px;line-height:1.5;color:var(--fg-muted);max-width:300px}
    .web-auth-err{margin:0;padding:7px 11px;border-radius:10px;background:var(--accent-red-bg);border:1px solid var(--accent-red-border);color:var(--accent-red);font-size:12px}
    .web-auth-form{display:flex;flex-direction:column;gap:12px}
    .web-auth-form label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:550;color:var(--fg-muted)}
    .web-auth-form input{height:38px;padding:0 12px;border-radius:10px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--fg-strong);font-size:13px;box-sizing:border-box}
    .web-auth-form button{height:39px;margin-top:4px;font-size:13.5px;font-weight:600}
    @media(max-width:860px){.mcp-web-workbench{grid-template-columns:1fr}.mcp-web-list-card{max-height:240px}.mcp-web-cred-row{grid-template-columns:1fr;gap:6px}.mcp-web-cred-actions{flex-wrap:wrap}}
    @media(max-width:760px){.mcp-web-grid{grid-template-columns:1fr}.root.is-web{padding:0}.root.is-web .panel{width:100vw;height:100vh;max-height:none;border-radius:0;border:none}.root.is-web .top-edge{border-radius:0}}

    /* GPU 性能排行与实时库存 */
    .rank-shell{display:flex;flex-direction:column;gap:8px}
    .rank-kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
    .rank-kpi-card{padding:9px 11px;border-radius:16px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow);display:flex;flex-direction:column;gap:2px;min-width:0}
    .rank-kpi-val{font-size:16.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--fg-strong);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rank-kpi-card.tone-green .rank-kpi-val{color:var(--accent-green)}
    .rank-kpi-card.tone-blue .rank-kpi-val{color:var(--accent-blue)}
    .rank-kpi-lbl{font-size:11px;color:var(--fg-muted);line-height:1.2}
    .rank-kpi-sub{font-size:10.5px;color:var(--fg-subtle);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rank-controls{display:flex;flex-direction:column;gap:8px;padding:11px 12px;border-radius:18px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow)}
    .rank-bar-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .rank-search{position:relative;flex:1 1 220px;min-width:0}
    .rank-search .bi{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--fg-subtle);pointer-events:none}
    .rank-search input{height:34px;padding:0 28px 0 30px;border-radius:9999px;font-size:12.5px}
    .rank-search-clear{position:absolute;right:5px;top:50%;transform:translateY(-50%);width:20px;height:20px;padding:0;border:0;border-radius:9999px;box-shadow:none;background:transparent;color:var(--fg-subtle);display:inline-flex;align-items:center;justify-content:center}
    .rank-search-clear:hover:not(:disabled){background:var(--neutral-bg);color:var(--fg-strong)}
    .rank-price-seg{flex:0 0 132px;width:132px;min-width:132px;max-width:132px;height:34px;padding:3px;grid-template-columns:repeat(2,minmax(0,1fr))}
    .rank-price-seg .seg-thumb{top:3px;left:3px;height:calc(100% - 6px);width:calc((100% - 6px) / 2)}
    .rank-price-seg button{min-width:0;height:100%;padding:0 6px;font-size:11.5px;line-height:1}
    .rank-live-switch{margin:0;padding:0 4px;gap:7px;flex:none;height:34px}
    .rank-live-switch .switch-text{font-size:12px;font-weight:550;white-space:nowrap}
    .rank-refresh-btn{flex:0 0 82px;width:82px;height:34px;padding:0 10px;font-size:12px;justify-content:center;white-space:nowrap}
    .rank-refresh-btn.is-loading .bi{animation:adlhSpin .8s linear infinite}
    @keyframes adlhSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
    .rank-bar-sub{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .rank-filters{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
    .rank-selects{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .rank-selects select{width:auto;min-width:104px;max-width:148px;padding:4px 10px;border-radius:9999px;font-size:11.5px}
    .rank-meta-line{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:0 2px;font-size:11.5px;color:var(--fg-subtle);font-variant-numeric:tabular-nums}
    .rank-live-dot{display:inline-flex;align-items:center;gap:5px;color:var(--accent-green);font-weight:600}
    .rank-live-dot::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--dot-green);box-shadow:0 0 7px var(--dot-green);animation:dotPulse 1.8s ease-in-out infinite}
    .rank-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:14px;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);font-size:12px;line-height:1.45;flex-wrap:wrap}
    .rank-banner.tone-info{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .rank-banner.tone-err{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .rank-banner-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .rank-banner button,.rank-banner a{padding:3px 10px;font-size:11.5px;text-decoration:none}
    .rank-banner a.rank-login-link{display:inline-flex;align-items:center;gap:5px;border-radius:9999px;background:var(--primary-bg);border:1px solid var(--primary-border);color:#fff;font-weight:600;box-shadow:var(--primary-shadow)}
    .rank-list{display:flex;flex-direction:column;gap:7px}
    .rank-card{border-radius:16px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow);overflow:hidden;transition:border-color .18s ease,background-color .18s ease}
    .rank-card:hover{border-color:var(--focus-border)}
    .rank-card.is-unlisted{opacity:.76}
    .rank-card.is-open{border-color:var(--focus-border)}
    .rank-head{width:100%;display:grid;grid-template-columns:46px minmax(0,1fr) 108px 16px;align-items:center;gap:10px;padding:10px 13px;border:0;border-radius:0;box-shadow:none;background:transparent;color:var(--fg);text-align:left;transition:background-color .15s ease}
    .rank-head:hover:not(:disabled){background:var(--well);border-color:transparent}
    .rank-head:active:not(:disabled){transform:none}
    .rank-head:focus-visible{box-shadow:inset 0 0 0 2px var(--focus-border)}
    .rank-pos{display:flex;flex-direction:column;align-items:center;gap:2px;flex:none}
    .rank-num{font-size:11px;font-weight:700;color:var(--fg-subtle);font-variant-numeric:tabular-nums;line-height:1}
    .rank-tier{display:inline-flex;align-items:center;justify-content:center;min-width:30px;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:750;line-height:1.35;color:#fff;letter-spacing:.02em;background:#64748b}
    .rank-tier.tier-c0{background:linear-gradient(135deg,#e11d48,#f97316)}
    .rank-tier.tier-c1{background:linear-gradient(135deg,#ea580c,#f59e0b)}
    .rank-tier.tier-c2{background:linear-gradient(135deg,#4f46e5,#2563eb)}
    .rank-tier.tier-c3{background:linear-gradient(135deg,#0284c7,#0ea5e9)}
    .rank-tier.tier-c4{background:linear-gradient(135deg,#0d9488,#14b8a6)}
    .rank-tier.tier-c5{background:#64748b}
    .rank-tier.tier-c6{background:#475569}
    .rank-tier.tier-u{background:var(--neutral-bg);color:var(--neutral-fg);border:1px solid var(--neutral-border)}
    .rank-main{min-width:0;display:flex;flex-direction:column;gap:3px}
    .rank-title-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .rank-name{font-size:13.5px;font-weight:650;color:var(--fg-strong);letter-spacing:-.01em}
    .rank-chip{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font-size:10.5px;font-weight:550;background:var(--well);border:1px solid var(--well-border);color:var(--fg-muted);white-space:nowrap;font-variant-numeric:tabular-nums}
    .rank-chip.tag{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .rank-metrics-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;width:100%;margin-top:2px}
    .rank-metric-col{display:flex;flex-direction:column;gap:3px;min-width:0}
    .rank-metric-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;line-height:1.2}
    .rank-metric-lbl{flex:none;font-size:10px;font-weight:700;letter-spacing:.03em;color:var(--fg-subtle)}
    .rank-metric-val{min-width:0;font-size:10.5px;color:var(--fg-muted);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rank-meter{width:100%;height:6px;border-radius:9999px;background:var(--well-border);overflow:hidden}
    .rank-meter > span{display:block;height:100%;border-radius:9999px;background:linear-gradient(90deg,#3b82f6,#6366f1)}
    .rank-metric-col.is-fp32 .rank-meter > span{background:linear-gradient(90deg,#10b981,#06b6d4)}
    .rank-stats{width:108px;display:flex;flex-direction:column;align-items:flex-end;gap:3px;white-space:nowrap;overflow:hidden}
    .rank-price{font-size:13.5px;font-weight:700;color:var(--accent-blue);font-variant-numeric:tabular-nums;line-height:1.2}
    .rank-price small{font-size:10.5px;font-weight:500;color:var(--fg-subtle)}
    .rank-stock-pill{display:inline-flex;align-items:center;gap:5px;padding:1px 8px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg);font-variant-numeric:tabular-nums}
    .rank-stock-pill.in-stock{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .rank-stock-pill.in-stock::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dot-green)}
    .rank-chevron{color:var(--fg-subtle);display:inline-flex;align-items:center;justify-content:center;transition:transform .22s cubic-bezier(.22,1,.36,1)}
    .rank-card.is-open .rank-chevron{transform:rotate(180deg);color:var(--accent-blue)}
    .rank-drawer{border-top:1px solid var(--divider);background:var(--well);padding:11px 13px;display:flex;flex-direction:column;gap:9px}
    .rank-dossier{display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:1.5;color:var(--fg-body);padding:8px 10px;border-radius:12px;background:var(--card-bg);border:1px solid var(--well-border)}
    .rank-dossier-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-weight:600;color:var(--fg-strong)}
    .rank-dossier-meta{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .rank-dossier-note{font-size:11.5px;color:var(--fg-muted)}
    .rank-reg-table{display:flex;flex-direction:column;gap:6px}
    .rank-reg-card{border-radius:12px;background:var(--surface);border:1px solid var(--well-border);overflow:hidden}
    .rank-reg-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:var(--card-bg);border-bottom:1px solid var(--divider);flex-wrap:wrap}
    .rank-reg-name{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:650;color:var(--fg-strong)}
    .rank-best-badge{padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:650;background:var(--accent-green-bg);border:1px solid var(--accent-green-border);color:var(--accent-green)}
    .rank-tier-rows{display:flex;flex-direction:column}
    .rank-tier-row{display:grid;grid-template-columns:138px 92px minmax(0,1fr);align-items:center;gap:10px;padding:6px 10px;font-size:12px;font-variant-numeric:tabular-nums;border-top:1px solid var(--divider)}
    .rank-tier-row:first-child{border-top:0}
    .rank-tier-price{display:flex;flex-direction:column;gap:1px}
    .rank-tier-price strong{font-size:12.5px;font-weight:700;color:var(--accent-blue)}
    .rank-tier-price span{font-size:10.5px;color:var(--fg-subtle)}
    .rank-tier-stock{font-weight:600;color:var(--fg-muted)}
    .rank-tier-stock.in-stock{color:var(--accent-green)}
    .rank-tier-specs{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
    .rank-spec-item{display:inline-flex;align-items:center;padding:1px 6px;border-radius:6px;font-size:11px;background:var(--well);border:1px solid var(--well-border);color:var(--fg-muted);white-space:nowrap}
    .task-status-bubble{display:inline-flex;align-items:center;gap:7px;margin:8px 0 4px;padding:5px 11px;border-radius:12px;font-size:12px;line-height:1.45;background:var(--well);border:1px solid var(--well-border);color:var(--fg-body);max-width:100%}
    .card.active .task-status-bubble{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .card.success .task-status-bubble{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .card.reconciling .task-status-bubble,.card.simulated .task-status-bubble{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .task-spec-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:8px}
    .spec-box{background:var(--well);border:1px solid var(--well-border);border-radius:12px;padding:7px 10px;min-width:0;display:flex;flex-direction:column;gap:4px}
    .spec-box.span-2{grid-column:1 / -1}
    .spec-label{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:500;color:var(--fg-subtle);line-height:1.2}
    .spec-label .bi{opacity:.82}
    .spec-val{font-size:12.5px;font-weight:550;color:var(--fg-strong);line-height:1.4;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .spec-val.mono{font:11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-body)}
    .spec-sub{font-size:11.5px;color:var(--fg-muted);line-height:1.4}
    .spec-chips{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
    .spec-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 3px;border-radius:9999px;font-size:11.5px;font-weight:550;background:var(--card-bg);border:1px solid var(--well-border);color:var(--fg-strong);white-space:nowrap}
    .spec-chip.has-qty{padding-right:3px}
    .spec-chip.accent{padding:2px 8px;background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .spec-chip-idx,.spec-chip-qty{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:9999px;background:var(--accent-blue-bg);color:var(--accent-blue);font-size:10px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1}
    .spec-chip-qty{padding:0 5px;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--fg-muted)}
    .spec-kv-list{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--fg-body);font-variant-numeric:tabular-nums}
    .spec-kv{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap}
    .spec-kv em{font-style:normal;font-size:11px;color:var(--fg-subtle)}
    .spec-kv strong{font-weight:600;color:var(--fg-strong)}
    .task-id-chip{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font:11px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-muted);background:var(--well);border:1px solid var(--well-border);white-space:nowrap;user-select:text}
    .task-error-note{margin-top:7px;padding:5px 10px;border-radius:10px;background:var(--accent-red-bg);border:1px solid var(--accent-red-border);color:var(--accent-red);font-size:11.5px}
    .task-meta{display:flex;flex-direction:column;gap:2px;padding-top:6px;margin-top:6px;border-top:1px solid var(--divider)}
    .task-actions-footer{margin-top:9px}
    .status-chip{display:inline-flex;align-items:center;gap:5px;padding:1px 8px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue);white-space:nowrap}
    .status-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
    .card.active .status-chip::before{animation:dotPulse 1.8s ease-in-out infinite}
    .card.success .status-chip{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .card.idle .status-chip,.card.cancelled .status-chip{background:var(--neutral-bg);border-color:var(--neutral-border);color:var(--neutral-fg)}
    .card.reconciling .status-chip{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .empty-state{text-align:center;padding:24px 14px;border-radius:18px;background:var(--empty-bg);border:1px dashed var(--empty-border);color:var(--fg-muted);font-size:12.5px}
    .log-shell{display:flex;flex-direction:column;gap:8px}
    .log-stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
    .log-stat-card{padding:9px 11px;border-radius:16px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow);display:flex;flex-direction:column;gap:3px;min-width:0;text-align:left;transition:border-color .16s ease,transform .16s ease}
    button.log-stat-card{cursor:pointer}
    button.log-stat-card:hover:not(:disabled){border-color:var(--focus-border);transform:translateY(-1px)}
    .log-stat-val{font-size:16.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--fg-strong);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .log-stat-card.tone-red .log-stat-val{color:var(--accent-red)}
    .log-stat-card.tone-amber .log-stat-val{color:var(--accent-amber)}
    .log-stat-card.tone-blue .log-stat-val{color:var(--accent-blue)}
    .log-stat-lbl{font-size:11px;color:var(--fg-muted);line-height:1.2}
    .log-meter{height:3px;border-radius:9999px;background:var(--well-border);overflow:hidden;margin-top:2px}
    .log-meter > span{display:block;height:100%;border-radius:9999px;background:var(--accent-blue);transition:width .24s ease}
    .log-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .log-search{position:relative;flex:1 1 240px;min-width:0}
    .log-search .bi{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--fg-subtle);pointer-events:none}
    .log-search input{padding:6px 28px 6px 30px;border-radius:9999px;font-size:12.5px}
    .log-search-clear{position:absolute;right:5px;top:50%;transform:translateY(-50%);width:20px;height:20px;padding:0;border:0;border-radius:9999px;box-shadow:none;background:transparent;color:var(--fg-subtle);display:inline-flex;align-items:center;justify-content:center}
    .log-search-clear:hover:not(:disabled){background:var(--neutral-bg);color:var(--fg-strong)}
    .log-search-clear[hidden]{display:none}
    .log-filters{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
    .log-filter-btn{padding:3px 10px;font-size:11.5px;font-weight:500;border-radius:9999px;background:var(--well);border:1px solid var(--well-border);color:var(--fg-muted);box-shadow:none;display:inline-flex;align-items:center;gap:5px}
    .log-filter-btn:hover:not(:disabled){background:var(--btn-bg-hover);color:var(--fg-strong)}
    .log-filter-btn.selected{background:var(--chip-sel-bg);border-color:var(--chip-sel-border);color:var(--chip-sel-fg);font-weight:600}
    .log-filter-cnt{font-size:10.5px;opacity:.76;font-variant-numeric:tabular-nums}
    .log-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .log-actions button{padding:5px 12px;font-size:12px}
    .log-list{display:flex;flex-direction:column;gap:5px}
    .log-date-sep{display:flex;align-items:center;gap:8px;margin:4px 2px 1px;font-size:10.5px;font-weight:650;color:var(--fg-subtle);letter-spacing:.04em}
    .log-date-sep::after{content:"";flex:1;height:1px;background:var(--divider)}
    .log{display:flex;flex-direction:column;font-size:12px;line-height:1.45;color:var(--fg-body);padding:7px 11px 7px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--well-border);border-left:3px solid var(--neutral-border);overflow-wrap:anywhere;font-variant-numeric:tabular-nums;transition:border-color .16s ease,background-color .16s ease}
    .log.kind-ok{border-left-color:var(--dot-green)}
    .log.kind-warn{border-left-color:var(--dot-amber);background:var(--card-recon-bg)}
    .log.kind-error{border-left-color:var(--dot-red);background:var(--accent-red-bg)}
    .log-head-line{display:flex;align-items:center;gap:7px;min-width:0}
    .log-time{color:var(--fg-subtle);font:11px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;flex:none}
    .log-scope{display:inline-flex;align-items:center;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:700;letter-spacing:.02em;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg);flex:none}
    .log-scope.scope-api{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .log-scope.scope-engine{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .log-scope.scope-task{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .log-scope.scope-notify{background:var(--card-active-bg);border-color:var(--card-active-border);color:var(--accent-blue)}
    .log-text{min-width:0;flex:1;color:var(--fg-strong)}
    .log.scope-api .log-text{font:11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-body)}
    .log-detail-btn{flex:none;padding:2px 8px;font-size:10.5px;font-weight:550;border-radius:9999px;background:var(--well);border:1px solid var(--well-border);box-shadow:none;color:var(--fg-muted);display:inline-flex;align-items:center;gap:3px}
    .log-detail-btn:hover:not(:disabled){border-color:var(--focus-border);color:var(--accent-blue)}
    .log-detail-btn .bi{transition:transform .18s ease}
    .log-detail-btn[aria-expanded="true"] .bi{transform:rotate(180deg)}
    .log-detail-pre{margin:7px 0 1px;padding:8px 10px;border-radius:10px;background:var(--well);border:1px solid var(--well-border);font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-muted);overflow-x:auto;white-space:pre-wrap;overflow-wrap:anywhere}
    .log-detail-pre[hidden]{display:none}
    .settings-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:2px 0 10px}
    .settings-grid .section{margin:0;padding:12px 14px}
    .notify-actions{margin-top:8px;display:flex;justify-content:flex-end}
    .debug-card{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap}
    .debug-card-head{min-width:0;flex:1 1 320px}
    .debug-card-head .muted{margin:0}
    .debug-card-switches{display:flex;flex-direction:column;gap:8px;min-width:280px}
    .debug-card-switches .switch-row{margin:0;padding:0;gap:12px}
    .config-io-card{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .config-io-head{min-width:0;flex:1 1 260px}
    .config-io-head .muted{margin:0}
    .config-io-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .version-card{grid-column:1 / -1;display:flex;flex-direction:column;gap:10px;scroll-margin-top:16px;scroll-margin-bottom:16px}
    .version-card.section-highlight{animation:sectionPulse 1.15s cubic-bezier(.22,1,.36,1)}
    @keyframes sectionPulse{0%{box-shadow:var(--surface-shadow)}22%{box-shadow:0 0 0 2px var(--focus-border),0 0 0 6px var(--focus-ring)}100%{box-shadow:var(--surface-shadow)}}
    .version-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .version-top .section-title{margin:0}
    .version-top-links{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .version-top-link{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border-radius:9999px;border:1px solid var(--well-border);background:var(--well);color:var(--fg-muted);text-decoration:none;font-size:11.5px;font-weight:500;white-space:nowrap;transition:background-color .16s ease,border-color .16s ease,color .16s ease}
    .version-top-link:hover{background:var(--btn-bg-hover);border-color:var(--focus-border);color:var(--accent-blue)}
    .version-top-link:focus-visible{outline:none;box-shadow:0 0 0 3px var(--focus-ring)}
    .version-summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:9px 11px 9px 12px;border-radius:14px;background:var(--well);border:1px solid var(--well-border)}
    .version-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
    .version-badge{display:inline-flex;align-items:center;padding:2px 9px;border-radius:9999px;font-size:12px;font-weight:650;line-height:1.35;font-variant-numeric:tabular-nums;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--fg-strong);white-space:nowrap}
    .version-badge.alpha{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber);letter-spacing:.01em}
    .version-sha{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font:11px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-subtle);background:var(--card-bg);border:1px solid var(--well-border);white-space:nowrap;text-decoration:none}
    a.version-sha:hover{border-color:var(--focus-border);color:var(--accent-blue)}
    .version-status{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:550;color:var(--fg-muted);white-space:nowrap}
    .version-status::before{content:"";width:6px;height:6px;border-radius:50%;flex:none;background:#8e8e93}
    .version-status[hidden]{display:none}
    .version-status.tone-ok{color:var(--accent-green)}
    .version-status.tone-ok::before{background:var(--dot-green);box-shadow:0 0 6px var(--dot-green)}
    .version-status.tone-blue{color:var(--accent-blue)}
    .version-status.tone-blue::before{background:var(--dot-blue,#0a84ff);box-shadow:0 0 6px rgba(10,132,255,.55)}
    .version-status.tone-warn{color:var(--accent-amber)}
    .version-status.tone-warn::before{background:var(--dot-amber);box-shadow:0 0 6px var(--dot-amber)}
    .version-summary-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap;flex-shrink:0}
    .version-summary-actions button,.version-summary-actions .version-link-btn{padding:5px 12px;font-size:12px;line-height:1.35}
    .version-link-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:5px 12px;border-radius:9999px;border:1px solid var(--btn-border);background:var(--btn-bg);color:var(--btn-fg);box-shadow:var(--btn-shadow);text-decoration:none;font-size:12px;white-space:nowrap;transition:background .18s ease,border-color .18s ease,color .18s ease,transform .16s cubic-bezier(.22,1,.36,1),box-shadow .18s ease}
    .version-link-btn:hover{background:var(--btn-bg-hover);border-color:var(--btn-border-hover)}
    .version-link-btn:active{transform:scale(.96)}
    .version-link-btn.primary{background:var(--primary-bg);border-color:var(--primary-border);color:#fff;font-weight:600;box-shadow:var(--primary-shadow)}
    .version-link-btn.primary:hover{background:var(--primary-bg-hover);border-color:var(--primary-border);box-shadow:var(--primary-shadow-hover)}
    .version-link-btn:focus-visible{outline:none;box-shadow:0 0 0 3px var(--focus-ring)}
    .version-changelog{display:flex;flex-direction:column;gap:7px;max-height:220px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--scroll-thumb) transparent}
    .version-changelog[hidden]{display:none}
    .version-changelog-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px}
    .version-changelog-title{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:var(--fg-subtle);letter-spacing:.01em}
    .version-changelog-cnt{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:17px;padding:0 5px;border-radius:9999px;background:var(--well);border:1px solid var(--well-border);font-size:10.5px;font-weight:600;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .version-log-item{background:var(--well);border:1px solid var(--well-border);border-radius:14px;padding:9px 12px;display:flex;flex-direction:column;gap:6px}
    .version-log-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .version-log-ver{font-size:12px;font-weight:650;color:var(--fg-strong);font-variant-numeric:tabular-nums}
    .version-log-meta-group{display:inline-flex;align-items:center;gap:6px}
    .version-log-date{font-size:11px;color:var(--fg-subtle);font-variant-numeric:tabular-nums}
    .version-log-rows{display:flex;flex-direction:column}
    .version-log-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:5px 0;border-top:1px solid var(--divider);font-size:12px;color:var(--fg-body);line-height:1.45}
    .version-log-msg{min-width:0;flex:1;overflow-wrap:anywhere}
    .version-log-sha{flex:none;padding:1px 6px;border-radius:6px;font:10.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--accent-blue);background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);text-decoration:none;white-space:nowrap}
    .version-log-sha:hover{filter:brightness(1.08);text-decoration:none}
    .update-modal{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:20px;border-radius:28px;background:var(--um-backdrop);backdrop-filter:blur(12px) saturate(150%);-webkit-backdrop-filter:blur(12px) saturate(150%);animation:umFadeIn .2s ease forwards}
    .update-modal[hidden]{display:none}
    .update-modal-card{width:min(420px,100%);padding:22px 22px 18px;border-radius:22px;background:var(--menu-bg);border:1px solid var(--panel-border);box-shadow:var(--menu-shadow);display:flex;flex-direction:column;align-items:center;text-align:center;gap:11px;animation:umCardIn .28s cubic-bezier(.22,1,.36,1) forwards}
    .update-modal-icon{width:46px;height:46px;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue)}
    .update-modal-title{margin:0;font-size:15.5px;font-weight:700;color:var(--fg-strong);letter-spacing:-.01em}
    .update-modal-vers{display:inline-flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}
    .update-modal-ver-col{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--fg-subtle)}
    .update-modal-arrow{color:var(--fg-subtle);font-size:13px;font-weight:600}
    .update-modal-target{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue)}
    .update-modal-desc{margin:0;font-size:12.5px;line-height:1.55;color:var(--fg-muted);max-width:360px;text-wrap:pretty}
    .update-modal-retry-note{margin:0;padding:5px 11px;border-radius:9999px;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);font-size:11.5px;font-weight:550}
    .update-modal-retry-note[hidden]{display:none}
    .update-modal-actions{width:100%;display:flex;flex-direction:column;gap:8px;margin-top:4px}
    .update-modal-confirm{width:100%;padding:9px 16px;font-size:13px}
    .update-modal-sub-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .update-modal-sub-actions button,.update-modal-sub-actions a{padding:7px 12px;font-size:12px;justify-content:center}
    @keyframes umFadeIn{from{opacity:0}to{opacity:1}}
    @keyframes umCardIn{from{opacity:0;transform:translateY(10px) scale(.94)}to{opacity:1;transform:translateY(0) scale(1)}}
    .seg-control{position:relative;display:grid;grid-template-columns:repeat(3,1fr);padding:4px;border-radius:9999px;background:var(--tabs-bg);border:1px solid var(--tabs-border);box-shadow:var(--tabs-shadow);user-select:none}
    .seg-control.seg-2{grid-template-columns:repeat(2,1fr)}
    .seg-thumb{width:calc((100% - 8px) / 3)}
    .seg-control.seg-2 .seg-thumb{width:calc((100% - 8px) / 2)}
    .seg-control button{position:relative;z-index:1;border:0;box-shadow:none;background:transparent;color:var(--tab-fg);padding:6px 4px;font-size:12.5px;font-weight:500;border-radius:9999px;white-space:nowrap;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;gap:5px}
    .seg-control button span{min-width:0;overflow:hidden;text-overflow:ellipsis}
    .seg-control button .bi{opacity:.78;transition:opacity .18s ease}
    .seg-control button.selected .bi,.seg-control button:hover:not(:disabled) .bi{opacity:1}
    .seg-control button:hover:not(:disabled){background:transparent;color:var(--fg-strong)}
    .seg-control button.selected{color:var(--tab-active-fg);font-weight:600}
    .seg-control button:active:not(:disabled){transform:none}
    .seg-field{display:flex;flex-direction:column;gap:5px;margin:10px 0 0}
    .switch-row.is-disabled{opacity:.5;cursor:not-allowed}
    .switch-row.is-disabled .switch input{cursor:not-allowed}
    .card.simulated{border-color:var(--card-recon-border);background:var(--card-recon-bg)}
    .card.simulated .status-chip{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}

    /* 悬浮圆形气泡按钮 (FAB) — 弹性阻尼悬停与按压 */
    .fab{pointer-events:auto;position:relative;width:56px;height:56px;padding:0;border-radius:9999px;border:1px solid var(--fab-border);background:var(--fab-bg);backdrop-filter:var(--fab-filter);-webkit-backdrop-filter:var(--fab-filter);box-shadow:var(--fab-shadow);color:var(--fab-fg);display:inline-flex;align-items:center;justify-content:center;transition:transform .42s cubic-bezier(.34,1.56,.64,1),box-shadow .24s ease,background .2s ease}
    .fab:hover:not(:disabled){transform:translateY(-2px) scale(1.08);background:var(--fab-bg-hover);border-color:var(--fab-border-hover);box-shadow:var(--fab-shadow-hover)}
    .fab:active:not(:disabled){transform:scale(.9);transition-duration:.14s}
    .fab-icon{position:absolute;transition:transform .28s cubic-bezier(.22,1,.36,1),opacity .2s ease}
    .fab-icon-close{opacity:0;transform:rotate(-90deg) scale(.6)}
    .root.open .fab-icon-main{opacity:0;transform:rotate(90deg) scale(.6)}
    .root.open .fab-icon-close{opacity:1;transform:rotate(0deg) scale(1)}
    .fab-dot{position:absolute;top:2px;right:2px;width:13px;height:13px;border-radius:9999px;background:#8e8e93;border:2px solid var(--fab-rim);box-shadow:0 0 8px rgba(0,0,0,.22);transition:background .2s ease,box-shadow .2s ease}
    .fab-dot.ok{background:var(--dot-green);box-shadow:0 0 9px var(--dot-green)}
    .fab-dot.warn{background:var(--dot-amber);box-shadow:0 0 9px var(--dot-amber)}
    .fab-dot.err{background:var(--dot-red);box-shadow:0 0 9px var(--dot-red);animation:dotPulse 1.8s ease-in-out infinite}
    .fab-badge{position:absolute;left:-3px;bottom:-2px;min-width:20px;height:20px;padding:0 5px;border-radius:9999px;background:var(--primary-bg);border:2px solid var(--fab-rim);color:#fff;font-size:11px;font-weight:700;line-height:16px;text-align:center;font-variant-numeric:tabular-nums;box-shadow:0 3px 10px rgba(0,102,230,.38)}

    @keyframes dotPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.16);opacity:.76}}
    @media(max-width:1360px){.root.open .chat-stack{bottom:82px;right:12px}}
    @media(max-width:780px){.new-layout,.image-grid,.driver-row,.settings-grid,.compute-grid,.pair-grid,.task-spec-grid,.profile-grid,.profile-empty,.inst-usage-grid,.inst-detail-grid{grid-template-columns:1fr}.profile-empty-info{align-items:center;text-align:center}.profile-wallet-grid,.log-stats-grid,.rank-kpi-grid,.inst-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.rank-tier-row{grid-template-columns:1fr 1fr}.rank-tier-specs{grid-column:1 / -1}.create-bar .seg-control{flex:1 1 100%}.create-bar .new-lead{text-align:left}.new-submit-card{flex-wrap:wrap}.new-submit-meta{display:none}}

    /* 管理实例 */
    .inst-shell{display:flex;flex-direction:column;gap:9px}
    .inst-kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
    .inst-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 11px;border-radius:16px;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow)}
    .inst-search{position:relative;flex:1 1 200px;min-width:160px}
    .inst-search .bi{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--fg-subtle);pointer-events:none}
    .inst-search input{height:32px;padding:0 12px 0 30px;border-radius:9999px;font-size:12.5px}
    .inst-refresh-btn{height:32px;padding:0 12px;font-size:12px;white-space:nowrap}
    .inst-refresh-btn.is-loading .bi{animation:adlhSpin .8s linear infinite}
    .inst-filters{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap}
    .inst-filters button{height:28px;padding:0 11px;font-size:11.5px;border-radius:9999px}
    .inst-filters button.selected{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue);font-weight:600;box-shadow:none}
    .inst-sub-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-bottom:1px solid var(--divider);padding-bottom:6px;margin-bottom:1px}
    .inst-sub-tabs{display:inline-flex;align-items:center;gap:4px}
    .inst-sub-tabs button{position:relative;display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border:0;border-radius:10px;background:transparent;box-shadow:none;color:var(--fg-muted);font-size:12.5px;font-weight:550;cursor:pointer;transition:background-color .16s ease,color .16s ease}
    .inst-sub-tabs button:hover:not(:disabled){background:var(--well);color:var(--fg-strong)}
    .inst-sub-tabs button.selected{background:var(--accent-blue-bg);color:var(--accent-blue);font-weight:650}
    .inst-sub-meta{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .inst-drawer-tabs{display:inline-flex;align-items:center;gap:4px;padding:3px;border-radius:11px;background:var(--well);border:1px solid var(--well-border);align-self:flex-start;flex-wrap:wrap}
    .inst-drawer-tabs button{border:0;background:transparent;box-shadow:none;color:var(--fg-muted);padding:4px 11px;border-radius:8px;font-size:11.5px;font-weight:550;cursor:pointer}
    .inst-drawer-tabs button:hover:not(:disabled){color:var(--fg-strong)}
    .inst-drawer-tabs button.selected{background:var(--surface);color:var(--fg-strong);font-weight:650;box-shadow:0 1px 4px rgba(15,23,42,.08)}
    .inst-actions button.inst-btn-ghost{background:transparent;border-color:transparent;box-shadow:none;color:var(--fg-muted);padding:5px 8px}
    .inst-actions button.inst-btn-ghost:hover:not(:disabled){background:var(--well);color:var(--fg-strong);border-color:var(--well-border)}
    .inst-card{border:1px solid var(--card-border);background:var(--surface);border-radius:18px;padding:12px 14px;box-shadow:var(--surface-shadow);display:flex;flex-direction:column;gap:9px;transition:border-color .18s ease}
    .inst-card.is-running{border-color:var(--card-active-border)}
    .inst-card.is-shutdown{border-color:var(--card-cancel-border)}
    .inst-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .inst-title-col{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 280px}
    .inst-title-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .inst-title-row strong{font-size:13.5px;font-weight:650;color:var(--fg-strong);overflow-wrap:anywhere}
    .inst-meta-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .inst-price-pill{display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font-size:11px;font-weight:650;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue);font-variant-numeric:tabular-nums}
    .inst-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
    .inst-actions button{padding:5px 11px;font-size:12px}
    .inst-inline-bar{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:13px;background:var(--well);border:1px solid var(--well-border);flex-wrap:wrap}
    .inst-inline-bar input{flex:1 1 200px;min-width:0;padding:5px 10px;font-size:12px;border-radius:10px}
    .inst-inline-bar button{padding:5px 11px;font-size:12px}
    .inst-drawer{display:flex;flex-direction:column;gap:9px;padding-top:9px;border-top:1px solid var(--divider)}
    .inst-detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .inst-sub-box{background:var(--well);border:1px solid var(--well-border);border-radius:14px;padding:10px 11px;display:flex;flex-direction:column;gap:7px;min-width:0}
    .inst-sub-box.span-2{grid-column:1 / -1}
    .inst-sub-box.is-danger{background:var(--accent-red-bg);border-color:var(--accent-red-border)}
    .inst-sub-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .inst-sub-title{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:650;color:var(--fg-strong)}
    .inst-sub-box.is-danger .inst-sub-title{color:var(--accent-red)}
    .inst-secret-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .inst-secret-val{flex:1 1 180px;min-width:0;padding:5px 9px;border-radius:9px;background:var(--surface);border:1px solid var(--surface-border);font:11.5px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-strong);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .inst-secret-row button{padding:4px 9px;font-size:11.5px}
    .inst-service-links{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .inst-svc-link{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:9999px;font-size:12px;font-weight:600;text-decoration:none;background:var(--surface);border:1px solid var(--surface-border);color:var(--fg-strong)}
    .inst-svc-link:hover{border-color:var(--focus-border);color:var(--accent-blue)}
    .inst-usage-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
    .inst-usage-item{display:flex;flex-direction:column;gap:4px;min-width:0}
    .inst-usage-lbl{display:flex;justify-content:space-between;gap:4px;font-size:11px;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .inst-usage-lbl strong{color:var(--fg-strong);font-weight:650}
    .inst-usage-track{height:6px;border-radius:9999px;background:var(--divider);overflow:hidden}
    .inst-usage-fill{height:100%;border-radius:9999px;background:var(--accent-blue);transition:width .24s ease}
    .inst-usage-fill.tone-warn{background:var(--accent-amber)}
    .inst-usage-fill.tone-err{background:var(--accent-red)}
    .inst-pwd-form,.inst-timed-form,.inst-release-form{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .inst-pwd-form input,.inst-timed-form input,.inst-release-form input{flex:1 1 180px;min-width:0;padding:5px 9px;font-size:12px;border-radius:9px}
    .inst-pwd-form button,.inst-timed-form button,.inst-release-form button{padding:4px 10px;font-size:11.5px}
    .rank-reg-head-right{display:inline-flex;align-items:center;gap:6px;flex-shrink:0}
    .rank-create-btn{padding:2px 9px;font-size:11px;font-weight:600;border-radius:9999px;border:1px solid var(--accent-blue-border);background:var(--accent-blue-bg);color:var(--accent-blue);cursor:pointer;line-height:1.4;white-space:nowrap}
    .rank-create-btn:hover{filter:brightness(1.06)}
    .profile-ssh-section{display:flex;flex-direction:column;gap:8px}
    .profile-ssh-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .profile-ssh-head button{padding:4px 10px;font-size:11.5px}
    .profile-ssh-form{display:flex;flex-direction:column;gap:6px;padding:9px 10px;border-radius:12px;background:var(--well);border:1px solid var(--well-border)}
    .profile-ssh-textarea{width:100%;resize:vertical;padding:6px 9px;border-radius:9px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--fg-strong);font:11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;box-sizing:border-box}
    .profile-ssh-form-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .profile-ssh-form-row input{flex:1 1 180px;min-width:0;height:32px;padding:0 10px;font-size:12px;border-radius:9px;box-sizing:border-box}
    .profile-ssh-form-row button{height:32px;padding:0 14px;font-size:12px;box-shadow:none}
    .profile-ssh-row-actions{display:inline-flex;align-items:center;gap:5px;flex-shrink:0}
    .profile-ssh-list{display:flex;flex-direction:column;gap:6px}
    .profile-ssh-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:11px;background:var(--well);border:1px solid var(--well-border)}
    .profile-ssh-info{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
    .profile-ssh-info strong{font-size:12px;color:var(--fg-strong);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .profile-ssh-info code{font:11px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .profile-ssh-row button{padding:4px 9px;font-size:11.5px;flex-shrink:0}
    .img-cg-wrap{display:flex;flex-direction:column;gap:7px}
    .img-cg-search{display:flex;align-items:center;gap:6px}
    .img-cg-search input{flex:1 1 180px;min-width:0;padding:5px 10px;font-size:12px;border-radius:9999px}
    .img-cg-search button{padding:5px 11px;font-size:12px;white-space:nowrap}
    .inst-ops-tabs{display:flex;flex-wrap:wrap;gap:5px}
    .inst-ops-tabs button{padding:4px 10px;font-size:11.5px}
    .inst-ops-tabs button.selected{background:var(--accent-blue-bg);border-color:var(--accent-blue-border);color:var(--accent-blue);font-weight:600;box-shadow:none}
    .inst-ops-panel{display:flex;flex-direction:column;gap:7px;padding:9px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--surface-border)}
    .inst-ops-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
    .inst-ops-row input,.inst-ops-row select{flex:1 1 140px;min-width:0;padding:5px 9px;font-size:12px;border-radius:9px}
    .inst-ops-row button{padding:4px 11px;font-size:11.5px;white-space:nowrap}
    .inst-ops-check{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--fg-strong);cursor:pointer}
    .inst-auto-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue)}
    .inst-auto-badge::before{content:"";width:6px;height:6px;border-radius:9999px;background:var(--accent-blue);animation:dotPulse 1.4s ease-in-out infinite}
    .profile-wx-actions{display:flex;align-items:center;justify-content:center;gap:8px;width:100%}
    .profile-wx-actions button{flex:1 1 0;justify-content:center;padding:5px 10px;font-size:11.5px}
    .profile-wx-link-box{width:100%;display:flex;flex-direction:column;gap:4px;margin-top:2px;padding-top:8px;border-top:1px solid var(--divider);text-align:left}
    .profile-wx-link-lbl{font-size:10.5px;font-weight:600;color:var(--fg-muted)}
    .profile-wx-link-input{width:100%;min-width:0;padding:5px 9px;border-radius:8px;border:1px solid var(--input-border);background:var(--input-bg);color:var(--fg-muted);font:11px/1.35 ui-monospace,SFMono-Regular,Consolas,monospace;box-sizing:border-box}
    .confirm-modal-card{width:min(440px,100%);max-width:440px}
    .confirm-modal-card .update-modal-desc{max-width:396px}
    .confirm-modal-note{margin:0;padding:7px 11px;border-radius:10px;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);font-size:11.5px;line-height:1.45;text-align:left;width:100%;box-sizing:border-box}
    .confirm-modal-actions{width:100%;margin-top:4px}
    .update-modal-icon.is-danger{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    button.danger-solid{background:#dc2626;border-color:#b91c1c;color:#fff;box-shadow:0 2px 8px rgba(220,38,38,.28)}
    button.danger-solid:hover:not(:disabled){background:#b91c1c}
    @media(max-width:720px){.panel{margin-right:0;margin-bottom:0;width:calc(100vw - 32px);transform-origin:calc(100% - 28px) calc(100% + 40px)}}
    @media(max-width:560px){:host{right:12px;bottom:14px}.chat-stack{right:12px;bottom:82px;max-width:calc(100vw - 24px)}.root.open .chat-stack{top:12px;right:12px;bottom:auto}.grid,.update-modal-sub-actions{grid-template-columns:1fr;gap:8px}.panel{width:calc(100vw - 24px);height:min(660px,calc(100vh - 96px));border-radius:24px}.update-modal{border-radius:24px;padding:14px}.top{padding:12px 14px 10px}.top-edge{border-radius:24px 24px 0 0}.panel-body{padding:110px 14px 14px}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
  `);
