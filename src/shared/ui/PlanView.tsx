import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Point } from '../geometry';

export type PinVariant = 'planned' | 'done' | 'selected' | 'free' | 'ref' | 'pending';

export type PlanPin = {
  id: string;
  x: number;
  y: number;
  label: string;
  variant: PinVariant;
  /** 地点ごとの写真の枚数（あれば右上に出す） */
  count?: number;
  /** 読み上げとツールチップ用の説明 */
  title: string;
  onSelect?: () => void;
};

/** 図面の上に描く向きの矢印。vector は図面の座標での単位ベクトル */
export type PlanArrow = { x: number; y: number; vector: Point };

type Props = {
  imageUrl: string;
  width: number;
  height: number;
  ariaLabel: string;
  pins?: PlanPin[];
  arrow?: PlanArrow | null;
  /** 図面をタップしたとき。p は補正後の画像のpx、pxPerScreenPx は「画面の1pxが画像の何pxか」 */
  onTap?: (p: Point, pxPerScreenPx: number) => void;
  className?: string;
};

const PIN_STYLE: Record<PinVariant, { fill: string; stroke: string; text: string; dash?: string }> = {
  planned: { fill: '#ffffff', stroke: '#4b5563', text: '#1f2937' },
  done: { fill: '#15803d', stroke: '#14532d', text: '#ffffff' },
  selected: { fill: '#c2410c', stroke: '#7c2d12', text: '#ffffff' },
  free: { fill: '#ffffff', stroke: '#4b5563', text: '#1f2937', dash: '3 2' },
  ref: { fill: '#1d4ed8', stroke: '#1e3a8a', text: '#ffffff' },
  pending: { fill: '#fff7ed', stroke: '#c2410c', text: '#7c2d12', dash: '3 2' },
};

/**
 * 補正後の図面と、その上のピン・矢印を描く（SVG。描画ライブラリは使わない）。
 * ピンや文字は、図面の拡大縮小にかかわらず画面上で同じ大きさに見えるようにする。
 */
export function PlanView({ imageUrl, width, height, ariaLabel, pins = [], arrow = null, onTap, className = '' }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [k, setK] = useState(1); // 画面の1pxが画像の何pxか

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setK(width / w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const toImagePoint = (clientX: number, clientY: number): Point | null => {
    const el = svgRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: ((clientX - r.left) / r.width) * width, y: ((clientY - r.top) / r.height) * height };
  };

  const r = 13 * k;
  const hit = 22 * k;
  const stroke = 2 * k;
  const font = 12 * k;

  const onPinKey = (e: KeyboardEvent<SVGGElement>, pin: PlanPin) => {
    if ((e.key === 'Enter' || e.key === ' ') && pin.onSelect) {
      e.preventDefault();
      pin.onSelect();
    }
  };

  let arrowEl = null;
  if (arrow) {
    const len = 60 * k;
    const ex = arrow.x + arrow.vector.x * len;
    const ey = arrow.y + arrow.vector.y * len;
    const head = 14 * k;
    const bx = ex - arrow.vector.x * head;
    const by = ey - arrow.vector.y * head;
    const nx = -arrow.vector.y;
    const ny = arrow.vector.x;
    arrowEl = (
      <g aria-hidden="true">
        <line x1={arrow.x} y1={arrow.y} x2={bx} y2={by} stroke="#c2410c" strokeWidth={5 * k} strokeLinecap="round" />
        <polygon points={`${ex},${ey} ${bx + nx * head * 0.7},${by + ny * head * 0.7} ${bx - nx * head * 0.7},${by - ny * head * 0.7}`} fill="#c2410c" />
      </g>
    );
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className={`block h-auto w-full touch-manipulation select-none rounded-lg border border-line bg-white ${onTap ? 'cursor-crosshair' : ''} ${className}`}
      onClick={(e) => {
        if (!onTap) return;
        const p = toImagePoint(e.clientX, e.clientY);
        if (p) onTap(p, k);
      }}
    >
      <image href={imageUrl} x={0} y={0} width={width} height={height} preserveAspectRatio="none" />
      {arrowEl}
      {pins.map((pin) => {
        const s = PIN_STYLE[pin.variant];
        const isSquare = pin.variant === 'ref';
        const rr = pin.variant === 'selected' ? r * 1.25 : r;
        return (
          <g
            key={pin.id}
            role={pin.onSelect ? 'button' : undefined}
            tabIndex={pin.onSelect ? 0 : undefined}
            aria-label={pin.title}
            className={pin.onSelect ? 'cursor-pointer focus:outline-none' : 'pointer-events-none'}
            onClick={(e) => {
              if (!pin.onSelect) return;
              e.stopPropagation();
              pin.onSelect();
            }}
            onKeyDown={(e) => onPinKey(e, pin)}
          >
            <title>{pin.title}</title>
            <circle cx={pin.x} cy={pin.y} r={hit} fill="transparent" />
            {pin.variant === 'selected' && <circle cx={pin.x} cy={pin.y} r={rr + 6 * k} fill="rgba(194,65,12,0.25)" />}
            {isSquare ? (
              <rect x={pin.x - rr} y={pin.y - rr} width={rr * 2} height={rr * 2} rx={3 * k} fill={s.fill} stroke={s.stroke} strokeWidth={stroke} />
            ) : (
              <circle cx={pin.x} cy={pin.y} r={rr} fill={s.fill} stroke={s.stroke} strokeWidth={stroke} strokeDasharray={s.dash ? s.dash.split(' ').map((v) => Number(v) * k).join(' ') : undefined} />
            )}
            <text x={pin.x} y={pin.y} fontSize={font} fontWeight={700} fill={s.text} textAnchor="middle" dominantBaseline="central">
              {pin.label}
            </text>
            {pin.count !== undefined && pin.count > 0 && (
              <g>
                <circle cx={pin.x + rr * 0.95} cy={pin.y - rr * 0.95} r={9 * k} fill="#15171c" />
                <text x={pin.x + rr * 0.95} y={pin.y - rr * 0.95} fontSize={10 * k} fontWeight={700} fill="#ffffff" textAnchor="middle" dominantBaseline="central">
                  {pin.count}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
