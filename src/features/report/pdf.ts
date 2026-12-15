/**
 * 描いたページをA4のPDFにして、ふつうのダウンロードで保存する。
 * jsPDFは大きいので、PDFを作るときにだけ読み込む。
 * 日本語の文字はページの絵として入れる（PDFに日本語のフォントを埋め込まない）ので、PDFの中の文字は選べない。
 */
export async function savePdf(pages: HTMLCanvasElement[], fileName: string): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pages.forEach((c, i) => {
    if (i > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297);
  });
  pdf.save(fileName);
}
