import type { PDFDocumentProxy } from 'pdfjs-dist';

export async function createPdfThumbnail(dataUrl: string, maxSize = 200): Promise<string | undefined> {
  let pdf: PDFDocumentProxy | undefined;
  try {
    const base64 = dataUrl.split(',')[1];
    if (!dataUrl.startsWith('data:application/pdf;base64,') || !base64) return undefined;

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
    pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const page = await pdf.getPage(1);
    const initialViewport = page.getViewport({ scale: 1 });
    const scale = maxSize / Math.max(initialViewport.width, initialViewport.height);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext('2d');
    if (!context) return undefined;

    await page.render({ canvasContext: context, viewport, canvas }).promise;
    return canvas.toDataURL('image/jpeg', 0.75);
  } catch (error) {
    console.warn('Could not generate PDF thumbnail:', error);
    return undefined;
  } finally {
    await pdf?.destroy();
  }
}
