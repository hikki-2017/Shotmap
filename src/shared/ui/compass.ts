import { normalizeDeg } from '../geometry';

/**
 * 端末のコンパスで、いまの向き（北=0、東=90）を読む。
 * - HTTPSのページでしか使えない
 * - iPhoneでは利用者の操作（ボタンを押す）をきっかけに許可を求める必要がある
 * - 鉄筋や鉄骨の近くではずれるので、読んだ値は必ず手で直せるようにして使う
 * 使えないときは、理由を書いたエラーを投げる（画面では手入力に切り替える）
 */
export async function readCompassHeading(timeoutMs = 4000): Promise<number> {
  if (!window.isSecureContext) throw new Error('コンパスはHTTPSのページでだけ使えます。手で向きを選んでください');
  if (typeof DeviceOrientationEvent === 'undefined') throw new Error('この端末ではコンパスを使えません。手で向きを選んでください');

  // iPhone（Safari）だけにある許可の関数。TypeScriptの型にはないため、あるかどうかを確かめてから呼ぶ
  const ctor: unknown = DeviceOrientationEvent;
  if (typeof ctor === 'function' && 'requestPermission' in ctor && typeof ctor.requestPermission === 'function') {
    const result: unknown = await ctor.requestPermission();
    if (result !== 'granted') throw new Error('コンパスの利用が許可されませんでした。手で向きを選んでください');
  }

  return new Promise<number>((resolve, reject) => {
    const samples: number[] = [];
    const eventName = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';

    const finish = () => {
      window.removeEventListener(eventName, onEvent);
      window.clearTimeout(timer);
      if (samples.length === 0) {
        reject(new Error('コンパスの値を読めませんでした。手で向きを選んでください'));
        return;
      }
      // 角度の平均（359°と1°の平均が0°になるように、ベクトルで平均する）
      const s = samples.reduce((a, d) => a + Math.sin((d * Math.PI) / 180), 0);
      const c = samples.reduce((a, d) => a + Math.cos((d * Math.PI) / 180), 0);
      resolve(normalizeDeg(Math.round((Math.atan2(s, c) * 180) / Math.PI)));
    };

    const onEvent = (e: Event) => {
      if (!(e instanceof DeviceOrientationEvent)) return;
      const h = headingOf(e);
      if (h === null) return;
      samples.push(h);
      if (samples.length >= 8) finish();
    };

    const timer = window.setTimeout(finish, timeoutMs);
    window.addEventListener(eventName, onEvent);
  });
}

function headingOf(e: DeviceOrientationEvent): number | null {
  // iPhone：webkitCompassHeading（北=0の時計回り）
  if ('webkitCompassHeading' in e && typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
    return normalizeDeg(e.webkitCompassHeading);
  }
  // Android：絶対方位の alpha は反時計回りなので 360 - alpha
  if (e.absolute && e.alpha !== null) return normalizeDeg(360 - e.alpha);
  return null;
}

/**
 * 許可の確認なしでコンパスを読めるか（Androidなど）。
 * iPhoneでは、ボタンを押したときにしか許可を求められないため false を返す。
 */
export function canReadCompassWithoutPrompt(): boolean {
  if (!window.isSecureContext || typeof DeviceOrientationEvent === 'undefined') return false;
  const ctor: unknown = DeviceOrientationEvent;
  return !(typeof ctor === 'function' && 'requestPermission' in ctor);
}
