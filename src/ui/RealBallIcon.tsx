import React, { useId } from 'react';
import { BALL_COLORS } from '../core/constants';
import type { BallId } from '../core/types';

interface RealBallIconProps {
  id: BallId;
  size?: number;
  className?: string;
  dimmed?: boolean;
}

/**
 * Photorealistic 3D Aramith-style phenolic billiard ball icon (balls 0..15).
 * Renders true spherical shading, curved equatorial stripe perspective on stripes (9..15),
 * overhead glass specular reflection, bottom felt-bounce fill, ringed number medallion,
 * and tournament underlines on 6 & 9.
 */
export const RealBallIcon: React.FC<RealBallIconProps> = React.memo(
  ({ id, size = 20, className = '', dimmed = false }) => {
    const uid = useId().replace(/:/g, '');
    const spec = BALL_COLORS[id];
    const isCue = id === 0;
    const isEight = id === 8;
    const isStripe = spec.stripe;
    const needsUnderline = id === 6 || id === 9;

    const clipId = `ball-clip-${uid}`;
    const shadeId = `ball-shade-${uid}`;
    const ivoryId = `ball-ivory-${uid}`;
    const glossId = `ball-gloss-${uid}`;
    const rimId = `ball-rim-${uid}`;

    return (
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        className={`real-ball-svg ${dimmed ? 'dimmed' : ''} ${className}`}
        aria-label={isCue ? 'Cue ball' : `Ball ${id}`}
        role="img"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="32" cy="32" r="29.5" />
          </clipPath>

          {/* Ivory-cream phenolic base gradient for cue ball & stripe caps */}
          <radialGradient id={ivoryId} cx="35%" cy="28%" r="72%" fx="32%" fy="24%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="48%" stopColor="#f5f1e6" />
            <stop offset="82%" stopColor="#cfc7b6" />
            <stop offset="100%" stopColor="#8a8172" />
          </radialGradient>

          {/* 3D spherical lighting overlay (core shadow + subtle ambient bounce) */}
          <radialGradient id={shadeId} cx="34%" cy="27%" r="72%" fx="30%" fy="23%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.38)" />
            <stop offset="28%" stopColor="rgba(255,255,255,0.06)" />
            <stop offset="62%" stopColor="rgba(0,0,0,0.06)" />
            <stop offset="86%" stopColor="rgba(0,0,0,0.44)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.72)" />
          </radialGradient>

          {/* Overhead phenolic resin glass catchlight */}
          <linearGradient id={glossId} x1="20%" y1="5%" x2="72%" y2="62%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.88)" />
            <stop offset="45%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>

          {/* Subtle bottom-right table bounce rim light */}
          <radialGradient id={rimId} cx="72%" cy="78%" r="48%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="60%" stopColor="rgba(255,255,255,0.04)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {/* Base sphere fill */}
          {isCue || isStripe ? (
            <circle cx="32" cy="32" r="30" fill={`url(#${ivoryId})`} />
          ) : (
            <circle cx="32" cy="32" r="30" fill={isEight ? '#14161b' : spec.primary} />
          )}

          {/* Spherically curved equatorial stripe band for balls 9..15 */}
          {isStripe && (
            <g>
              <path
                d="M 0 18 Q 32 12 64 18 L 64 46 Q 32 52 0 46 Z"
                fill={spec.primary}
              />
              {/* Crisp hairline edge seam between resin stripe and ivory cap */}
              <path
                d="M 0 18 Q 32 12 64 18"
                fill="none"
                stroke="rgba(0,0,0,0.24)"
                strokeWidth="1.2"
              />
              <path
                d="M 0 46 Q 32 52 64 46"
                fill="none"
                stroke="rgba(0,0,0,0.24)"
                strokeWidth="1.2"
              />
            </g>
          )}

          {/* Cue ball Pro-Cup burgundy spin dots */}
          {isCue && (
            <g fill="#b91c1c">
              <circle cx="32" cy="32" r="4.2" />
              <circle cx="13" cy="24" r="2.6" opacity="0.65" />
              <circle cx="51" cy="24" r="2.6" opacity="0.65" />
            </g>
          )}

          {/* Crisp ringed tournament number medallion */}
          {!isCue && (
            <g>
              <circle cx="32" cy="32.5" r="13.2" fill="rgba(0,0,0,0.22)" />
              <circle cx="32" cy="32" r="12.5" fill="#faf7ef" stroke="rgba(0,0,0,0.22)" strokeWidth="0.9" />
              <circle cx="32" cy="32" r="10.7" fill="none" stroke="rgba(0,0,0,0.1)" strokeWidth="0.65" />
              <text
                x="32"
                y={needsUnderline ? '32.2' : '33'}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#0d1017"
                fontFamily="'Barlow Condensed', 'Barlow', system-ui, sans-serif"
                fontWeight="800"
                fontSize={id >= 10 ? '15.5' : '17.5'}
                letterSpacing={id >= 10 ? '-0.6' : '0'}
              >
                {id}
              </text>
              {needsUnderline && (
                <rect x="27.2" y="40.3" width="9.6" height="1.6" rx="0.8" fill="#0d1017" />
              )}
            </g>
          )}

          {/* 3D Spherical shading + soft rim bounce */}
          <circle cx="32" cy="32" r="30" fill={`url(#${shadeId})`} />
          <circle cx="32" cy="32" r="30" fill={`url(#${rimId})`} />

          {/* Crisp overhead phenolic resin specular highlight */}
          <ellipse
            cx="23.5"
            cy="18.5"
            rx="11.5"
            ry="6.8"
            transform="rotate(-26 23.5 18.5)"
            fill={`url(#${glossId})`}
          />
          <ellipse
            cx="20.5"
            cy="15.8"
            rx="4.5"
            ry="2.3"
            transform="rotate(-26 20.5 15.8)"
            fill="rgba(255,255,255,0.82)"
          />
        </g>

        {/* Subtle crisp spherical rim definition */}
        <circle
          cx="32"
          cy="32"
          r="29.5"
          fill="none"
          stroke={isEight ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.35)'}
          strokeWidth="1.2"
        />
      </svg>
    );
  }
);

RealBallIcon.displayName = 'RealBallIcon';
