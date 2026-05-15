/**
 * @name Picture-in-Picture (with subtitles)
 * @description Cross-platform Picture-in-Picture for Stremio Enhanced (macOS, Windows, Linux). Burns the active subtitle — HTML overlay or native TextTrack cues — into the PiP stream, and exposes skip ±10s / scrubber controls via MediaSession. Subtitle styling (font size, color, background, position, outline) is configurable per-property: each can follow Stremio or use a custom value.
 * @version 1.8.1
 * @author Minhdevtree
 */
(function () {
  const BTN_ID = 'pipButton';
  const LOG = '[PiP]';

  // ────────────────────────────── Settings ──────────────────────────────
  // Each property pairs a *mode* ('auto' = follow Stremio's computed style,
  // or 'custom' = use the explicit value) with the custom value itself.
  const DEFAULTS = {
    enabled: true,

    fontSizeMode: 'auto',         // 'auto' | 'custom'
    fontSizeMultiplier: 100,      // %, applied to Stremio's font-size

    textColorMode: 'auto',        // 'auto' | 'custom'
    textColor: '#FFFFFF',

    bgMode: 'auto',               // 'auto' | 'custom'
    bgColor: '#000000',
    bgOpacity: 50,                // %, 0-100

    positionMode: 'auto',         // 'auto' | 'custom'
    positionFromBottom: 10,       // % of canvas height

    outlineMode: 'auto',          // 'auto' | 'custom' | 'none'
    outlineThickness: 15,         // % of font size
  };
  const SETTINGS = Object.assign({}, DEFAULTS);
  const NUMERIC_KEYS = ['fontSizeMultiplier', 'bgOpacity', 'positionFromBottom', 'outlineThickness'];

  function hasAPI() {
    return typeof StremioEnhancedAPI !== 'undefined';
  }

  function coerceSettingValue(key, raw) {
    // Empty string = "not set" so we fall back to defaults rather than
    // coercing '' → false for the enabled toggle.
    if (raw === undefined || raw === null || raw === '') return undefined;
    if (NUMERIC_KEYS.indexOf(key) !== -1) {
      const n = parseFloat(raw);
      return isFinite(n) ? n : undefined;
    }
    if (key === 'enabled') {
      if (typeof raw === 'boolean') return raw;
      return raw === 'true' || raw === 'on' || raw === 1 || raw === '1';
    }
    return raw;
  }

  // StremioEnhancedAPI.getSetting() returns a Promise. Awaiting works for
  // sync values too (await on a plain value is a no-op). Without this, the
  // Promise object was stored as the setting value, making 'enabled' coerce
  // to false on every load.
  async function loadSettings() {
    if (!hasAPI()) return;
    for (const k of Object.keys(DEFAULTS)) {
      try {
        const raw = await StremioEnhancedAPI.getSetting(k);
        const v = coerceSettingValue(k, raw);
        if (v !== undefined) SETTINGS[k] = v;
      } catch (_) { /* keep default */ }
    }
  }

  // Stremio Enhanced supports input/select/toggle field types only, with
  // `key`/`type`/`label`/`description`/`defaultValue`/`options` props.
  const SETTINGS_SCHEMA = [
    { key: 'enabled', type: 'toggle',
      label: 'Show subtitles in PiP',
      description: 'Master switch — turn off to hide subtitles in the Picture-in-Picture window.',
      defaultValue: true },

    { key: 'fontSizeMode', type: 'select',
      label: 'Font size mode',
      description: 'Follow Stremio uses Stremio’s subtitle font size. Custom multiplies it.',
      defaultValue: 'auto',
      options: [
        { value: 'auto',   label: 'Follow Stremio' },
        { value: 'custom', label: 'Custom multiplier' },
      ],
    },
    { key: 'fontSizeMultiplier', type: 'input',
      label: 'Font size multiplier (%)',
      description: 'Used when font size mode is Custom. 100 = same size as Stremio, 200 = 2×.',
      defaultValue: '100' },

    { key: 'textColorMode', type: 'select',
      label: 'Text color mode',
      defaultValue: 'auto',
      options: [
        { value: 'auto',   label: 'Follow Stremio' },
        { value: 'custom', label: 'Custom color' },
      ],
    },
    { key: 'textColor', type: 'input',
      label: 'Custom text color (hex)',
      description: 'Hex color used when text color mode is Custom. Example: #FFFFFF.',
      defaultValue: '#FFFFFF' },

    { key: 'bgMode', type: 'select',
      label: 'Background mode',
      defaultValue: 'auto',
      options: [
        { value: 'auto',   label: 'Follow Stremio' },
        { value: 'custom', label: 'Custom color + opacity' },
      ],
    },
    { key: 'bgColor', type: 'input',
      label: 'Custom background color (hex)',
      description: 'Example: #000000.',
      defaultValue: '#000000' },
    { key: 'bgOpacity', type: 'input',
      label: 'Background opacity (%)',
      description: '0 = transparent, 100 = opaque.',
      defaultValue: '50' },

    { key: 'positionMode', type: 'select',
      label: 'Vertical position mode',
      defaultValue: 'auto',
      options: [
        { value: 'auto',   label: 'Follow Stremio' },
        { value: 'custom', label: 'Custom (% from bottom)' },
      ],
    },
    { key: 'positionFromBottom', type: 'input',
      label: 'Distance from bottom (% of PiP height)',
      description: 'Used when position mode is Custom.',
      defaultValue: '10' },

    { key: 'outlineMode', type: 'select',
      label: 'Outline mode',
      defaultValue: 'auto',
      options: [
        { value: 'auto',   label: "Follow Stremio's text-shadow" },
        { value: 'custom', label: 'Custom outline' },
        { value: 'none',   label: 'No outline' },
      ],
    },
    { key: 'outlineThickness', type: 'input',
      label: 'Outline thickness (% of font size)',
      description: 'Used when outline mode is Custom. Typical range 5–25.',
      defaultValue: '15' },
  ];

  async function registerSettingsUI() {
    if (!hasAPI() || !StremioEnhancedAPI.registerSettings) return;
    try {
      await StremioEnhancedAPI.registerSettings(SETTINGS_SCHEMA);
    } catch (e) {
      console.warn(LOG, 'registerSettings failed', e);
    }
    if (StremioEnhancedAPI.onSettingsSaved) {
      try {
        StremioEnhancedAPI.onSettingsSaved(async () => { await loadSettings(); });
      } catch (_) { /* ignore */ }
    }
  }

  // Console fallback: window.pipSubtitle.set('key', value) / .get() / .reset()
  function exposeConsoleAPI() {
    window.pipSubtitle = {
      get: () => Object.assign({}, SETTINGS),
      set: (k, v) => {
        if (!(k in DEFAULTS)) {
          console.warn(LOG, 'unknown setting:', k, '— valid keys:', Object.keys(DEFAULTS));
          return;
        }
        SETTINGS[k] = v;
        try { hasAPI() && StremioEnhancedAPI.saveSetting(k, v); } catch (_) {}
      },
      reset: () => {
        Object.assign(SETTINGS, DEFAULTS);
        Object.keys(DEFAULTS).forEach((k) => {
          try { hasAPI() && StremioEnhancedAPI.saveSetting(k, DEFAULTS[k]); } catch (_) {}
        });
      },
    };
  }

  // ─────────────────────────── Style helpers ────────────────────────────

  function hexToRgba(hex, alphaPct) {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6) return `rgba(0,0,0,${alphaPct / 100})`;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alphaPct / 100})`;
  }

  function eightDirectionalOutline(thicknessPx, color) {
    const t = thicknessPx;
    return [
      { color, offsetX: -t, offsetY: -t, blur: t },
      { color, offsetX:  0, offsetY: -t, blur: t },
      { color, offsetX:  t, offsetY: -t, blur: t },
      { color, offsetX: -t, offsetY:  0, blur: t },
      { color, offsetX:  t, offsetY:  0, blur: t },
      { color, offsetX: -t, offsetY:  t, blur: t },
      { color, offsetX:  0, offsetY:  t, blur: t },
      { color, offsetX:  t, offsetY:  t, blur: t },
    ];
  }

  // Detects near-black inherited defaults that would be invisible on dark video.
  function isReadableColor(cssColor) {
    const m = cssColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) return true; // named color, trust it
    return (+m[1]) + (+m[2]) + (+m[3]) > 120;
  }

  function parseTextShadow(value, scale) {
    if (!value || value === 'none') return [];
    const re =
      /(rgba?\([^)]+\)|#[0-9a-fA-F]+|[a-zA-Z]+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+([\d.]+)px)?/g;
    const out = [];
    let m;
    while ((m = re.exec(value)) !== null) {
      out.push({
        color: m[1],
        offsetX: parseFloat(m[2]) * scale,
        offsetY: parseFloat(m[3]) * scale,
        blur: m[4] ? parseFloat(m[4]) * scale : 0,
      });
    }
    return out;
  }

  function isTransparentBg(color) {
    if (!color || color === 'transparent') return true;
    const m = color.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*([\d.]+))?/);
    if (m && m[1] !== undefined) return parseFloat(m[1]) === 0;
    return false;
  }

  // ─────────────────────── Subtitle DOM discovery ───────────────────────

  // Stremio's subtitle overlay has no class — it's an inline-styled DIV
  // sibling of the <video>. Pick siblings with visible text and no
  // interactive children (which would indicate player chrome, not subs).
  function findSubtitleRoots(sourceVideo) {
    const video = sourceVideo || document.querySelector('video');
    if (!video || !video.parentElement) return [];
    const out = [];
    Array.from(video.parentElement.children).forEach((child) => {
      if (child === video) return;
      if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT' || child.tagName === 'SOURCE') return;
      const rect = child.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const text = (child.innerText || child.textContent || '').trim();
      if (!text) return;
      if (child.querySelector('input,select,textarea,button,svg,img')) return;
      out.push(child);
    });
    return out;
  }

  // The subtitle wrapper is positioned; the styled inner element holds the
  // visible color/font/shadow. Descend while there's exactly one
  // non-BR/STYLE/SCRIPT child so we land on that inner element.
  function findStyledTextElement(root) {
    let cur = root;
    while (cur) {
      const kids = Array.from(cur.children).filter(
        (c) => c.tagName !== 'BR' && c.tagName !== 'STYLE' && c.tagName !== 'SCRIPT'
      );
      if (kids.length !== 1) return cur;
      cur = kids[0];
    }
    return root;
  }

  // Native TextTrack cues — used when Stremio loads embedded subtitles
  // (.mkv with SRT/VTT). The browser renders these as a CSS overlay that
  // drawImage(video) doesn't capture, so we paint them ourselves.
  function collectNativeCues(sourceVideo) {
    const tracks = sourceVideo.textTracks;
    if (!tracks || !tracks.length) return [];
    const lines = [];
    for (let i = 0; i < tracks.length; i++) {
      const tr = tracks[i];
      if (tr.mode !== 'showing' && tr.mode !== 'hidden') continue;
      if (tr.kind && tr.kind !== 'subtitles' && tr.kind !== 'captions') continue;
      const cues = tr.activeCues;
      if (!cues || !cues.length) continue;
      for (let j = 0; j < cues.length; j++) {
        const raw = (cues[j].text || '').trim();
        if (!raw) continue;
        // Strip VTT inline tags — canvas can't render <c>, <i>, <ruby>, etc.
        raw.split(/\r?\n/).forEach((ln) => {
          const clean = ln.replace(/<[^>]+>/g, '').trim();
          if (clean) lines.push(clean);
        });
      }
    }
    return lines;
  }

  // ─────────────────────── Subtitle layout & paint ───────────────────────

  // The canvas holds the video's intrinsic frame stretched edge-to-edge.
  // The <video> element uses object-fit:contain, so its displayed pixels
  // occupy only part of videoRect when aspect ratios differ. Compute that
  // displayed-content rect plus screen→canvas scale factors.
  function computeDisplayedContent(videoRect, intrinsicW, intrinsicH, canvasW, canvasH) {
    const ratioIntrinsic = intrinsicW / intrinsicH;
    const ratioDisplay = videoRect.width / videoRect.height;
    let left, top, width, height;
    if (ratioIntrinsic > ratioDisplay) {
      // letterboxed top/bottom
      width = videoRect.width;
      height = videoRect.width / ratioIntrinsic;
      left = videoRect.left;
      top = videoRect.top + (videoRect.height - height) / 2;
    } else {
      // pillarboxed left/right (or exact fit)
      height = videoRect.height;
      width = videoRect.height * ratioIntrinsic;
      top = videoRect.top;
      left = videoRect.left + (videoRect.width - width) / 2;
    }
    return {
      left, top, width, height,
      scaleX: canvasW / width,
      scaleY: canvasH / height,
    };
  }

  function resolveColor(cs) {
    if (SETTINGS.textColorMode === 'custom') return SETTINGS.textColor || '#FFFFFF';
    return isReadableColor(cs.color) ? cs.color : 'white';
  }

  function resolveBackground(cs) {
    if (SETTINGS.bgMode === 'custom') return hexToRgba(SETTINGS.bgColor, SETTINGS.bgOpacity);
    return cs.backgroundColor;
  }

  function resolveShadows(cs, fontPx, scaleAvg) {
    if (SETTINGS.outlineMode === 'none') return [];
    if (SETTINGS.outlineMode === 'custom') {
      const t = Math.max(1, fontPx * ((SETTINGS.outlineThickness || 15) / 100));
      return eightDirectionalOutline(t, 'rgb(0,0,0)');
    }
    return parseTextShadow(cs.textShadow, scaleAvg);
  }

  // Each text-shadow becomes a separate draw at the configured offset —
  // together they build the outline glow Stremio renders natively. Falls
  // back to a stroke outline when no text-shadow is set.
  function paintLine(ctx, line, centerX, y, fontPx, color, shadows) {
    if (shadows.length) {
      shadows.forEach((sh) => {
        ctx.save();
        ctx.fillStyle = sh.color;
        if (sh.blur > 0) {
          ctx.shadowColor = sh.color;
          ctx.shadowBlur = sh.blur;
        }
        ctx.fillText(line, centerX + sh.offsetX, y + sh.offsetY);
        ctx.restore();
      });
    } else {
      ctx.save();
      ctx.lineWidth = Math.max(2, fontPx / 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(line, centerX, y);
      ctx.restore();
    }
    ctx.fillStyle = color;
    ctx.fillText(line, centerX, y);
  }

  // Used when subtitles come from native TextTracks (no DOM element to read
  // computed styles from). Styling comes entirely from SETTINGS.
  function drawNativeSubtitles(ctx, canvasW, canvasH, lines) {
    const baseFont = Math.max(20, Math.round(canvasH / 22));
    let fontPx = baseFont;
    if (SETTINGS.fontSizeMode === 'custom') {
      fontPx = baseFont * ((SETTINGS.fontSizeMultiplier || 100) / 100);
    }
    if (fontPx < 1) return;

    ctx.font = `bold ${fontPx}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const lineHeight = fontPx * 1.25;
    const textBlockH = lines.length * lineHeight;
    const bottomGap =
      SETTINGS.positionMode === 'custom'
        ? canvasH * ((SETTINGS.positionFromBottom || 0) / 100)
        : canvasH * 0.08;
    const cTop = canvasH - bottomGap - textBlockH;
    const cCenterX = canvasW / 2;

    if (SETTINGS.bgMode === 'custom') {
      const bg = hexToRgba(SETTINGS.bgColor, SETTINGS.bgOpacity);
      if (!isTransparentBg(bg)) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, cTop, canvasW, textBlockH);
      }
    }

    const color = SETTINGS.textColorMode === 'custom' ? SETTINGS.textColor : '#FFFFFF';
    const outline = SETTINGS.outlineMode === 'none'
      ? []
      : eightDirectionalOutline(
          SETTINGS.outlineMode === 'custom'
            ? Math.max(1, fontPx * ((SETTINGS.outlineThickness || 15) / 100))
            : Math.max(2, fontPx / 8),
          'rgb(0,0,0)'
        );

    let y = cTop;
    lines.forEach((line) => {
      paintLine(ctx, line, cCenterX, y, fontPx, color, outline);
      y += lineHeight;
    });
  }

  function drawSubtitles(ctx, canvasW, canvasH, sourceVideo) {
    if (!SETTINGS.enabled) return;

    const roots = findSubtitleRoots(sourceVideo);
    if (!roots.length) {
      const cueLines = collectNativeCues(sourceVideo);
      if (cueLines.length) drawNativeSubtitles(ctx, canvasW, canvasH, cueLines);
      return;
    }

    const videoRect = sourceVideo.getBoundingClientRect();
    if (videoRect.width === 0 || videoRect.height === 0) return;

    const intrinsicW = sourceVideo.videoWidth || videoRect.width;
    const intrinsicH = sourceVideo.videoHeight || videoRect.height;
    const content = computeDisplayedContent(videoRect, intrinsicW, intrinsicH, canvasW, canvasH);
    const scaleAvg = (content.scaleX + content.scaleY) / 2;

    roots.forEach((root) => {
      const styled = findStyledTextElement(root);
      const text = (styled.innerText || styled.textContent || '').trim();
      if (!text) return;

      const cs = getComputedStyle(styled);

      let fontPx = (parseFloat(cs.fontSize) || 24) * content.scaleY;
      if (SETTINGS.fontSizeMode === 'custom') {
        fontPx *= (SETTINGS.fontSizeMultiplier || 100) / 100;
      }
      if (fontPx < 1) return;

      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${fontPx}px ${cs.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      let lineHeight =
        cs.lineHeight && cs.lineHeight !== 'normal'
          ? parseFloat(cs.lineHeight) * content.scaleY
          : 0;
      if (!lineHeight || !isFinite(lineHeight) || lineHeight < fontPx) {
        lineHeight = fontPx * 1.25;
      }

      const padTop = (parseFloat(cs.paddingTop) || 0) * content.scaleY;
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      const textBlockH = lines.length * lineHeight;

      const sr = styled.getBoundingClientRect();
      let cLeft = (sr.left - content.left) * content.scaleX;
      let cTop = (sr.top - content.top) * content.scaleY;
      let cWidth = sr.width * content.scaleX;
      let cHeight = sr.height * content.scaleY;

      // Vertical position: custom anchors text bottom to the configured
      // % from canvas bottom. Auto preserves Stremio's position but clamps
      // onto the canvas if Stremio placed it in the letterbox area.
      if (SETTINGS.positionMode === 'custom') {
        const bottomGap = canvasH * ((SETTINGS.positionFromBottom || 0) / 100);
        cTop = canvasH - bottomGap - textBlockH - padTop;
        cLeft = 0;
        cWidth = canvasW;
        cHeight = textBlockH + padTop;
      } else {
        const maxTop = canvasH - textBlockH - padTop;
        if (cTop > maxTop || cTop < 0) {
          cTop = canvasH * 0.92 - textBlockH;
          cLeft = 0;
          cWidth = canvasW;
          cHeight = textBlockH + padTop;
        }
      }

      const bgColor = resolveBackground(cs);
      if (!isTransparentBg(bgColor)) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(cLeft, cTop, cWidth, cHeight);
      }

      const color = resolveColor(cs);
      const shadows = resolveShadows(cs, fontPx, scaleAvg);
      const cCenterX = cLeft + cWidth / 2;
      let y = cTop + padTop;
      lines.forEach((line) => {
        paintLine(ctx, line, cCenterX, y, fontPx, color, shadows);
        y += lineHeight;
      });
    });
  }

  // ───────────────────────────── UI: button ─────────────────────────────

  function updateVisibility() {
    const btn = document.getElementById(BTN_ID);
    if (!btn) return;
    const fs = !!(
      document.fullscreenElement ||
      document.webkitIsFullScreen ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
    btn.style.opacity = fs ? '0' : '1';
    btn.style.pointerEvents = fs ? 'none' : 'auto';
  }

  function createPipButton() {
    if (document.getElementById(BTN_ID)) return;
    if (!document.querySelector('video')) return;

    const btn = document.createElement('div');
    btn.id = BTN_ID;
    Object.assign(btn.style, {
      position: 'fixed',
      bottom: '15vh',
      right: '4vw',
      width: '2.5rem',
      height: '2.5rem',
      backgroundColor: 'rgba(0,0,0,0.6)',
      borderRadius: '8px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      zIndex: '2147483647',
      transition: 'opacity 0.2s',
    });
    // Material "picture_in_picture": outer frame with the small filled
    // rectangle in the bottom-right corner.
    btn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" fill="white"
           viewBox="0 0 24 24" style="width:1.6rem;height:1.6rem">
        <path d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z"/>
      </svg>
    `;
    btn.addEventListener('click', togglePiP);

    document.body.appendChild(btn);
    updateVisibility();
  }

  // ─────────────────────────── PiP lifecycle ────────────────────────────

  function togglePiP() {
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch((e) => console.error(LOG, 'exit failed', e));
      return;
    }
    const v = document.querySelector('video');
    if (!v) return console.error(LOG, 'video not found');
    enterPiP(v);
  }

  // Mirror play/pause between source and PiP videos, and auto-exit PiP if
  // the source resets. Returns an unbind function.
  function bindVideoSync(sourceVideo, pipVideo) {
    const onSrcPlay = () => pipVideo.play().catch(() => {});
    const onSrcPause = () => pipVideo.pause();
    const onSrcEmptied = () => { try { document.exitPictureInPicture(); } catch (_) {} };
    const onPipPlay = () => { if (sourceVideo.paused) sourceVideo.play().catch(() => {}); };
    const onPipPause = () => { if (!sourceVideo.paused) sourceVideo.pause(); };

    sourceVideo.addEventListener('play', onSrcPlay);
    sourceVideo.addEventListener('pause', onSrcPause);
    sourceVideo.addEventListener('emptied', onSrcEmptied);
    pipVideo.addEventListener('play', onPipPlay);
    pipVideo.addEventListener('pause', onPipPause);

    return () => {
      sourceVideo.removeEventListener('play', onSrcPlay);
      sourceVideo.removeEventListener('pause', onSrcPause);
      sourceVideo.removeEventListener('emptied', onSrcEmptied);
      pipVideo.removeEventListener('play', onPipPlay);
      pipVideo.removeEventListener('pause', onPipPause);
    };
  }

  // MediaSession adds skip ±10s buttons and a scrubber to the PiP window;
  // all actions delegate to the source video. Returns an unbind function.
  function bindMediaSession(sourceVideo) {
    const ms = navigator.mediaSession;
    if (!ms) return () => {};
    const actions = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto'];

    ms.setActionHandler('play', () => sourceVideo.play().catch(() => {}));
    ms.setActionHandler('pause', () => sourceVideo.pause());
    ms.setActionHandler('seekbackward', (d) => {
      const off = (d && d.seekOffset) || 10;
      sourceVideo.currentTime = Math.max(0, sourceVideo.currentTime - off);
    });
    ms.setActionHandler('seekforward', (d) => {
      const off = (d && d.seekOffset) || 10;
      const dur = isFinite(sourceVideo.duration) ? sourceVideo.duration : Infinity;
      sourceVideo.currentTime = Math.min(dur, sourceVideo.currentTime + off);
    });
    ms.setActionHandler('seekto', (d) => {
      if (!d || typeof d.seekTime !== 'number') return;
      if (d.fastSeek && typeof sourceVideo.fastSeek === 'function') {
        sourceVideo.fastSeek(d.seekTime);
      } else {
        sourceVideo.currentTime = d.seekTime;
      }
    });

    const pushPosition = () => {
      if (typeof ms.setPositionState !== 'function') return;
      const dur = sourceVideo.duration;
      if (!isFinite(dur) || dur <= 0) return;
      try {
        ms.setPositionState({
          duration: dur,
          playbackRate: sourceVideo.playbackRate || 1,
          position: Math.min(Math.max(0, sourceVideo.currentTime), dur),
        });
      } catch (_) {}
    };
    pushPosition();
    const posTimer = setInterval(pushPosition, 750);

    return () => {
      clearInterval(posTimer);
      actions.forEach((a) => { try { ms.setActionHandler(a, null); } catch (_) {} });
    };
  }

  async function enterPiP(sourceVideo) {
    const canvas = document.createElement('canvas');
    canvas.width = sourceVideo.videoWidth || 1280;
    canvas.height = sourceVideo.videoHeight || 720;
    const ctx = canvas.getContext('2d');

    const pipVideo = document.createElement('video');
    pipVideo.muted = true; // original video keeps the audio
    pipVideo.autoplay = true;
    pipVideo.playsInline = true;
    pipVideo.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.appendChild(pipVideo);

    const stream = canvas.captureStream(30);
    pipVideo.srcObject = stream;

    let rafId = 0;
    let stopped = false;

    function tick() {
      if (stopped) return;
      try {
        const vw = sourceVideo.videoWidth;
        const vh = sourceVideo.videoHeight;
        if (vw && vh && (canvas.width !== vw || canvas.height !== vh)) {
          canvas.width = vw;
          canvas.height = vh;
        }
        if (sourceVideo.readyState >= 2) {
          ctx.drawImage(sourceVideo, 0, 0, canvas.width, canvas.height);
          drawSubtitles(ctx, canvas.width, canvas.height, sourceVideo);
        }
      } catch (err) {
        console.error(LOG, 'draw error', err);
      }
      rafId = requestAnimationFrame(tick);
    }
    tick();

    const unbindSync = bindVideoSync(sourceVideo, pipVideo);
    const unbindMediaSession = bindMediaSession(sourceVideo);

    function cleanup() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(rafId);
      unbindMediaSession();
      unbindSync();
      try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      try { pipVideo.srcObject = null; } catch (_) {}
      pipVideo.remove();
    }
    pipVideo.addEventListener('leavepictureinpicture', cleanup, { once: true });

    try {
      await pipVideo.play();
      await pipVideo.requestPictureInPicture();
    } catch (err) {
      console.error(LOG, 'PiP request failed', err);
      cleanup();
    }
  }

  // ────────────────────────────── Boot ──────────────────────────────────

  async function setup() {
    registerSettingsUI();
    await loadSettings();
    exposeConsoleAPI();

    createPipButton();
    setInterval(createPipButton, 2000);
    new MutationObserver(createPipButton).observe(document.body, {
      childList: true,
      subtree: true,
    });

    [
      'fullscreenchange',
      'webkitfullscreenchange',
      'mozfullscreenchange',
      'MSFullscreenChange',
    ].forEach((evt) => document.addEventListener(evt, updateVisibility));
    window.addEventListener('resize', updateVisibility);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }

  console.log(LOG, 'plugin 1.8.1 initialized');
})();
