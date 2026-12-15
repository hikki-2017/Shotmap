import { arrowVector, calibrationFromColumns, formatDirection, mmToMeterText } from '../../shared/geometry';
import { context2d, createCanvas, loadImageElement } from '../../shared/image/canvas';
import type { Photo, Plan, ShotPoint } from '../../shared/types';
import { formatDateKey, formatDateTime } from '../../shared/ui/format';

/** 報告書の1行分（写真1枚） */
export type ReportRow = { photo: Photo; point: ShotPoint; plan: Plan; photoUrl: string; planUrl: string; memo: string };

export type ReportInput = {
  title: string;
  author: string;
  reportDate: string; // 'YYYY-MM-DD'
  siteName: string;
  rows: ReportRow[];
};

/** A4縦。1mm = 6px（約150dpi） */
const MM = 6;
const PAGE_W = 210;
const PAGE_H = 297;
const ROWS_PER_PAGE = 3;
const FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", "Meiryo", sans-serif';

const px = (mm: number) => mm * MM;

function font(g: CanvasRenderingContext2D, sizeMm: number, bold = false) {
  g.font = `${bold ? '700 ' : ''}${px(sizeMm)}px ${FONT}`;
}

/** 日本語の文を、幅に合わせて1文字ずつ折り返す。入りきらなければ最後に「…」を付ける */
function wrapText(g: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const ch of para) {
      if (g.measureText(line + ch).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    lines.push(line);
  }
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (last && g.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    cut[maxLines - 1] = `${last}…`;
    return cut;
  }
  return lines;
}

/** 画像を枠の中に、縦横比を保って収める */
function drawContain(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return { x: x + (w - dw) / 2, y: y + (h - dh) / 2, w: dw, h: dh, s };
}

