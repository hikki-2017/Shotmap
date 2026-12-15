import { correctedSize, validateQuad, type PaperRatio, type Point } from '../../shared/geometry';
import { canvasToBlob } from '../../shared/image/canvas';
import { warpToRectangle } from '../../shared/image/warp';

/** 画面で選べる用紙の比率 */
export type PaperKind = 'a_portrait' | 'a_landscape' | 'from_corners';

export function toPaperKind(v: string): PaperKind {
  return v === 'a_portrait' || v === 'from_corners' ? v : 'a_landscape';
}

export const PAPER_OPTIONS: ReadonlyArray<{ value: PaperKind; label: string }> = [
  { value: 'a_portrait', label: 'A判・縦（A3・A4など）' },
  { value: 'a_landscape', label: 'A判・横（A3・A4など）' },
  { value: 'from_corners', label: 'A判以外（四隅の形から決める）' },
];

/** 補正後の長辺（図面の文字がつぶれないよう、大きめにする） */
const CORRECTED_LONG = 2400;

/** 四隅と用紙の比率から、真上から見た図面の画像を作る */
export async function correctPlan(
  source: ImageBitmap,
  corners: Point[],
  paper: PaperKind,
): Promise<{ blob: Blob; width: number; height: number }> {
  const quad = validateQuad(corners);
  const ratio: PaperRatio = { kind: paper };
  const { width, height } = correctedSize(quad, ratio, CORRECTED_LONG);
  const canvas = warpToRectangle(source, quad, width, height);
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
  return { blob, width, height };
}

/** 最初に置いておく四隅（写真の少し内側） */
export function defaultCorners(width: number, height: number): Point[] {
  const mx = width * 0.08;
  const my = height * 0.08;
  return [
    { x: mx, y: my },
    { x: width - mx, y: my },
    { x: width - mx, y: height - my },
    { x: mx, y: height - my },
  ];
}
