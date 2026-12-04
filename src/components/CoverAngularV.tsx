import { useId } from 'react';

interface CoverAngularVProps {
  /** Horizontal offset class placing the V apex directly behind the avatar center */
  avatarCenterClass: string;
  /** Compact variant for small mini-banners, full for profile hero & step preview */
  size?: 'sm' | 'md' | 'lg';
  /** Adjust opacity when a custom user cover photograph is rendered underneath */
  hasCustomImage?: boolean;
}

export function CoverAngularV({
  avatarCenterClass,
  size = 'lg',
  hasCustomImage = false,
}: CoverAngularVProps) {
  const uid = useId();
  const outerGradId = `angular-v-outer-${uid}`;
  const innerGradId = `angular-v-inner-${uid}`;

  const cutoutHeight = size === 'sm' ? 'h-3' : size === 'md' ? 'h-4' : 'h-6';
  const vWidth =
    size === 'sm' ? 'w-[180px]' : size === 'md' ? 'w-[280px]' : 'w-[340px] sm:w-[440px]';

  return (
    <>
      {/* Centered Angular V Geometric Facets & Chevron Strokes directly behind the Avatar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 ${avatarCenterClass} -translate-x-1/2 ${vWidth} overflow-visible`}
      >
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="xMidYMax slice"
          className={`w-full h-full ${hasCustomImage ? 'opacity-75' : 'opacity-100'}`}
        >
          <defs>
            <linearGradient id={outerGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="rgba(20, 184, 166, 0.28)" />
              <stop offset="100%" stopColor="rgba(15, 118, 110, 0.05)" />
            </linearGradient>
            <linearGradient id={innerGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="rgba(45, 212, 191, 0.34)" />
              <stop offset="100%" stopColor="rgba(15, 23, 42, 0.16)" />
            </linearGradient>
          </defs>

          {/* Outer Angular V Wing */}
          <polygon
            points="20,0 200,162 380,0 334,0 200,120 66,0"
            fill={`url(#${outerGradId})`}
          />

          {/* Inner Angular V Facet */}
          <polygon
            points="90,0 200,104 310,0 264,0 200,64 136,0"
            fill={`url(#${innerGradId})`}
          />

          {/* Crisp Angular V Hairline Accents */}
          <polyline
            points="12,0 200,168 388,0"
            fill="none"
            stroke="rgba(45, 212, 191, 0.65)"
            strokeWidth="2"
          />
          <polyline
            points="56,0 200,128 344,0"
            fill="none"
            stroke="rgba(255, 255, 255, 0.36)"
            strokeWidth="1.35"
          />
          <polyline
            points="110,0 200,82 290,0"
            fill="none"
            stroke="rgba(94, 234, 212, 0.6)"
            strokeWidth="1.35"
          />
        </svg>
      </div>

      {/* Bottom Angular V Cutout (White shoulders rising gently, dipping to a sharp V directly behind avatar center) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 inset-x-0 ${cutoutHeight} overflow-hidden`}
      >
        <div
          className={`absolute bottom-0 ${avatarCenterClass} -translate-x-1/2 w-[2600px] h-full`}
        >
          <svg
            viewBox="0 0 2600 40"
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <polygon
              points="0,18 1175,18 1300,40 1425,18 2600,18 2600,40 0,40"
              className="fill-white dark:fill-slate-900 transition-colors duration-200"
            />
            <polyline
              points="0,18 1175,18 1300,39.5 1425,18 2600,18"
              fill="none"
              stroke="rgba(45, 212, 191, 0.55)"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </div>
    </>
  );
}
