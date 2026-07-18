/**
 * Canvas Panel - WebView panel for Canvas in VS Code
 */

import type { PanelState, PanelPosition } from '../types';

export interface CanvasPanelOptions {
  title: string;
  position: PanelPosition;
  preserveFocus: boolean;
}

export const DEFAULT_PANEL_OPTIONS: CanvasPanelOptions = {
  title: 'Reinvention.AI Canvas',
  position: 'right',
  preserveFocus: true,
};

export class CanvasPanel {
  private state: PanelState;
  private options: CanvasPanelOptions;
  private messageHandlers: Map<string, (data: unknown) => void> = new Map();

  constructor(options: Partial<CanvasPanelOptions> = {}) {
    this.options = { ...DEFAULT_PANEL_OPTIONS, ...options };
    this.state = {
      isVisible: false,
      isPinned: false,
      position: this.options.position,
    };
  }

  show(): void {
    this.state.isVisible = true;
  }

  hide(): void {
    this.state.isVisible = false;
  }

  toggle(): void {
    this.state.isVisible = !this.state.isVisible;
  }

  pin(): void {
    this.state.isPinned = true;
  }

  unpin(): void {
    this.state.isPinned = false;
  }

  setPosition(position: PanelPosition): void {
    this.state.position = position;
  }

  getState(): Readonly<PanelState> {
    return { ...this.state };
  }

  onMessage(type: string, handler: (data: unknown) => void): () => void {
    this.messageHandlers.set(type, handler);
    return () => this.messageHandlers.delete(type);
  }

  postMessage(type: string, data: unknown): void {
    // In real implementation, this would post to webview
    console.info(`[CanvasPanel] Posting message: ${type}`, data);
  }

  handleMessage(message: { type: string; data: unknown }): void {
    const handler = this.messageHandlers.get(message.type);
    if (handler) {
      handler(message.data);
    }
  }

  getHtmlContent(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.options.title}</title>
  <style>
    /* ── EllipseLoader spinner ── */

    /* Spring-elastic spin: 0° → 360° → 270° → 0°  (matches EllipseLoader.scss exactly) */
    @keyframes el-spin {
      0%    { transform: rotate(0deg);   }
      50%   { transform: rotate(360deg); }
      62.5% { transform: rotate(270deg); }
      100%  { transform: rotate(0deg);   }
    }

    @keyframes el-pulse {
      0%, 100% { opacity: 0.4; }
      50%       { opacity: 1;   }
    }

    .el-wrap {
      /* outer div is pre-rotated -90deg in the React component */
      transform: rotate(-90deg);
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: hidden;
      box-sizing: border-box;
      backdrop-filter: blur(3.8px);
    }

    .el-svg {
      position: absolute;
      top: 0; left: 0;
      animation: el-spin var(--el-dur, 2s) ease-in-out infinite;
      transform-origin: center center;
      will-change: transform;
    }

    .el-p1 { animation: el-pulse var(--el-dur, 2s) ease-in-out infinite; animation-delay: 0s; }
    .el-p2 { animation: el-pulse var(--el-dur, 2s) ease-in-out infinite; animation-delay: 0.2s; }
    .el-p3 { animation: el-pulse var(--el-dur, 2s) ease-in-out infinite; animation-delay: 0.4s; }
    .el-p4 { animation: el-pulse var(--el-dur, 2s) ease-in-out infinite; animation-delay: 0.6s; }
    .el-p5 { animation: el-pulse var(--el-dur, 2s) ease-in-out infinite; animation-delay: 0.8s; }

