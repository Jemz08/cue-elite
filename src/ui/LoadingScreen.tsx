import React, { useEffect, useRef, useState } from 'react';

export interface LoadingScreenProps {
  /** Real measured boot progress in [0, 100] */
  progress: number;
  /** Concise live stage status (e.g. "Loading audio (4/6)") */
  stageLabel: string;
  /** True while the loading overlay is smoothly crossfading out into the live 3D menu */
  exiting: boolean;
}

const SPARK_SEEDS: ReadonlyArray<{
  left: string;
  bottom: string;
  size: number;
  delay: string;
  dur: string;
  driftX: string;
  violet?: boolean;
}> = [
  { left: '12%', bottom: '12%', size: 4, delay: '0s', dur: '2.9s', driftX: '18px' },
  { left: '19%', bottom: '8%', size: 3, delay: '0.6s', dur: '2.4s', driftX: '24px' },
  { left: '26%', bottom: '16%', size: 5, delay: '1.1s', dur: '3.2s', driftX: '-14px', violet: true },
  { left: '34%', bottom: '10%', size: 3, delay: '0.3s', dur: '2.7s', driftX: '16px' },
  { left: '43%', bottom: '7%', size: 4, delay: '1.5s', dur: '2.5s', driftX: '-12px' },
  { left: '54%', bottom: '9%', size: 4, delay: '0.8s', dur: '2.8s', driftX: '15px' },
  { left: '63%', bottom: '11%', size: 3, delay: '1.9s', dur: '2.6s', driftX: '-18px' },
  { left: '72%', bottom: '14%', size: 5, delay: '0.4s', dur: '3.1s', driftX: '-22px' },
  { left: '81%', bottom: '9%', size: 3, delay: '1.3s', dur: '2.4s', driftX: '-16px' },
  { left: '16%', bottom: '38%', size: 4, delay: '0.9s', dur: '3.4s', driftX: '14px', violet: true },
  { left: '29%', bottom: '44%', size: 3, delay: '1.7s', dur: '3.0s', driftX: '10px', violet: true },
  { left: '88%', bottom: '18%', size: 4, delay: '0.2s', dur: '2.9s', driftX: '-20px' },
];

/**
 * Full-bleed championship loading screen reusing the user's Hallow Reaper splash artwork
 * with a genuinely working, live-tracked molten fiery-gold progress bar.
 */
export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  stageLabel,
  exiting,
}) => {
  const targetRef = useRef(Math.max(0, Math.min(100, progress)));
  targetRef.current = Math.max(0, Math.min(100, progress));

  const [displayProgress, setDisplayProgress] = useState(() =>
    Math.max(0, Math.min(100, progress))
  );
  const currentRef = useRef(displayProgress);

  // Smooth frame-rate-independent glide toward the real measured asset progress
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const target = targetRef.current;
      const cur = currentRef.current;
      if (cur < target) {
        const diff = target - cur;
        // Responsive ease-out chase with minimum forward velocity so the bar feels alive & accurate
        const speed = Math.max(22, diff * 7.5);
        const next = Math.min(target, cur + speed * dt);
        currentRef.current = next;
        setDisplayProgress(next);
      } else if (cur > target) {
        currentRef.current = target;
        setDisplayProgress(target);
      }

      if (!exiting || currentRef.current < 99.8) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [exiting]);

  const clampedPct = Math.max(0, Math.min(100, displayProgress));
  const roundedPct = Math.round(clampedPct);

  return (
    <div
      className={`loading-screen ${exiting ? 'exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Loading CUE: ELITE, ${roundedPct}%`}
    >
      {/* Full-bleed cleaned key art */}
      <img
        src="./loading-bg.webp"
        alt=""
        aria-hidden="true"
        className="loading-bg-img"
        loading="eager"
        decoding="sync"
        draggable={false}
      />

      {/* Atmospheric vignette framing the molten progress bar */}
      <div className="loading-vignette" aria-hidden="true" />

      {/* Subtle GPU-composited drifting ember & spectral sparks */}
      <div className="loading-sparks" aria-hidden="true">
        {SPARK_SEEDS.map((s, idx) => (
          <span
            key={idx}
            className={`loading-ember ${s.violet ? 'violet' : ''}`}
            style={
              {
                left: s.left,
                bottom: s.bottom,
                width: `${s.size}px`,
                height: `${s.size}px`,
                animationDelay: s.delay,
                animationDuration: s.dur,
                '--spark-dx': s.driftX,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Lower-center live molten progress bar */}
      <div className="loading-dock">
        <div className="loading-header-row">
          <span className="loading-title">LOADING...</span>
        </div>

        <div
          className="loading-bar-frame"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={roundedPct}
          aria-valuetext={`${roundedPct}% — ${stageLabel}`}
        >
          <div className="loading-bar-track">
            {/* Real live molten fiery-gold fill */}
            <div
              className="loading-bar-fill"
              style={{ width: `${clampedPct.toFixed(2)}%` }}
            >
              <div className="loading-bar-plasma" aria-hidden="true" />
              <div className="loading-bar-specular" aria-hidden="true" />
            </div>

            {/* White-hot glowing leading edge flare tracking live bar tip */}
            {clampedPct > 1.5 && (
              <span
                className="loading-bar-head-glow"
                style={{ left: `${clampedPct.toFixed(2)}%` }}
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <div className="loading-meta">
          <span className="loading-stage">{stageLabel}</span>
          <span className="loading-pct mono">{roundedPct}%</span>
        </div>
      </div>
    </div>
  );
};
