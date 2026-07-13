import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCanvasRuntimeStore } from '../../stores/useCanvasRuntimeStore';
import { useTabContentStore } from '../../stores/useTabContentStore';
import JourneyFlowTextEmptyState from './JourneyFlowTextEmptyState';

const STAGE_KEYS = [
  'journey?.stages?.thinking',
  'journey?.stages?.building',
  'journey?.stages?.details',
] as const;
const STAGE_DUR = 240; // frames

const BW = 520;
const BH = 520;
const BCX = 260;
const BCY = 260;
const ORBIT_R = 185;
const INNER_R1 = 120;
const INNER_R2 = 68;
// C_RGB resolved at runtime to support light/dark mode
const C_RGB_LIGHT = '116,119,122';
const C_RGB_DARK  = '167,173,180';
function getCanvasColor() {
  return document.documentElement.classList.contains('dark') ? C_RGB_DARK : C_RGB_LIGHT;
}

const ICON_ANGLES: [number, number, number] = [
  -Math.PI / 2,
  -Math.PI / 2 + (2 * Math.PI) / 3,
  -Math.PI / 2 + (4 * Math.PI) / 3,
];

type PulseRing = { r: number; alpha: number; thick?: number };
type FloatingDot = { x: number; y: number; alpha: number; size: number; life: number; maxLife: number };

/** Stable fallback — inline `[]` in a Zustand selector creates a new ref every read and loops re-renders. */
const EMPTY_CHAT_HISTORY: never[] = [];

interface JourneyFlowEmptyStateProps {
  /** Force the animated orbit loader even when there are no messages yet (e.g. during tab loading) */
  loading?: boolean;
}

