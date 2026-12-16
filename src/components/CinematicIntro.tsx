import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface CinematicIntroProps {
  onComplete: () => void;
  durationMs?: number;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  warm: boolean;
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function createParticleSprite(warm: boolean): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = 32;
  sprite.height = 32;
  const sCtx = sprite.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
    if (warm) {
      grad.addColorStop(0, 'rgba(247, 223, 141, 1)');
      grad.addColorStop(0.45, 'rgba(201, 162, 39, 0.45)');
      grad.addColorStop(1, 'rgba(201, 162, 39, 0)');
    } else {
      grad.addColorStop(0, 'rgba(226, 236, 248, 0.85)');
      grad.addColorStop(0.5, 'rgba(148, 178, 214, 0.25)');
      grad.addColorStop(1, 'rgba(148, 178, 214, 0)');
    }
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 32, 32);
  }
  return sprite;
}

const C_MONOGRAM_PATH = 'M 268 24 H 412 V 60 H 310 V 144 H 412 V 180 H 268 Z';
const KEYSTONE_PATH = 'M 352 84 H 412 V 120 H 352 Z';
const C_PERIMETER = 820;
const KEYSTONE_PERIMETER = 200;
const WORD_PERIMETER = 620;

export function CinematicIntro({ onComplete, durationMs = 6000 }: CinematicIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const exitingRef = useRef(false);
  const skipStartRef = useRef<number | null>(null);
  const [exiting, setExiting] = useState(false);

  // Direct DOM refs so the entire 6-second animation runs at locked 60/120fps with ZERO React re-renders
  const stageRef = useRef<HTMLDivElement | null>(null);
  const beamRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const waveMaskPathRef = useRef<SVGPathElement | null>(null);
  const meniscusGroupRef = useRef<SVGGElement | null>(null);
  const meniscusOuterRef = useRef<SVGPathElement | null>(null);
  const meniscusInnerRef = useRef<SVGPathElement | null>(null);
  const traceGroupRef = useRef<SVGGElement | null>(null);
  const traceCAuraRef = useRef<SVGPathElement | null>(null);
  const traceCCrispRef = useRef<SVGPathElement | null>(null);
  const traceKeystoneRef = useRef<SVGPathElement | null>(null);
  const traceWordRef = useRef<SVGTextElement | null>(null);
  const sweepGroupRef = useRef<SVGGElement | null>(null);
  const sweepRectRef = useRef<SVGRectElement | null>(null);
  const ruleRef = useRef<HTMLDivElement | null>(null);
  const subtitleRef = useRef<HTMLParagraphElement | null>(null);
  const sloganRef = useRef<HTMLParagraphElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const handleSkip = useCallback(() => {
    if (completedRef.current || skipStartRef.current !== null) return;
    skipStartRef.current = performance.now();
    exitingRef.current = true;
    setExiting(true);
    window.setTimeout(finishIntro, 360);
  }, [finishIntro]);

  // Unified zero-react-render rAF loop driving both SVG logo choreography and canvas dust field
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      waveMaskPathRef.current?.setAttribute('d', 'M -120 -40 H 800 V 420 H -120 Z');
      if (traceGroupRef.current) traceGroupRef.current.style.opacity = '0';
      if (meniscusGroupRef.current) meniscusGroupRef.current.style.opacity = '0';
      if (ruleRef.current) {
        ruleRef.current.style.opacity = '1';
        ruleRef.current.style.transform = 'scaleX(1)';
      }
      if (subtitleRef.current) {
        subtitleRef.current.style.opacity = '1';
        subtitleRef.current.style.transform = 'translate3d(0,0,0)';
      }
      if (sloganRef.current) {
        sloganRef.current.style.opacity = '1';
        sloganRef.current.style.transform = 'translate3d(0,0,0)';
      }
      const timer = window.setTimeout(() => {
        exitingRef.current = true;
        setExiting(true);
        window.setTimeout(finishIntro, 240);
      }, 450);
      return () => window.clearTimeout(timer);
    }

    // Prepare lightweight offscreen dust sprites once
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true }) || null;
    const warmSprite = createParticleSprite(true);
    const silverSprite = createParticleSprite(false);

    let width = 0;
    let height = 0;
    let particles: DustParticle[] = [];

    const resize = () => {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = width < 640 ? 28 : 48;
      particles = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -0.14 - Math.random() * 0.26,
        size: (1.0 + Math.random() * 2.1) * 6.8,
        alpha: 0.18 + Math.random() * 0.45,
        phase: idx * 0.7 + Math.random() * Math.PI * 2,
        warm: Math.random() > 0.28,
      }));
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = clamp01(elapsed / durationMs);
      const tSec = elapsed * 0.001;

      // 1. Update canvas dust field using pre-baked sprites (zero gradient heap allocations)
      if (ctx && width > 0 && height > 0 && !exitingRef.current) {
        ctx.clearRect(0, 0, width, height);
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          p.x += p.vx + Math.sin(tSec * 0.9 + p.phase) * 0.11;
          p.y += p.vy;

          if (p.y < -20) {
            p.y = height + 20;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;

          const shimmer = 0.55 + 0.45 * Math.sin(tSec * 1.8 + p.phase);
          ctx.globalAlpha = p.alpha * shimmer;
          ctx.drawImage(
            p.warm ? warmSprite : silverSprite,
            p.x - p.size * 0.5,
            p.y - p.size * 0.5,
            p.size,
            p.size,
          );
        }
        ctx.globalAlpha = 1;
      }

      // 2. Compute 6-second choreography values directly onto DOM refs
      const cTrace = easeOutCubic(progress / 0.28);
      const keyTrace = easeOutCubic((progress - 0.08) / 0.22);
      const wordTrace = easeOutCubic((progress - 0.1) / 0.25);
      const traceGlow =
        progress < 0.22
          ? easeOutCubic(progress / 0.12)
          : 1 - easeInOutCubic((progress - 0.48) / 0.2);

      if (traceGroupRef.current) {
        traceGroupRef.current.style.opacity = traceGlow > 0.005 ? traceGlow.toFixed(3) : '0';
      }
      if (traceGlow > 0.005) {
        const cOffset = String(C_PERIMETER * (1 - cTrace));
        traceCAuraRef.current?.setAttribute('stroke-dashoffset', cOffset);
        traceCCrispRef.current?.setAttribute('stroke-dashoffset', cOffset);
        traceKeystoneRef.current?.setAttribute(
          'stroke-dashoffset',
          String(KEYSTONE_PERIMETER * (1 - keyTrace)),
        );
        traceWordRef.current?.setAttribute(
          'stroke-dashoffset',
          String(WORD_PERIMETER * (1 - wordTrace)),
        );
      }

      // Rising liquid fill wave + molten gold meniscus
      const fillT = easeInOutCubic((progress - 0.23) / 0.39);
      const waveY = 330 - fillT * 366;
      const waveAmp = fillT > 0.02 && fillT < 0.98 ? Math.sin(fillT * Math.PI) * 14 : 0;
      const waveShift = Math.sin(progress * Math.PI * 8) * 32;
      const waveLine = `M -120 ${waveY.toFixed(2)} Q ${(100 + waveShift).toFixed(2)} ${(
        waveY - waveAmp
      ).toFixed(2)} 340 ${(waveY + waveAmp * 0.45).toFixed(2)} T 800 ${waveY.toFixed(2)}`;

      waveMaskPathRef.current?.setAttribute('d', `${waveLine} V 420 H -120 Z`);

      const meniscusOpacity =
        fillT > 0.02 && fillT < 0.98 ? Math.sin(fillT * Math.PI) * 0.95 : 0;
      if (meniscusGroupRef.current) {
        meniscusGroupRef.current.style.opacity =
          meniscusOpacity > 0.01 ? meniscusOpacity.toFixed(3) : '0';
      }
      if (meniscusOpacity > 0.01) {
        meniscusOuterRef.current?.setAttribute('d', waveLine);
        meniscusInnerRef.current?.setAttribute('d', waveLine);
      }

      // Diagonal anamorphic specular sweep
      const sweepT = easeInOutCubic((progress - 0.57) / 0.22);
      const sweepOpacity =
        sweepT > 0.01 && sweepT < 0.99 ? Math.sin(sweepT * Math.PI) * 0.85 : 0;
      if (sweepGroupRef.current) {
        sweepGroupRef.current.style.opacity =
          sweepOpacity > 0.01 ? sweepOpacity.toFixed(3) : '0';
      }
      if (sweepOpacity > 0.01) {
        sweepRectRef.current?.setAttribute('x', (-280 + sweepT * 1160).toFixed(1));
      }

      // Ambient volumetric aura & anamorphic beam
      const auraStrength = easeOutCubic((progress - 0.2) / 0.35);
      const dissolveT = easeInOutCubic((progress - 0.89) / 0.11);
      const beamScaleX = Math.max(0.05, easeOutExpo((progress - 0.32) / 0.36));

      if (beamRef.current) {
        beamRef.current.style.opacity = (auraStrength * 0.55 * (1 - dissolveT)).toFixed(3);
        beamRef.current.style.transform = `translate3d(-50%, -50%, 0) scaleX(${beamScaleX.toFixed(4)})`;
      }
      if (auraRef.current) {
        auraRef.current.style.opacity = (auraStrength * 0.45 * (1 - dissolveT)).toFixed(3);
      }

      // Editorial hairline & slogan lockup
      const ruleReveal = easeOutExpo((progress - 0.61) / 0.18);
      const subtitleReveal = easeOutCubic((progress - 0.65) / 0.18);
      const sloganReveal = easeOutCubic((progress - 0.71) / 0.18);

      if (ruleRef.current) {
        ruleRef.current.style.opacity = ruleReveal.toFixed(3);
        ruleRef.current.style.transform = `scaleX(${ruleReveal.toFixed(4)})`;
      }
      if (subtitleRef.current) {
        subtitleRef.current.style.opacity = subtitleReveal.toFixed(3);
        subtitleRef.current.style.transform = `translate3d(0, ${((1 - subtitleReveal) * 10).toFixed(
          2,
        )}px, 0)`;
      }
      if (sloganRef.current) {
        sloganRef.current.style.opacity = sloganReveal.toFixed(3);
        sloganRef.current.style.transform = `translate3d(0, ${((1 - sloganReveal) * 8).toFixed(
          2,
        )}px, 0)`;
      }

      // Smooth dolly-in camera motion
      if (stageRef.current && !exitingRef.current) {
        const cameraScale = 1.06 - easeOutCubic(progress / 0.88) * 0.06;
        stageRef.current.style.transform = `scale3d(${cameraScale.toFixed(4)}, ${cameraScale.toFixed(
          4,
        )}, 1)`;
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      if (elapsed >= durationMs - 650 && !exitingRef.current) {
        exitingRef.current = true;
        setExiting(true);
      }

      if (elapsed >= durationMs) {
        finishIntro();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [durationMs, finishIntro]);

  return (
    <div
      role="region"
      aria-label="Apresentação institucional CERTI"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#030D19] overflow-hidden select-none transition-opacity duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Pre-rendered Studio Radial Center Glow (GPU static gradient, zero canvas blur cost) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 46%, rgba(22, 68, 118, 0.36) 0%, rgba(10, 37, 64, 0.24) 36%, rgba(2, 8, 16, 0.82) 100%)',
        }}
      />

      {/* Atmospheric cinema canvas with pre-baked sprites */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Anamorphic golden horizon light streak (completely open, no card/box/circle) */}
      <div
        ref={beamRef}
        aria-hidden="true"
        className="absolute left-1/2 top-[43%] w-[min(92vw,980px)] h-[3px] pointer-events-none will-change-transform"
        style={{
          opacity: 0,
          transform: 'translate3d(-50%, -50%, 0) scaleX(0.05)',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(201,162,39,0.18) 18%, rgba(247,223,141,0.9) 50%, rgba(201,162,39,0.18) 82%, transparent 100%)',
        }}
      />

      {/* Volumetric warm-gold aura directly behind free-standing logo (pure radial gradient, zero expensive filter:blur) */}
      <div
        ref={auraRef}
        aria-hidden="true"
        className="absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 w-[min(92vw,840px)] h-[360px] pointer-events-none will-change-[opacity]"
        style={{
          opacity: 0,
          background:
            'radial-gradient(ellipse at center, rgba(201,162,39,0.24) 0%, rgba(24,78,136,0.12) 45%, transparent 72%)',
        }}
      />

      {/* Main Monumental Free-Standing Logo Stage */}
      <div
        ref={stageRef}
        className="relative z-10 flex flex-col items-center justify-center w-full px-4 sm:px-8 will-change-transform"
        style={{
          transform: exiting ? 'scale3d(1.032, 1.032, 1)' : 'scale3d(1.06, 1.06, 1)',
          transition: exiting ? 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
        }}
      >
        <svg
          viewBox="0 0 680 315"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-[min(90vw,720px)] h-auto overflow-visible"
          style={{
            filter: 'drop-shadow(0 18px 36px rgba(2, 10, 22, 0.72))',
          }}
          aria-label="CERTI"
        >
          <defs>
            {/* Sculpted architectural pearl-platinum metallic fill for C & wordmark */}
            <linearGradient id="certi-platinum-fill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="48%" stopColor="#F3F7FC" />
              <stop offset="82%" stopColor="#DCE6F2" />
              <stop offset="100%" stopColor="#C4D3E4" />
            </linearGradient>

            {/* 24k Brushed Gold metallic fill for keystone */}
            <linearGradient id="certi-gold-fill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF0B3" />
              <stop offset="32%" stopColor="#E4BF49" />
              <stop offset="68%" stopColor="#C9A227" />
              <stop offset="100%" stopColor="#8F6A0D" />
            </linearGradient>

            {/* Diagonal anamorphic specular gleam */}
            <linearGradient id="certi-sheen-grad" x1="0%" y1="0%" x2="100%" y2="28%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="38%" stopColor="#FFF7D4" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.92" />
              <stop offset="62%" stopColor="#FFE99A" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>

            {/* Soft optical glow for laser vector trace */}
            <filter id="certi-laser-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            {/* Rising Liquid Fill Mask */}
            <mask id="certi-liquid-mask" maskUnits="userSpaceOnUse" x="-120" y="-40" width="920" height="460">
              <rect x="-120" y="-40" width="920" height="460" fill="black" />
              <path ref={waveMaskPathRef} d="M -120 330 H 800 V 420 H -120 Z" fill="white" />
            </mask>

            {/* Exact Silhouette Mask for meniscus wave & final diagonal specular gleam */}
            <mask id="certi-silhouette-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="680" height="315">
              <rect x="0" y="0" width="680" height="315" fill="black" />
              <path d={C_MONOGRAM_PATH} fill="white" />
              <path d={KEYSTONE_PATH} fill="white" />
              <text
                x="340"
                y="286"
                textAnchor="middle"
                fill="white"
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontSize: '104px',
                  fontWeight: 700,
                  letterSpacing: '0.16em',
                }}
              >
                CERTI
              </text>
            </mask>
          </defs>

          {/* 1. LIQUID METALLIC FILL (strictly clipped to rising wave inside C + Keystone + CERTI) */}
          <g mask="url(#certi-liquid-mask)">
            <path d={C_MONOGRAM_PATH} fill="url(#certi-platinum-fill)" />
            <path d="M 269 25 H 411" stroke="#FFFFFF" strokeOpacity="0.82" strokeWidth="1.6" />
            <path d="M 269 179 H 411" stroke="#8DA4BF" strokeOpacity="0.45" strokeWidth="1.4" />
            <path d={KEYSTONE_PATH} fill="url(#certi-gold-fill)" />
            <path d="M 353 85 H 411" stroke="#FFF8D6" strokeOpacity="0.85" strokeWidth="1.5" />
            <text
              x="340"
              y="286"
              textAnchor="middle"
              fill="url(#certi-platinum-fill)"
              style={{
                fontFamily: "'Fraunces', Georgia, serif",
                fontSize: '104px',
                fontWeight: 700,
                letterSpacing: '0.16em',
              }}
            >
              CERTI
            </text>
          </g>

          {/* 2. MOLTEN GOLD WAVE MENISCUS (glowing liquid crest masked strictly to logo silhouette) */}
          <g ref={meniscusGroupRef} mask="url(#certi-silhouette-mask)" style={{ opacity: 0 }}>
            <path
              ref={meniscusOuterRef}
              d="M -120 330 H 800"
              stroke="#F7DF8D"
              strokeWidth="16"
              strokeLinecap="round"
              fill="none"
              opacity="0.55"
            />
            <path
              ref={meniscusInnerRef}
              d="M -120 330 H 800"
              stroke="#FFF8DB"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* 3. PRECISION LASER VECTOR TRACE (architectural outline drawing) */}
          <g ref={traceGroupRef} style={{ opacity: 0 }}>
            <path
              ref={traceCAuraRef}
              d={C_MONOGRAM_PATH}
              stroke="#C9A227"
              strokeWidth="3.2"
              strokeLinejoin="miter"
              strokeDasharray={C_PERIMETER}
              strokeDashoffset={C_PERIMETER}
              filter="url(#certi-laser-glow)"
              opacity="0.7"
            />
            <path
              ref={traceCCrispRef}
              d={C_MONOGRAM_PATH}
              stroke="#FFF0B8"
              strokeWidth="1.4"
              strokeLinejoin="miter"
              strokeDasharray={C_PERIMETER}
              strokeDashoffset={C_PERIMETER}
            />
            <path
              ref={traceKeystoneRef}
              d={KEYSTONE_PATH}
              stroke="#F7DF8D"
              strokeWidth="2.4"
              strokeDasharray={KEYSTONE_PERIMETER}
              strokeDashoffset={KEYSTONE_PERIMETER}
              filter="url(#certi-laser-glow)"
            />
            <text
              ref={traceWordRef}
              x="340"
              y="286"
              textAnchor="middle"
              fill="none"
              stroke="#E9C85C"
              strokeWidth="1.6"
              strokeDasharray={WORD_PERIMETER}
              strokeDashoffset={WORD_PERIMETER}
              filter="url(#certi-laser-glow)"
              style={{
                fontFamily: "'Fraunces', Georgia, serif",
                fontSize: '104px',
                fontWeight: 700,
                letterSpacing: '0.16em',
              }}
            >
              CERTI
            </text>
          </g>

          {/* 4. ANAMORPHIC CINEMA SPECULAR SHEEN (sweeps strictly across filled logo shapes) */}
          <g ref={sweepGroupRef} mask="url(#certi-silhouette-mask)" style={{ opacity: 0 }}>
            <rect
              ref={sweepRectRef}
              x="-280"
              y="-40"
              width="170"
              height="400"
              transform="skewX(-22)"
              fill="url(#certi-sheen-grad)"
            />
          </g>
        </svg>

        {/* Editorial Tagline & Slogan floating freely below the wordmark */}
        <div className="mt-3 sm:mt-4 flex flex-col items-center text-center max-w-2xl px-4">
          <div
            ref={ruleRef}
            aria-hidden="true"
            className="h-px w-44 sm:w-64 bg-gradient-to-r from-transparent via-[#C9A227] to-transparent origin-center"
            style={{ opacity: 0, transform: 'scaleX(0)' }}
          />
          <p
            ref={subtitleRef}
            className="mt-4 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.26em] text-[#E6C55E]"
            style={{ opacity: 0, transform: 'translate3d(0, 10px, 0)' }}
          >
            Central Nacional de Certidões e Inteligência Imobiliária
          </p>
          <p
            ref={sloganRef}
            className="mt-2 font-display text-base sm:text-xl text-slate-100/90 tracking-tight"
            style={{ opacity: 0, transform: 'translate3d(0, 8px, 0)' }}
          >
            Seu imóvel merece atenção aos detalhes.
          </p>
        </div>
      </div>

      {/* Subtle Bottom Progress Hairline */}
      <div
        aria-hidden="true"
        className="fixed bottom-0 inset-x-0 h-[2px] bg-white/10 pointer-events-none"
      >
        <div
          ref={progressBarRef}
          className="h-full bg-gradient-to-r from-[#C9A227] via-[#F7DF8D] to-[#C9A227] origin-left will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {/* Discreet Rounded Skip Control (zero expensive backdrop-blur over animated canvas) */}
      <button
        type="button"
        onClick={handleSkip}
        className="fixed bottom-6 right-5 sm:bottom-8 sm:right-8 z-20 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#0A2540]/85 hover:bg-[#103255] border border-white/20 hover:border-[#C9A227]/70 rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
      >
        <span>Pular intro</span>
        <ChevronRight className="w-3.5 h-3.5 text-[#C9A227]" />
      </button>
    </div>
  );
}
