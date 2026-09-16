import { describe, expect, it } from 'vitest';
import { dataUrlToText } from './blob';

describe('dataUrlToText', () => {
  it('decodes UTF-8 text from a base64 data URL', () => {
    const encoded = btoa(String.fromCharCode(...new TextEncoder().encode('Heart notes: café')));
    expect(dataUrlToText(`data:text/plain;base64,${encoded}`)).toBe('Heart notes: café');
  });

  it('rejects malformed data URLs', () => {
    expect(() => dataUrlToText('not a data URL')).toThrow('Invalid text data URL');
  });
});