function drawMiniPlan(g: CanvasRenderingContext2D, img: HTMLImageElement, row: ReportRow, x: number, y: number, w: number, h: number) {
  g.fillStyle = '#ffffff';
  g.fillRect(x, y, w, h);
  const box = drawContain(g, img, x, y, w, h);
  g.strokeStyle = '#9ca3af';
  g.lineWidth = 1;
  g.strokeRect(box.x, box.y, box.w, box.h);
  const k = box.w / row.plan.width;
  const cx = box.x + row.point.x * k;
  const cy = box.y + row.point.y * k;
  if (row.photo.direction_deg !== null) {
    const v = arrowVector(row.photo.direction_deg, row.plan.north_deg);
    const len = px(7);
    const ex = cx + v.x * len;
    const ey = cy + v.y * len;
    const head = px(2.2);
    const bx = ex - v.x * head;
    const by = ey - v.y * head;
    g.strokeStyle = '#c2410c';
    g.lineWidth = px(0.8);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(bx, by);
    g.stroke();
    g.fillStyle = '#c2410c';
    g.beginPath();
    g.moveTo(ex, ey);
    g.lineTo(bx - v.y * head * 0.7, by + v.x * head * 0.7);
    g.lineTo(bx + v.y * head * 0.7, by - v.x * head * 0.7);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#c2410c';
  g.strokeStyle = '#ffffff';
  g.lineWidth = px(0.4);
  g.beginPath();
  g.arc(cx, cy, px(1.4), 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

/** 実寸の目安（例：「X 5.46 m・Y 1.82 m」）。基準点が未設定なら null */
function approx(plan: Plan, point: ShotPoint): string | null {
  try {
    const cal = calibrationFromColumns(plan);
    if (!cal) return null;
    const m = cal.toMm(point);
    return `X ${mmToMeterText(m.xMm)} m・Y ${mmToMeterText(m.yMm)} m`;
  } catch {
    return null;
  }
}

/**
 * 報告書のページを描く。画面のプレビューとPDFで同じ絵を使う。
 * 形：左に「検査箇所と状況説明」（説明と撮影位置の小さな図）、右に「該当箇所の写真」。1ページに写真3枚。
 */
export async function renderReportPages(input: ReportInput): Promise<HTMLCanvasElement[]> {
  const urls = [...new Set(input.rows.flatMap((r) => [r.photoUrl, r.planUrl]))];
  const images = new Map<string, HTMLImageElement>();
  await Promise.all(urls.map(async (u) => images.set(u, await loadImageElement(u))));

  const pageCount = Math.max(1, Math.ceil(input.rows.length / ROWS_PER_PAGE));
  const pages: HTMLCanvasElement[] = [];

  for (let pi = 0; pi < pageCount; pi++) {
    const c = createCanvas(px(PAGE_W), px(PAGE_H));
    const g = context2d(c);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.textBaseline = 'top';

    // 見出し
    const left = 12;
    const right = PAGE_W - 12;
    g.fillStyle = '#000000';
    font(g, 5.2, true);
    g.fillText(wrapText(g, input.title, px(110), 1)[0] ?? '', px(left), px(12));
    font(g, 2.8);
    g.textAlign = 'right';
    g.fillText(input.siteName, px(right), px(11.5));
    g.fillText(`${formatDateKey(input.reportDate)}${input.author ? `  作成：${input.author}` : ''}`, px(right), px(15.5));
    g.textAlign = 'left';
    g.fillRect(px(left), px(20), px(right - left), px(0.6));

    // 表
    const top = 24;
    const tableW = right - left;
    const leftW = tableW * 0.42;
    const headH = 7;
    const rowH = 82;
    const rows = input.rows.slice(pi * ROWS_PER_PAGE, (pi + 1) * ROWS_PER_PAGE);
    const tableH = headH + Math.max(1, rows.length) * rowH;

    g.fillStyle = '#f3f4f6';
    g.fillRect(px(left), px(top), px(tableW), px(headH));
    g.fillStyle = '#000000';
    font(g, 3, true);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillText('検査箇所と状況説明', px(left + leftW / 2), px(top + headH / 2));
    g.fillText('該当箇所の写真', px(left + leftW + (tableW - leftW) / 2), px(top + headH / 2));
    g.textAlign = 'left';
    g.textBaseline = 'top';

    g.strokeStyle = '#000000';
    g.lineWidth = px(0.3);
    g.strokeRect(px(left), px(top), px(tableW), px(tableH));
    g.beginPath();
    g.moveTo(px(left + leftW), px(top));
    g.lineTo(px(left + leftW), px(top + tableH));
    g.stroke();

    if (rows.length === 0) {
      font(g, 3.5);
      g.fillStyle = '#4b5563';
      g.fillText('報告書に入れる写真を選んでください', px(left + 4), px(top + headH + 6));
    }

    rows.forEach((row, ri) => {
      const no = pi * ROWS_PER_PAGE + ri + 1;
      const y = top + headH + ri * rowH;
      g.strokeStyle = '#000000';
      g.lineWidth = px(0.3);
      g.beginPath();
      g.moveTo(px(left), px(y));
      g.lineTo(px(right), px(y));
      g.stroke();

      // 左：説明と撮影位置
      const lx = left + 3;
      const lw = leftW - 6;
      g.fillStyle = '#000000';
      font(g, 3.4, true);
      g.fillText(wrapText(g, `No.${no}  ${row.point.name}`, px(lw), 1)[0] ?? '', px(lx), px(y + 3));
      if (row.photo.label) {
        font(g, 2.6);
        g.fillStyle = '#374151';
        g.fillText(`［${row.photo.label}］`, px(lx), px(y + 8.5));
      }
      g.fillStyle = '#000000';
      font(g, 3);
      const memo = row.memo.trim() || '（メモなし）';
      wrapText(g, memo, px(lw), 8).forEach((line, li) => g.fillText(line, px(lx), px(y + 13 + li * 4.6)));

      const mapW = 38;
      const mapH = 30;
      const mapY = y + rowH - mapH - 4;
      const planImg = images.get(row.planUrl);
      if (planImg) drawMiniPlan(g, planImg, row, px(lx), px(mapY), px(mapW), px(mapH));
      g.fillStyle = '#374151';
      font(g, 2.4);
      const pos = approx(row.plan, row.point);
      const capLines = ['撮影位置', `${row.plan.floor} ${row.plan.name}`, ...(pos ? [pos, '（座標は目安）'] : [])];
      capLines.forEach((t, i) =>
        g.fillText(wrapText(g, t, px(lw - mapW - 3), 1)[0] ?? '', px(lx + mapW + 3), px(mapY + mapH - capLines.length * 4 + i * 4)),
      );

      // 右：写真
      const rx = left + leftW + 3;
      const rw = tableW - leftW - 6;
      g.fillStyle = '#000000';
      font(g, 2.8, true);
      g.fillText(wrapText(g, `●写真撮影箇所：${row.point.name}`, px(rw - 14), 1)[0] ?? '', px(rx), px(y + 3));
      g.textAlign = 'right';
      g.fillText(`No.${no}`, px(rx + rw), px(y + 3));
      g.textAlign = 'left';
      const photoImg = images.get(row.photoUrl);
      const ph = rowH - 17;
      g.fillStyle = '#f3f4f6';
      g.fillRect(px(rx), px(y + 8), px(rw), px(ph));
      if (photoImg) drawContain(g, photoImg, px(rx), px(y + 8), px(rw), px(ph));
      g.fillStyle = '#374151';
      font(g, 2.4);
      const cap = `${formatDateTime(row.photo.taken_at)} ・ ${formatDirection(row.photo.direction_deg)}`;
      g.fillText(wrapText(g, cap, px(rw), 1)[0] ?? '', px(rx), px(y + 8 + ph + 1.5));
    });

    // ページ番号
    g.fillStyle = '#4b5563';
    font(g, 2.6);
    g.textAlign = 'center';
    g.fillText(`- ${pi + 1} / ${pageCount} -`, px(PAGE_W / 2), px(PAGE_H - 10));
    g.textAlign = 'left';
    pages.push(c);
  }
  return pages;
}

/** ファイル名に使えない文字を除く */
export function pdfFileName(title: string, date: string): string {
  const safe = `${title}_${date}`.replace(/[\\/:*?"<>|\s]+/g, '_');
  return `${safe}.pdf`;
}