    /* ── Full-screen loader overlay ── */
    #el-overlay {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 18px;
      background: var(--color-bg-default);
      transition: opacity 0.5s ease;
    }
    #el-overlay.fade-out {
      opacity: 0;
      pointer-events: none;
    }
    #el-overlay.hidden {
      display: none;
    }
    #el-overlay-text {
      font-size: 14px;
      font-weight: 500;
      color: var(--color-text-secondary);
      letter-spacing: 0.01em;
    }

    /* ── Design tokens (light mode) ── */
    :root {
      --color-bg-default:      #fcfcfc;
      --color-bg-muted:        #f5f8f8;
      --color-bg-white:        #ffffff;
      --color-text-primary:    #1e163c;
      --color-text-secondary:  #74777a;
      --color-text-muted:      #74777a;
      --color-border-default:  #dfe7e8;
      --color-accent-teal-pale:#9fdce1;
      --color-accent-gold-pale:#efe3cb;
      --color-brand-teal:      #46afb8;
      --color-brand-gold:      #e5c990;
      --radius-full:           999px;
      --transition-base:       200ms ease-in-out;
      --font-family-primary:   'Segoe UI', system-ui, -apple-system, sans-serif;
    }

    /* ── Dark mode: class on <html> ── */
    .dark {
      --color-bg-default:     #14141f;
      --color-bg-muted:       #1a1a27;
      --color-bg-white:       #14141f;
      --color-text-primary:   #ffffff;
      --color-text-secondary: #a7adb4;
      --color-text-muted:     #a7adb4;
      --color-border-default: #2a3137;
      --color-accent-teal-pale: rgba(70,175,184,0.18);
      --color-accent-gold-pale: rgba(217,164,57,0.18);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      width: 100%; height: 100%;
      background: var(--color-bg-default);
      font-family: var(--font-family-primary);
      overflow: hidden;
    }

    /* ── Board shell with dot pattern ── */
    #canvas-root {
      width: 100vw; height: 100vh;
      background-color: var(--color-bg-muted);
      background-image: radial-gradient(circle, rgba(156,163,175,0.4) 1px, transparent 1px);
      background-size: 16px 16px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* ── Empty-state scene ── */
    .jfl-scene {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 24px;
      padding: clamp(1.5rem, 4vh, 3rem) 1rem clamp(1.5rem, 4vh, 2.5rem);
    }

    /* Soft teal+gold radial halo behind the orbit */
    .jfl-halo {
      position: absolute;
      width: 480px; height: 480px;
      border-radius: var(--radius-full);
      pointer-events: none;
      background:
        radial-gradient(circle at 36% 30%, color-mix(in srgb, var(--color-accent-teal-pale) 72%, transparent) 0%, transparent 40%),
        radial-gradient(circle at 64% 72%, color-mix(in srgb, var(--color-accent-gold-pale) 68%, transparent) 0%, transparent 44%);
      filter: blur(22px);
      opacity: 0.82;
    }

    /* Canvas + icon overlay wrapper */
    .jfl-orbit-wrap {
      position: relative;
      width: 260px; height: 260px;
      flex-shrink: 0;
    }

    .jfl-canvas {
      position: absolute;
      inset: 0;
      width: 260px; height: 260px;
      pointer-events: none;
    }

    /* Orbiting icon nodes */
    .jfl-icon-node {
      position: absolute;
      width: 48px; height: 48px;
      border-radius: var(--radius-full);
      background: var(--color-bg-white);
      border: 1px solid color-mix(in srgb, var(--color-text-secondary) 40%, transparent);
      color: color-mix(in srgb, var(--color-text-secondary) 45%, transparent);
      display: flex;
      align-items: center;
      justify-content: center;
      transform: translate(-50%, -50%);
      transition: border-color var(--transition-base), color var(--transition-base), transform var(--transition-base);
      will-change: transform;
    }
    .jfl-icon-node svg { width: 20px; height: 20px; }
    .jfl-icon-node.is-active {
      border-color: var(--color-text-secondary);
      color: var(--color-text-secondary);
      transform: translate(-50%, -50%) scale(1.07);
    }

    /* Center bot node */
    .jfl-center-node {
      position: absolute;
      top: 50%; left: 50%;
      width: 62px; height: 62px;
      border-radius: var(--radius-full);
      background: var(--color-bg-white);
      border: 1.5px solid var(--color-text-secondary);
      color: var(--color-text-secondary);
      display: flex;
      align-items: center;
      justify-content: center;
      transform: translate(-50%, -50%);
      animation: jfl-center-pulse 2.2s ease-in-out infinite;
    }
    .jfl-center-node svg { width: 32px; height: 32px; }

    @keyframes jfl-center-pulse {
      0%, 100% { transform: translate(-50%, -50%) scale(1); }
      50%       { transform: translate(-50%, -50%) scale(1.05); }
    }

    /* Label + pips area */
    .jfl-label-area {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      min-height: 52px;
    }

    .jfl-label {
      font-size: 16px;
      font-weight: 500;
      color: var(--color-text-secondary);
      text-align: center;
      min-height: 24px;
      opacity: 1;
      transform: translateY(0);
      transition: opacity 0.35s ease, transform 0.35s ease;
    }
    .jfl-label.out {
      opacity: 0;
      transform: translateY(-7px);
    }

    .jfl-pips {
      display: flex;
      gap: 7px;
    }

    .jfl-pip {
      width: 6px; height: 6px;
      border-radius: var(--radius-full);
      background: color-mix(in srgb, var(--color-text-secondary) 36%, transparent);
      transition: background var(--transition-base), transform var(--transition-base);
    }
    .jfl-pip.is-on {
      background: var(--color-text-secondary);
      transform: scale(1.5);
    }

    @media (max-width: 400px) {
      .jfl-orbit-wrap, .jfl-canvas { width: 220px; height: 220px; }
      .jfl-halo { width: 360px; height: 360px; }
    }
  </style>