const JourneyFlowEmptyState: React.FC<JourneyFlowEmptyStateProps> = ({
  loading = false,
}) => {
  const { t } = useTranslation('emptyState');
  // Determine if any messages have been sent in the active chat
  const activeChatId = useCanvasRuntimeStore((s) => s.activeChatId);
  const hasMessages = useTabContentStore((s) =>
    activeChatId
      ? (s.contentByChatId[activeChatId]?.chatHistory?.length ?? 0) > 0
      : false
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const iconRef0 = useRef<HTMLDivElement>(null);
  const iconRef1 = useRef<HTMLDivElement>(null);
  const iconRef2 = useRef<HTMLDivElement>(null);
  const iconRefs = [iconRef0, iconRef1, iconRef2];

  const [activeStage, setActiveStage] = useState(0);
  const [labelOut, setLabelOut] = useState(false);

  const rafRef = useRef<number>(0);
  const frameRef = useRef(0);
  const stageIdxRef = useRef(0);
  const pulseRingsRef = useRef<PulseRing[]>([]);
  const floatingDotsRef = useRef<FloatingDot[]>([]);

  const placeIcons = useCallback(() => {
    ICON_ANGLES.forEach((a, i) => {
      const x = BCX + Math.cos(a) * ORBIT_R;
      const y = BCY + Math.sin(a) * ORBIT_R;
      const el = iconRefs[i].current;
      if (!el) return;
      el.style.left = `${x / 2}px`;
      el.style.top = `${y / 2}px`;
    });
  }, []);

  const triggerStage = useCallback((idx: number) => {
    stageIdxRef.current = idx;
    setActiveStage(idx);
    setLabelOut(true);
    setTimeout(() => {
      setLabelOut(false);
    }, 370);
    for (let k = 0; k < 5; k++) {
      setTimeout(() => {
        pulseRingsRef.current.push({ r: 32, alpha: 0.45, thick: k === 0 ? 1.8 : 1 });
      }, k * 90);
    }
  }, []);

  const drawBg = useCallback((ctx: CanvasRenderingContext2D) => {
    const frame = frameRef.current;
    const stageIdx = stageIdxRef.current;
    ctx.clearRect(0, 0, BW, BH);
    const prog = (frame % STAGE_DUR) / STAGE_DUR;
    const C = getCanvasColor();

    const drawRing = (r: number, dashOn: number, dashOff: number, alpha: number, lw: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([dashOn, dashOff]);
      ctx.arc(BCX, BCY, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${C},${alpha})`;
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };

    const drawTickMarks = (r: number, count: number, alpha: number) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const x1 = BCX + Math.cos(a) * (r - 5);
        const y1 = BCY + Math.sin(a) * (r - 5);
        const x2 = BCX + Math.cos(a) * (r + 5);
        const y2 = BCY + Math.sin(a) * (r + 5);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(${C},${alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const drawRotatingDotRing = (r: number, count: number, speed: number, offset: number, size: number, alpha: number) => {
      for (let i = 0; i < count; i++) {
        const a = offset + (i / count) * Math.PI * 2 + frame * speed;
        const x = BCX + Math.cos(a) * r;
        const y = BCY + Math.sin(a) * r;
        const fade = 0.25 + 0.75 * (i / count);
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${C},${alpha * fade})`;
        ctx.fill();
      }
    };

    drawRing(ORBIT_R, 5, 9, 0.3, 1.2);
    drawRing(INNER_R1, 3, 7, 0.18, 0.8);
    drawRing(INNER_R2, 2, 5, 0.14, 0.7);
    drawRing(ORBIT_R + 18, 2, 14, 0.1, 0.7);

    drawRotatingDotRing(ORBIT_R, 24, 0.004, 0, 2.2, 0.42);
    drawRotatingDotRing(INNER_R1, 16, -0.006, Math.PI / 8, 1.6, 0.28);
    drawRotatingDotRing(INNER_R2 + 8, 10, 0.009, 0, 1.3, 0.2);

    drawTickMarks(ORBIT_R, 12, 0.18);

    // Sweeping arc
    const arcEnd = -Math.PI / 2 + prog * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(BCX, BCY, ORBIT_R, -Math.PI / 2, arcEnd);
    ctx.strokeStyle = `rgba(${C},0.8)`;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Arc tip dot + glow ring
    const tdx = BCX + Math.cos(arcEnd) * ORBIT_R;
    const tdy = BCY + Math.sin(arcEnd) * ORBIT_R;
    ctx.beginPath();
    ctx.arc(tdx, tdy, 5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${C},0.95)`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tdx, tdy, 9, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${C},0.2)`;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Spokes + traveling dots
    ICON_ANGLES.forEach((a, i) => {
      const ix = BCX + Math.cos(a) * ORBIT_R;
      const iy = BCY + Math.sin(a) * ORBIT_R;
      const active = i === stageIdx;
      const segCount = 12;
      for (let s = 0; s < segCount; s++) {
        const t0 = s / segCount;
        const t1 = (s + 0.5) / segCount;
        const x0 = BCX + (ix - BCX) * t0;
        const y0 = BCY + (iy - BCY) * t0;
        const x1c = BCX + (ix - BCX) * t1;
        const y1c = BCY + (iy - BCY) * t1;
        const travelOffset = ((frame * 0.012 + i * 0.6) % 1);
        const dist = Math.min(Math.abs(t0 - travelOffset), 1 - Math.abs(t0 - travelOffset));
        const glow = active ? Math.max(0, 1 - dist * 8) : 0;
        const baseA = active ? 0.28 : 0.1;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1c, y1c);
        ctx.strokeStyle = `rgba(${C},${baseA + glow * 0.5})`;
        ctx.lineWidth = active ? 1.5 : 0.8;
        ctx.stroke();
      }
      for (let d = 0; d < 4; d++) {
        const t = ((frame * 0.008 + i * 0.33 + d / 4) % 1);
        const dx2 = BCX + (ix - BCX) * t;
        const dy2 = BCY + (iy - BCY) * t;
        ctx.beginPath();
        ctx.arc(dx2, dy2, active ? 2.2 : 1.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${C},${active ? 0.55 : 0.15})`;
        ctx.fill();
      }
    });

    // Pulse rings
    pulseRingsRef.current = pulseRingsRef.current.filter((pr) => pr.alpha > 0.01);
    pulseRingsRef.current.forEach((pr) => {
      ctx.beginPath();
      ctx.arc(BCX, BCY, pr.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${C},${pr.alpha})`;
      ctx.lineWidth = pr.thick ?? 1;
      ctx.stroke();
      pr.r += 2.6;
      pr.alpha *= 0.92;
    });

    // Floating fading dots
    floatingDotsRef.current = floatingDotsRef.current.filter((d) => d.life < d.maxLife);
    floatingDotsRef.current.forEach((d) => {
      const lifeFrac = d.life / d.maxLife;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${C},${d.alpha * (1 - lifeFrac)})`;
      ctx.fill();
      d.life++;
    });
  }, []);

  const tick = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    frameRef.current++;
    const frame = frameRef.current;

    if (frame % STAGE_DUR === 0) {
      triggerStage((stageIdxRef.current + 1) % 3);
    }
    if (frame % 10 === 0) {
      pulseRingsRef.current.push({ r: 30, alpha: 0.18, thick: 1 });
    }
    if (frame % 14 === 0) {
      const angRand = Math.random() * Math.PI * 2;
      const rRand = INNER_R2 + Math.random() * (ORBIT_R - INNER_R2 - 20);
      floatingDotsRef.current.push({
        x: BCX + Math.cos(angRand) * rRand,
        y: BCY + Math.sin(angRand) * rRand,
        alpha: 0.35 + Math.random() * 0.25,
        size: 1.4 + Math.random() * 1.8,
        life: 0,
        maxLife: 60 + Math.random() * 60,
      });
    }

    drawBg(ctx);
    rafRef.current = requestAnimationFrame(tick);
  }, [drawBg, triggerStage]);

  // Start/stop the canvas RAF loop depending on whether we're in loader mode
  useEffect(() => {
    if (!hasMessages) return;
    placeIcons();
    triggerStage(0);
    pulseRingsRef.current.push({ r: 30, alpha: 0.45, thick: 1.5 });
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [hasMessages, placeIcons, tick, triggerStage]);

  // Text-only empty state shown when there are no messages yet (new chat)
  if (!hasMessages) {
    return <JourneyFlowTextEmptyState />;
  }

  return (
    <div className="journey-flow-view journey-flow-view--empty" data-state="empty">
      <div className="jfl-scene">
        {/* Soft teal/gold halo glow behind orbit */}
        <div className="jfl-halo" aria-hidden />

        <div className="jfl-orbit-wrap">
          <canvas ref={canvasRef} width={BW} height={BH} className="jfl-canvas" aria-hidden />

          {/* Icon nodes — JS-placed at triangle points on orbit */}
          {([0, 1, 2] as const).map((i) => (
            <div key={i} ref={iconRefs[i]} className={`jfl-icon-node${activeStage === i ? ' is-active' : ''}`}>
              {i === 0 && (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M10 17.6586V20C10 21.1046 10.8954 22 12 22C13.1046 22 14 21.1046 14 20V17.6586M12 2V3M3 12H2M5.5 5.5L4.8999 4.8999M18.5 5.5L19.1002 4.8999M22 12H21M18 12C18 15.3137 15.3137 18 12 18C8.68629 18 6 15.3137 6 12C6 8.68629 8.68629 6 12 6C15.3137 6 18 8.68629 18 12Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {i === 1 && (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M7 9.49958L2 11.9996L11.6422 16.8207C11.7734 16.8863 11.839 16.9191 11.9078 16.932C11.9687 16.9434 12.0313 16.9434 12.0922 16.932C12.161 16.9191 12.2266 16.8863 12.3578 16.8207L22 11.9996L17 9.49958M7 14.4996L2 16.9996L11.6422 21.8207C11.7734 21.8863 11.839 21.9191 11.9078 21.932C11.9687 21.9434 12.0313 21.9434 12.0922 21.932C12.161 21.9191 12.2266 21.8863 12.3578 21.8207L22 16.9996L17 14.4996M2 6.99958L11.6422 2.17846C11.7734 2.11287 11.839 2.08008 11.9078 2.06717C11.9687 2.05574 12.0313 2.05574 12.0922 2.06717C12.161 2.08008 12.2266 2.11287 12.3578 2.17846L22 6.99958L12.3578 11.8207C12.2266 11.8863 12.161 11.9191 12.0922 11.932C12.0313 11.9434 11.9687 11.9434 11.9078 11.932C11.839 11.9191 11.7734 11.8863 11.6422 11.8207L2 6.99958Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {i === 2 && (
                <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M12 12L7.72711 8.43926C7.09226 7.91022 6.77484 7.6457 6.54664 7.32144C6.34444 7.03413 6.19429 6.71354 6.10301 6.37428C6 5.99139 6 5.57819 6 4.7518V2M12 12L16.2729 8.43926C16.9077 7.91022 17.2252 7.6457 17.4534 7.32144C17.6556 7.03413 17.8057 6.71354 17.897 6.37428C18 5.99139 18 5.57819 18 4.7518V2M12 12L7.72711 15.5607C7.09226 16.0898 6.77484 16.3543 6.54664 16.6786C6.34444 16.9659 6.19429 17.2865 6.10301 17.6257C6 18.0086 6 18.4218 6 19.2482V22M12 12L16.2729 15.5607C16.9077 16.0898 17.2252 16.3543 17.4534 16.6786C17.6556 16.9659 17.8057 17.2865 17.897 17.6257C18 18.0086 18 18.4218 18 19.2482V22M4 2H20M4 22H20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </div>
          ))}

          {/* Center bot icon */}
          <div className="jfl-center-node">
            <svg width="32" height="32" viewBox="0 0 20 20" fill="none" aria-hidden>
              <rect x="5.36523" y="2.28857" width="9.26923" height="4.65385" rx="2.32692" stroke="currentColor" strokeWidth="1.5" />
              <rect x="3.82715" y="9.98071" width="12.3462" height="7.73077" rx="3.86538" stroke="currentColor" strokeWidth="1.5" />
              <rect x="7.69238" y="4.61548" width="1.53846" height="1.53846" rx="0.769231" fill="currentColor" />
              <rect x="10.7695" y="4.61548" width="1.53846" height="1.53846" rx="0.769231" fill="currentColor" />
            </svg>
          </div>
        </div>

        {/* Stage label + pip indicators */}
        <div className="jfl-label-area">
          <div className={`jfl-label${labelOut ? ' jfl-label--out' : ''}`}>
            {t(STAGE_KEYS[activeStage])}
          </div>
          <div className="jfl-pips">
            {([0, 1, 2] as const).map((i) => (
              <div key={i} className={`jfl-pip${activeStage === i ? ' is-on' : ''}`} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default JourneyFlowEmptyState;
