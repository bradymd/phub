import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPdfThumbnail } from './pdf-thumbnail';

const pdfMocks = vi.hoisted(() => ({
  getDocument: vi.fn(),
  destroy: vi.fn(),
  render: vi.fn(),
  getPage: vi.fn(),
  getViewport: vi.fn(),
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: pdfMocks.getDocument,
}));

describe('createPdfThumbnail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pdfMocks.getDocument.mockReturnValue({
      promise: Promise.resolve({ getPage: pdfMocks.getPage, destroy: pdfMocks.destroy }),
    });
    pdfMocks.destroy.mockResolvedValue(undefined);
    pdfMocks.getPage.mockResolvedValue({
      getViewport: pdfMocks.getViewport.mockImplementation(({ scale }: { scale: number }) => ({
        width: 600 * scale,
        height: 800 * scale,
      })),
      render: pdfMocks.render.mockReturnValue({ promise: Promise.resolve() }),
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        createElement: () => ({
          getContext: () => ({}),
          toDataURL: () => 'data:image/jpeg;base64,dGh1bWI=',
        }),
      },
    });
  });

  it('renders only page one within the requested maximum size', async () => {
    const thumbnail = await createPdfThumbnail('data:application/pdf;base64,JVBERi0=', 160);

    expect(thumbnail).toBe('data:image/jpeg;base64,dGh1bWI=');
    expect(pdfMocks.getPage).toHaveBeenCalledWith(1);
    expect(pdfMocks.getViewport.mock.calls.map(([arg]) => arg.scale)).toEqual([1, 0.2]);
    expect(pdfMocks.render).toHaveBeenCalledOnce();
    expect(pdfMocks.destroy).toHaveBeenCalledOnce();
  });

  it('ignores non-PDF data URLs', async () => {
    await expect(createPdfThumbnail('data:image/png;base64,AAAA')).resolves.toBeUndefined();
    expect(pdfMocks.getDocument).not.toHaveBeenCalled();
  });
});
