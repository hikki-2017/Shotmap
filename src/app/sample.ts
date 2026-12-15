import type { Repo } from '../shared/db';
import { computeHomography, rectQuad, type Point, type Quad } from '../shared/geometry';
import { canvasToBlob, context2d, createCanvas, resizeToJpeg } from '../shared/image/canvas';
import { warpToRectangle } from '../shared/image/warp';
import type { Label } from '../shared/types';

/**
 * お試しモード用のサンプル（作り物の図面と写真）。
 * 実際の現場の写真や図面は使わない（AGENTS.md 9章）。
 */

const PAPER_W = 1600;
const PAPER_H = 1131; // A判・横（√2:1）
const S = 0.115; // 図面の縮尺：1mm = 0.115px
const OX = 170; // X1通り（X=0）の位置
const OY = 980; // Y1通り（Y=0）の位置

const toPaper = (xMm: number, yMm: number): Point => ({ x: OX + xMm * S, y: OY - yMm * S });

/** 作り物の配筋図（紙） */
function drawPaper(): HTMLCanvasElement {
  const c = createCanvas(PAPER_W, PAPER_H);
  const g = context2d(c);
  g.fillStyle = '#fbfaf6';
  g.fillRect(0, 0, PAPER_W, PAPER_H);
  g.strokeStyle = '#1f2328';
  g.lineWidth = 3;
  g.strokeRect(30, 30, PAPER_W - 60, PAPER_H - 60);

  // 通り芯
  g.setLineDash([18, 8, 4, 8]);
  g.lineWidth = 1.5;
  g.strokeStyle = '#6b7280';
  const xs = [0, 3640, 7280, 10920];
  const ys = [0, 3640, 7280];
  xs.forEach((x, i) => {
    const a = toPaper(x, -900);
    const b = toPaper(x, 8100);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(b.x, b.y - 22, 20, 0, Math.PI * 2);
    g.stroke();
    g.font = '600 20px sans-serif';
    g.fillStyle = '#1f2328';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`X${i + 1}`, b.x, b.y - 22);
    g.setLineDash([18, 8, 4, 8]);
  });
  ys.forEach((y, i) => {
    const a = toPaper(-900, y);
    const b = toPaper(11800, y);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(a.x - 22, a.y, 20, 0, Math.PI * 2);
    g.stroke();
    g.fillText(`Y${i + 1}`, a.x - 22, a.y);
    g.setLineDash([18, 8, 4, 8]);
  });
  g.setLineDash([]);

  // 基礎梁・壁
  g.strokeStyle = '#111827';
  g.lineWidth = 9;
  const outer = [toPaper(0, 0), toPaper(10920, 0), toPaper(10920, 7280), toPaper(0, 7280)];
  g.beginPath();
  outer.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
  g.closePath();
  g.stroke();
  g.lineWidth = 6;
  const walls: Array<[number, number, number, number]> = [
    [3640, 0, 3640, 7280],
    [7280, 3640, 7280, 7280],
    [0, 3640, 10920, 3640],
  ];
  for (const [x1, y1, x2, y2] of walls) {
    const a = toPaper(x1, y1);
    const b = toPaper(x2, y2);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  }

  // 部屋名
  g.fillStyle = '#374151';
  g.font = '600 26px sans-serif';
  g.textAlign = 'center';
  const rooms: Array<[string, number, number]> = [
    ['和室', 1820, 2500],
    ['LDK', 7280, 2500],
    ['洋室1', 1820, 6100],
    ['洋室2', 5460, 6100],
    ['洗面・浴室', 9100, 6100],
  ];
  for (const [name, x, y] of rooms) {
    const p = toPaper(x, y);
    g.fillText(name, p.x, p.y);
  }

  // 寸法
  g.font = '18px sans-serif';
  g.fillStyle = '#1f2328';
  for (let i = 0; i < 3; i++) {
    const a = toPaper(xs[i], -600);
    const b = toPaper(xs[i + 1], -600);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    g.fillText('3,640', (a.x + b.x) / 2, a.y - 14);
  }

  // 表題と方位記号
  g.textAlign = 'left';
  g.font = '700 28px sans-serif';
  g.fillText('サンプル邸 新築工事　基礎配筋図　1F', 900, 1060);
  g.font = '18px sans-serif';
  g.fillText('S = 1/100（作り物の図面）', 900, 1092);
  g.beginPath();
  g.moveTo(1480, 90);
  g.lineTo(1462, 150);
  g.lineTo(1498, 150);
  g.closePath();
  g.fill();
  g.font = '700 24px sans-serif';
  g.textAlign = 'center';
  g.fillText('N', 1480, 175);
  return c;
}

