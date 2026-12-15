/** 画面の下に短いお知らせを出す。<ToastHost /> が受け取って表示する */
export function showToast(message: string): void {
  window.dispatchEvent(new CustomEvent<string>('shotmap:toast', { detail: message }));
}
