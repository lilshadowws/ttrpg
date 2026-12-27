import { cx } from '@/ui';

/** Outline, inner edges, and where the number sits, on a 48 by 48 field. */
const SHAPES: Record<string, { outer: string; inner?: string; y?: number; size?: number }> = {
  d4: { outer: 'M24 4 45 41.5H3Z', y: 31, size: 16 },
  d6: { outer: 'M11 6h26a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5Z', size: 22 },
  d8: { outer: 'M24 2 44 24 24 46 4 24Z', inner: 'M4 24 24 34 44 24', y: 20.5, size: 16 },
  d10: { outer: 'M24 2 46 25 24 46 2 25Z', inner: 'M24 2 37 28 24 35 11 28ZM11 28 2 25M37 28 46 25M24 35V46', y: 23.5, size: 14.5 },
  d12: { outer: 'M24 2 37 6.500 45.500 17.500V30.500L37 41.500 24 46 11 41.500 2.500 30.500V17.500L11 6.500Z', inner: 'M24 10 37 19.500 32 35H16L11 19.500ZM24 10V2M37 19.500 45.500 17.500M32 35 37 41.500M16 35 11 41.500M11 19.500 2.500 17.500', y: 25, size: 15 },
  d20: { outer: 'M24 2 44 13V35L24 46 4 35V13Z', inner: 'M24 11 37 33H11ZM24 11V2M24 11 44 13M24 11 4 13M37 33 44 13M37 33 44 35M37 33 24 46M11 33 4 13M11 33 4 35M11 33 24 46', y: 27.5, size: 13 },
  round: { outer: 'M24 3a21 21 0 1 0 0 42 21 21 0 1 0 0-42Z', size: 17 },
  other: { outer: 'M15 4h18l11 11v18L33 44H15L4 33V15Z', size: 17 },
};
const shapeOf = (sides: number) => SHAPES[`d${sides}`] ?? (sides === 2 || sides >= 48 ? SHAPES.round : sides === 3 ? SHAPES.d6 : SHAPES.other);

/** A small drawing of a die, with a number or word on it. */
export function DieGlyph({ sides, text, size = 40, fill = 'currentColor', ink, dim, className }: { sides: number; text?: string | number; size?: number; fill?: string; ink?: string; dim?: boolean; className?: string }) {
  const { outer, inner, y = 24, size: type = 16 } = shapeOf(sides);
  const label = text === undefined ? '' : String(text);
  const fit = label.length <= 2 ? 1 : label.length === 3 ? 0.8 : Math.max(0.36, 2.6 / label.length);
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={cx('shrink-0', dim && 'opacity-40', className)} aria-hidden="true">
      <path d={outer} fill={fill} strokeWidth="2" strokeLinejoin="round" stroke={ink ?? '#fff'} strokeOpacity="0.55" />
      {inner && <path d={inner} fill="none" stroke={ink ?? '#fff'} strokeOpacity="0.32" strokeWidth="1.3" strokeLinejoin="round" />}
      {label && (
        <text x="24" y={y} textAnchor="middle" dominantBaseline="central" fontSize={type * fit} fontWeight="800" fill={ink ?? '#fff'} style={{ fontFeatureSettings: '"tnum"' }}>
          {label}
        </text>
      )}
      {dim && <path d="M8 40 40 8" stroke={ink ?? '#fff'} strokeWidth="2.5" />}
    </svg>
  );
}