/** 紙を机の上で斜めから撮ったような写真にする */
function photographPaper(paper: HTMLCanvasElement, quad: Quad, w: number, h: number): HTMLCanvasElement {
  const paperData = context2d(paper).getImageData(0, 0, PAPER_W, PAPER_H).data;
  const m = computeHomography(quad, rectQuad(PAPER_W, PAPER_H)); // 写真のpx → 紙のpx
  const out = createCanvas(w, h);
  const og = context2d(out);
  const img = og.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ww = m[6] * x + m[7] * y + m[8];
      const px = Math.round((m[0] * x + m[1] * y + m[2]) / ww);
      const py = Math.round((m[3] * x + m[4] * y + m[5]) / ww);
      const o = (y * w + x) * 4;
      if (px >= 0 && py >= 0 && px < PAPER_W && py < PAPER_H) {
        const s = (py * PAPER_W + px) * 4;
        const shade = 0.9 + 0.1 * (1 - y / h);
        d[o] = paperData[s] * shade;
        d[o + 1] = paperData[s + 1] * shade;
        d[o + 2] = paperData[s + 2] * shade;
      } else {
        const n = ((x * 7 + y * 13) % 17) - 8;
        d[o] = 112 + n;
        d[o + 1] = 92 + n;
        d[o + 2] = 74 + n;
      }
      d[o + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

/** 作り物の現場写真（鉄筋と黒板） */
function drawSitePhoto(place: string, label: string, i: number): HTMLCanvasElement {
  const c = createCanvas(1200, 900);
  const g = context2d(c);
  const tints = ['#8a8172', '#7c8590', '#8f846c', '#7d756f', '#858a78', '#76767a', '#8b7f74'];
  g.fillStyle = tints[i % tints.length];
  g.fillRect(0, 0, 1200, 900);
  g.strokeStyle = '#2f2e2b';
  g.lineWidth = 14;
  for (let x = -200; x < 1400; x += 92) {
    g.beginPath();
    g.moveTo(x + i * 11, 0);
    g.lineTo(x - 160 + i * 11, 900);
    g.stroke();
  }
  for (let y = 40; y < 900; y += 86) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(1200, y + 50 - i * 6);
    g.stroke();
  }
  g.fillStyle = '#1f3d2b';
  g.fillRect(70, 540, 560, 290);
  g.strokeStyle = '#e5e7eb';
  g.lineWidth = 4;
  g.strokeRect(70, 540, 560, 290);
  g.fillStyle = '#f9fafb';
  g.font = '700 40px sans-serif';
  g.fillText('サンプル邸 新築工事', 100, 600);
  g.font = '34px sans-serif';
  g.fillText(`工種：${label}`, 100, 660);
  g.fillText(`箇所：${place}`, 100, 715);
  g.fillText(`No.${i + 1}`, 100, 770);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '700 28px sans-serif';
  g.fillText('デモ写真', 1040, 870);
  return c;
}

/** サンプルの現場・図面・地点・写真・報告書を作る */
export async function createSampleSite(repo: Repo): Promise<string> {
  const site = await repo.createSite('サンプル邸 新築工事（お試し）');

  const paper = drawPaper();
  const quad: Quad = [
    { x: 170, y: 140 },
    { x: 1460, y: 95 },
    { x: 1530, y: 1080 },
    { x: 110, y: 1120 },
  ];
  const photo = photographPaper(paper, quad, 1600, 1200);
  const original = await canvasToBlob(photo, 'image/jpeg', 0.9);
  const cw = 2400;
  const ch = Math.round(2400 / Math.SQRT2);
  const corrected = await canvasToBlob(warpToRectangle(photo, quad, cw, ch), 'image/jpeg', 0.9);
  const plan = await repo.createPlan({
    site_id: site.id,
    name: '基礎配筋図',
    floor: '1F',
    original,
    corrected,
    width: cw,
    height: ch,
    corners: [...quad],
  });

  // 紙のpx → 補正後の画像のpx
  const k = cw / PAPER_W;
  const toImage = (xMm: number, yMm: number) => {
    const p = toPaper(xMm, yMm);
    return { x: Math.round(p.x * k), y: Math.round(p.y * (ch / PAPER_H)) };
  };
  const a = toImage(0, 0);
  const b = toImage(10920, 7280);
  await repo.updatePlan(plan.id, {
    cal_a_x: a.x, cal_a_y: a.y, cal_a_x_mm: 0, cal_a_y_mm: 0,
    cal_b_x: b.x, cal_b_y: b.y, cal_b_x_mm: 10920, cal_b_y_mm: 7280,
  });

  const planned: Array<[string, number, number]> = [
    ['和室 中央', 1820, 1820],
    ['LDK 西側', 5460, 1820],
    ['LDK 東側', 9100, 1820],
    ['洋室1', 1820, 5460],
    ['洋室2', 5460, 5460],
    ['洗面・浴室', 9100, 5460],
  ];
  const points = [];
  for (const [name, x, y] of planned) {
    const p = toImage(x, y);
    points.push(await repo.createShotPoint(plan, { name, x: p.x, y: p.y, planned: true }));
  }

  const shots: Array<{ point: number | null; dir: number | null; label: Label; memo: string }> = [
    { point: 0, dir: 90, label: '配筋検査', memo: '和室の基礎配筋。図面通りの鉄筋径・本数・間隔で施工されていることを確認しました。' },
    { point: 1, dir: 0, label: '配筋検査', memo: 'LDK西側。スラブ筋のピッチ200mmを確認。' },
    { point: 2, dir: 270, label: '配筋検査', memo: 'LDK東側。定着長さを計測し、所定の長さがあることを確認しました。' },
    { point: 3, dir: 180, label: '型枠検査', memo: '洋室1の型枠。かぶり厚さのスペーサー設置を確認。' },
    { point: 5, dir: 45, label: '是正', memo: '洗面・浴室の補強筋が不足していたため追加を指示。是正後に再確認する。' },
    { point: 2, dir: 225, label: '配筋検査', memo: '' },
    { point: null, dir: null, label: 'その他', memo: '' },
  ];
  const base = new Date();
  base.setHours(9, 0, 0, 0);
  const created = [];
  for (const [i, s] of shots.entries()) {
    const pt = s.point === null ? null : points[s.point];
    const canvas = drawSitePhoto(pt ? pt.name : '（場所はあとで）', s.label, i);
    const image = await resizeToJpeg(canvas, 2000, 0.85);
    const thumb = await resizeToJpeg(canvas, 400, 0.8);
    created.push(
      await repo.createPhoto({
        site_id: site.id,
        shot_point_id: pt ? pt.id : null,
        image: image.blob,
        thumb: thumb.blob,
        direction_deg: s.dir,
        direction_source: s.dir === null ? null : 'manual',
        taken_at: new Date(base.getTime() + i * 12 * 60_000).toISOString(),
        label: s.label,
        memo: s.memo,
      }),
    );
  }

  const report = await repo.createReport({
    site_id: site.id,
    title: '基礎配筋検査 写真報告書',
    author: '',
    report_date: new Date().toISOString().slice(0, 10),
  });
  await repo.saveReportPhotos(report, created.slice(0, 3));
  return site.id;
}
