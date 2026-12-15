import { useRef, useState, type PointerEvent } from 'react';
import type { Point } from '../../shared/geometry';

const NAMES = ['左上', '右上', '右下', '左下'] as const;

type Props = {
  imageUrl: string;
  width: number;
  height: number;
  corners: Point[];
  onChange: (corners: Point[]) => void;
};

/**
 * 元の写真の上で、紙の四隅を置く。
 * 左上 → 右上 → 右下 → 左下 の順にタップする。置いた後は、つまんで動かせる。
 */
export function CornerEditor({ imageUrl, width, height, corners, onChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  const toImage = (clientX: number, clientY: number): Point | null => {
    const el = svgRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0) return null;
    const x = Math.min(width, Math.max(0, ((clientX - r.left) / r.width) * width));
    const y = Math.min(height, Math.max(0, ((clientY - r.top) / r.height) * height));
    return { x, y };
  };

  const scale = () => {
    const el = svgRef.current;
    const w = el?.getBoundingClientRect().width ?? 0;
    return w > 0 ? width / w : 1;
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    const p = toImage(e.clientX, e.clientY);
    if (!p) return;
    const k = scale();
    // 近くの角があれば、それをつまむ
    let near = -1;
    let best = 28 * k;
    corners.forEach((c, i) => {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < best) {
        best = d;
        near = i;
      }
    });
    if (near >= 0) {
      setDragging(near);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (corners.length < 4) onChange([...corners, p]);
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (dragging === null) return;
    const p = toImage(e.clientX, e.clientY);
    if (!p) return;
    onChange(corners.map((c, i) => (i === dragging ? p : c)));
  };

  const onUp = () => setDragging(null);

  const k = svgRef.current ? scale() : width / 600;
  const next = corners.length < 4 ? NAMES[corners.length] : null;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold" aria-live="polite">
        {next ? `図面の紙の「${next}」の角をタップしてください（${corners.length + 1} / 4）` : '四隅を置きました。ずれていたら、角をつまんで動かしてください'}
      </p>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="図面の写真。紙の四隅を置く"
        className="block h-auto w-full touch-none select-none rounded-lg border border-line bg-white"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <image href={imageUrl} x={0} y={0} width={width} height={height} preserveAspectRatio="none" />
        {corners.length >= 2 && (
          <polygon
            points={corners.map((c) => `${c.x},${c.y}`).join(' ')}
            fill={corners.length === 4 ? 'rgba(194,65,12,0.12)' : 'none'}
            stroke="#c2410c"
            strokeWidth={3 * k}
          />
        )}
        {corners.map((c, i) => (
          <g key={NAMES[i]}>
            <circle cx={c.x} cy={c.y} r={16 * k} fill="rgba(194,65,12,0.25)" stroke="#c2410c" strokeWidth={3 * k} />
            <circle cx={c.x} cy={c.y} r={3 * k} fill="#c2410c" />
            <text x={c.x} y={c.y - 22 * k} fontSize={14 * k} fontWeight={700} fill="#7c2d12" textAnchor="middle" stroke="#ffffff" strokeWidth={4 * k} paintOrder="stroke">
              {NAMES[i]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