</head>
<body>
  <div id="el-overlay">
    <!--
      EllipseLoader — exact port of web/library/components/EllipseLoader/EllipseLoader.tsx
      5 concentric SVG circles, teal→gold gradient, spring-elastic spin + staggered pulse-opacity.
      Default size=102px, speed=2s (--el-dur).
    -->
    <div class="el-wrap" style="width:102px;height:102px;--el-dur:2s;">
      <svg
        class="el-svg"
        width="102" height="102"
        viewBox="0 0 100 100"
      >
        <defs>
          <linearGradient
            id="el-grad"
            x1="0" y1="0" x2="100" y2="0"
            gradientUnits="userSpaceOnUse"
            gradientTransform="rotate(265.5 50 50)"
          >
            <stop offset="0%"   stop-color="#46AFB8" />
            <stop offset="100%" stop-color="#D9A439" />
          </linearGradient>
        </defs>

        <!-- pulse-1: r≈36.33, thin outer ring -->
        <g transform="rotate(-38.02 50 50)" class="el-p1">
          <circle cx="50" cy="50" r="36.33" stroke="url(#el-grad)" stroke-width="2.06" fill="none" opacity="0.5"/>
        </g>

        <!-- pulse-2: r≈41.43, outermost thin ring -->
        <g transform="rotate(-165.14 50 50)" class="el-p2">
          <circle cx="50" cy="50" r="41.43" stroke="url(#el-grad)" stroke-width="2.06" fill="none" opacity="0.2"/>
        </g>

        <!-- pulse-3: r≈28.76, mid ring -->
        <g transform="rotate(-146.91 50 50)" class="el-p3">
          <circle cx="50" cy="50" r="28.76" stroke="url(#el-grad)" stroke-width="2.06" fill="none" opacity="0.7"/>
        </g>

        <!-- pulse-4: r≈20.92, thick inner band (strokeWidth=12.05) -->
        <g transform="rotate(-90 50 50)" class="el-p4">
          <circle cx="50" cy="50" r="20.92" stroke="url(#el-grad)" stroke-width="12.05" fill="none" opacity="0.3"/>
        </g>

        <!-- pulse-5: r≈16.48, smallest thin ring -->
        <g transform="rotate(87.35 50 50)" class="el-p5">
          <circle cx="50" cy="50" r="16.48" stroke="url(#el-grad)" stroke-width="1.82" fill="none" opacity="0.3"/>
        </g>
      </svg>
    </div>
    <span id="el-overlay-text">Loading Canvas…</span>
  </div>

  <div id="canvas-root">
    <div class="jfl-scene">
      <div class="jfl-halo" aria-hidden="true"></div>

      <div class="jfl-orbit-wrap">
        <canvas id="jfl-canvas" width="520" height="520" class="jfl-canvas" aria-hidden="true"></canvas>

        <!-- Icon nodes at triangle positions — JS will place them -->
        <div id="icon-0" class="jfl-icon-node">
          <!-- Lightbulb -->
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M10 17.6586V20C10 21.1046 10.8954 22 12 22C13.1046 22 14 21.1046 14 20V17.6586M12 2V3M3 12H2M5.5 5.5L4.8999 4.8999M18.5 5.5L19.1002 4.8999M22 12H21M18 12C18 15.3137 15.3137 18 12 18C8.68629 18 6 15.3137 6 12C6 8.68629 8.68629 6 12 6C15.3137 6 18 8.68629 18 12Z"
              stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div id="icon-1" class="jfl-icon-node">
          <!-- Layers/stack -->
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M7 9.49958L2 11.9996L11.6422 16.8207C11.7734 16.8863 11.839 16.9191 11.9078 16.932C11.9687 16.9434 12.0313 16.9434 12.0922 16.932C12.161 16.9191 12.2266 16.8863 12.3578 16.8207L22 11.9996L17 9.49958M7 14.4996L2 16.9996L11.6422 21.8207C11.7734 21.8863 11.839 21.9191 11.9078 21.932C11.9687 21.9434 12.0313 21.9434 12.0922 21.932C12.161 21.9191 12.2266 21.8863 12.3578 21.8207L22 16.9996L17 14.4996M2 6.99958L11.6422 2.17846C11.7734 2.11287 11.839 2.08008 11.9078 2.06717C11.9687 2.05574 12.0313 2.05574 12.0922 2.06717C12.161 2.08008 12.2266 2.11287 12.3578 2.17846L22 6.99958L12.3578 11.8207C12.2266 11.8863 12.161 11.9191 12.0922 11.932C12.0313 11.9434 11.9687 11.9434 11.9078 11.932C11.839 11.9191 11.7734 11.8863 11.6422 11.8207L2 6.99958Z"
              stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div id="icon-2" class="jfl-icon-node">
          <!-- Hourglass -->
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 12L7.72711 8.43926C7.09226 7.91022 6.77484 7.6457 6.54664 7.32144C6.34444 7.03413 6.19429 6.71354 6.10301 6.37428C6 5.99139 6 5.57819 6 4.7518V2M12 12L16.2729 8.43926C16.9077 7.91022 17.2252 7.6457 17.4534 7.32144C17.6556 7.03413 17.8057 6.71354 17.897 6.37428C18 5.99139 18 5.57819 18 4.7518V2M12 12L7.72711 15.5607C7.09226 16.0898 6.77484 16.3543 6.54664 16.6786C6.34444 16.9659 6.19429 17.2865 6.10301 17.6257C6 18.0086 6 18.4218 6 19.2482V22M12 12L16.2729 15.5607C16.9077 16.0898 17.2252 16.3543 17.4534 16.6786C17.6556 16.9659 17.8057 17.2865 17.897 17.6257C18 18.0086 18 18.4218 18 19.2482V22M4 2H20M4 22H20"
              stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>

        <!-- Center bot icon -->
        <div class="jfl-center-node">
          <svg width="32" height="32" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect x="5.36523" y="2.28857" width="9.26923" height="4.65385" rx="2.32692" stroke="currentColor" stroke-width="1.5"/>
            <rect x="3.82715" y="9.98071" width="12.3462" height="7.73077" rx="3.86538" stroke="currentColor" stroke-width="1.5"/>
            <rect x="7.69238" y="4.61548" width="1.53846" height="1.53846" rx="0.769231" fill="currentColor"/>
            <rect x="10.7695" y="4.61548" width="1.53846" height="1.53846" rx="0.769231" fill="currentColor"/>
          </svg>
        </div>
      </div>

      <!-- Stage label + pip dots -->
      <div class="jfl-label-area">
        <div id="jfl-label" class="jfl-label">Thinking / analysing</div>
        <div class="jfl-pips">
          <div class="jfl-pip is-on" id="pip-0"></div>
          <div class="jfl-pip" id="pip-1"></div>
          <div class="jfl-pip" id="pip-2"></div>
        </div>
      </div>
    </div>
  </div>

  <script>
    // ── Dismiss EllipseLoader overlay after 1.6 s ──
    // (In production, call dismissLoader() once real content/data is ready.)
    const elOverlay = document.getElementById('el-overlay');
    function dismissLoader() {
      if (!elOverlay) return;
      elOverlay.classList.add('fade-out');
      elOverlay.addEventListener('transitionend', function() {
        elOverlay.classList.add('hidden');
      }, { once: true });
    }
    setTimeout(dismissLoader, 1600);

    // ── Constants (mirrors JourneyFlowEmptyState.tsx exactly) ──
    const STAGES     = ['Thinking / analysing', 'Building your idea', 'Working out the details'];
    const STAGE_DUR  = 240;   // frames per stage cycle
    const BW = 520, BH = 520, BCX = 260, BCY = 260;
    const ORBIT_R  = 185;
    const INNER_R1 = 120;
    const INNER_R2 = 68;
    const ICON_ANGLES = [
      -Math.PI / 2,
      -Math.PI / 2 + (2 * Math.PI) / 3,
      -Math.PI / 2 + (4 * Math.PI) / 3,
    ];

    // ── Color helper: picks light/dark based on VS Code body class ──
    function getC() {
      return document.documentElement.classList.contains('dark')
        ? '167,173,180'
        : '116,119,122';
    }

    // ── State ──
    const canvas      = document.getElementById('jfl-canvas');
    const ctx         = canvas.getContext('2d');
    const labelEl     = document.getElementById('jfl-label');
    const iconEls     = [0,1,2].map(i => document.getElementById('icon-' + i));
    const pipEls      = [0,1,2].map(i => document.getElementById('pip-' + i));
    let frame         = 0;
    let stageIdx      = 0;
    let pulseRings    = [];   // { r, alpha, thick }
    let floatingDots  = [];   // { x, y, alpha, size, life, maxLife }

    // ── Place icon nodes at triangle orbit positions ──
    function placeIcons() {
      ICON_ANGLES.forEach(function(a, i) {
        const x = BCX + Math.cos(a) * ORBIT_R;
        const y = BCY + Math.sin(a) * ORBIT_R;
        iconEls[i].style.left = (x / 2) + 'px';
        iconEls[i].style.top  = (y / 2) + 'px';
      });
    }

    // ── Stage transition ──
    function triggerStage(idx) {
      stageIdx = idx;
      // Update active icon
      iconEls.forEach(function(el, i) {
        el.classList.toggle('is-active', i === idx);
      });
      // Update pips
      pipEls.forEach(function(el, i) {
        el.classList.toggle('is-on', i === idx);
      });
      // Animate label out → swap text → in
      labelEl.classList.add('out');
      setTimeout(function() {
        labelEl.textContent = STAGES[idx];
        labelEl.classList.remove('out');
      }, 370);
      // Emit 5 staggered pulse rings
      for (let k = 0; k < 5; k++) {
        setTimeout(function(kk) {
          pulseRings.push({ r: 32, alpha: 0.45, thick: kk === 0 ? 1.8 : 1 });
        }.bind(null, k), k * 90);
      }
    }

    // ── Canvas draw (mirrors drawBg in the React component) ──
    function drawBg() {
      ctx.clearRect(0, 0, BW, BH);
      const prog = (frame % STAGE_DUR) / STAGE_DUR;
      const C = getC();

      function drawRing(r, dashOn, dashOff, alpha, lw) {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([dashOn, dashOff]);
        ctx.arc(BCX, BCY, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(' + C + ',' + alpha + ')';
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      function drawTickMarks(r, count, alpha) {
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const x1 = BCX + Math.cos(a) * (r - 5);
          const y1 = BCY + Math.sin(a) * (r - 5);
          const x2 = BCX + Math.cos(a) * (r + 5);
          const y2 = BCY + Math.sin(a) * (r + 5);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = 'rgba(' + C + ',' + alpha + ')';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      function drawRotatingDotRing(r, count, speed, offset, size, alpha) {
        for (let i = 0; i < count; i++) {
          const a = offset + (i / count) * Math.PI * 2 + frame * speed;
          const x = BCX + Math.cos(a) * r;
          const y = BCY + Math.sin(a) * r;
          const fade = 0.25 + 0.75 * (i / count);
          ctx.beginPath();
          ctx.arc(x, y, size, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + C + ',' + (alpha * fade) + ')';
          ctx.fill();
        }
      }

      // 4 dashed concentric rings
      drawRing(ORBIT_R,      5,  9,  0.30, 1.2);
      drawRing(INNER_R1,     3,  7,  0.18, 0.8);
      drawRing(INNER_R2,     2,  5,  0.14, 0.7);
      drawRing(ORBIT_R + 18, 2, 14,  0.10, 0.7);

      // Rotating dot rings on each orbit
      drawRotatingDotRing(ORBIT_R,        24,  0.004,        0, 2.2, 0.42);
      drawRotatingDotRing(INNER_R1,       16, -0.006, Math.PI/8, 1.6, 0.28);
      drawRotatingDotRing(INNER_R2 + 8,  10,  0.009,        0, 1.3, 0.20);

      // 12 tick marks on outer ring
      drawTickMarks(ORBIT_R, 12, 0.18);

      // Sweeping arc (progress over one stage cycle)
      const arcEnd = -Math.PI / 2 + prog * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(BCX, BCY, ORBIT_R, -Math.PI / 2, arcEnd);
      ctx.strokeStyle = 'rgba(' + C + ',0.8)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Arc tip dot + glow ring
      const tdx = BCX + Math.cos(arcEnd) * ORBIT_R;
      const tdy = BCY + Math.sin(arcEnd) * ORBIT_R;
      ctx.beginPath();
      ctx.arc(tdx, tdy, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + C + ',0.95)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tdx, tdy, 9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + C + ',0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Spokes + traveling particles to each icon
      ICON_ANGLES.forEach(function(a, i) {
        const ix = BCX + Math.cos(a) * ORBIT_R;
        const iy = BCY + Math.sin(a) * ORBIT_R;
        const active = i === stageIdx;
        const segCount = 12;
        for (let s = 0; s < segCount; s++) {
          const t0 = s / segCount;
          const t1 = (s + 0.5) / segCount;
          const x0  = BCX + (ix - BCX) * t0;
          const y0  = BCY + (iy - BCY) * t0;
          const x1c = BCX + (ix - BCX) * t1;
          const y1c = BCY + (iy - BCY) * t1;
          const travelOffset = ((frame * 0.012 + i * 0.6) % 1);
          const dist = Math.min(Math.abs(t0 - travelOffset), 1 - Math.abs(t0 - travelOffset));
          const glow  = active ? Math.max(0, 1 - dist * 8) : 0;
          const baseA = active ? 0.28 : 0.10;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1c, y1c);
          ctx.strokeStyle = 'rgba(' + C + ',' + (baseA + glow * 0.5) + ')';
          ctx.lineWidth = active ? 1.5 : 0.8;
          ctx.stroke();
        }
        for (let d = 0; d < 4; d++) {
          const t = ((frame * 0.008 + i * 0.33 + d / 4) % 1);
          const dx2 = BCX + (ix - BCX) * t;
          const dy2 = BCY + (iy - BCY) * t;
          ctx.beginPath();
          ctx.arc(dx2, dy2, active ? 2.2 : 1.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + C + ',' + (active ? 0.55 : 0.15) + ')';
          ctx.fill();
        }
      });

      // Expanding pulse rings
      pulseRings = pulseRings.filter(function(pr) { return pr.alpha > 0.01; });
      pulseRings.forEach(function(pr) {
        ctx.beginPath();
        ctx.arc(BCX, BCY, pr.r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(' + C + ',' + pr.alpha + ')';
        ctx.lineWidth = pr.thick || 1;
        ctx.stroke();
        pr.r     += 2.6;
        pr.alpha *= 0.92;
      });

      // Floating fading dots
      floatingDots = floatingDots.filter(function(d) { return d.life < d.maxLife; });
      floatingDots.forEach(function(d) {
        const lifeFrac = d.life / d.maxLife;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + C + ',' + (d.alpha * (1 - lifeFrac)) + ')';
        ctx.fill();
        d.life++;
      });
    }

    // ── Main RAF loop ──
    function tick() {
      frame++;

      // Advance stage every STAGE_DUR frames
      if (frame % STAGE_DUR === 0) {
        triggerStage((stageIdx + 1) % 3);
      }
      // Gentle periodic pulse every 10 frames
      if (frame % 10 === 0) {
        pulseRings.push({ r: 30, alpha: 0.18, thick: 1 });
      }
      // Random floating dot every 14 frames
      if (frame % 14 === 0) {
        const angRand = Math.random() * Math.PI * 2;
        const rRand   = INNER_R2 + Math.random() * (ORBIT_R - INNER_R2 - 20);
        floatingDots.push({
          x: BCX + Math.cos(angRand) * rRand,
          y: BCY + Math.sin(angRand) * rRand,
          alpha: 0.35 + Math.random() * 0.25,
          size:  1.4  + Math.random() * 1.8,
          life: 0,
          maxLife: 60 + Math.random() * 60,
        });
      }

      drawBg();
      requestAnimationFrame(tick);
    }

    // ── Boot ──
    placeIcons();
    triggerStage(0);
    pulseRings.push({ r: 30, alpha: 0.45, thick: 1.5 });
    requestAnimationFrame(tick);

    // ── VS Code theme bridge ──
    // VS Code injects a body class 'vscode-dark' or 'vscode-light'.
    // Map that to our .dark token class on <html>.
    function syncTheme() {
      const isDark =
        document.body.classList.contains('vscode-dark') ||
        document.body.classList.contains('vscode-high-contrast');
      document.documentElement.classList.toggle('dark', isDark);
    }
    syncTheme();
    new MutationObserver(syncTheme).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  </script>
</body>
</html>`;
  }

  dispose(): void {
    this.messageHandlers.clear();
    this.state.isVisible = false;
  }
}

