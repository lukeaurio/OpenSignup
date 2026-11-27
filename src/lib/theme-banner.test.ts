import { describe, expect, it } from 'vitest';
import { stripThemeBannerMetadata, validThemeBanner } from './theme-banner';

// A 2 × 2 black Canvas JPEG, with its application headers removed.
const jpeg = atob(
  [
    '/9j/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcv',
    'Jik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIo',
    'Ozs7'.repeat(15),
    'Ozs7Ozv/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAA',
    'AAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAA',
    'AP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIyAD//Z',
  ].join(''),
);
const url = (bytes: string) => `data:image/jpeg;base64,${btoa(bytes)}`;

describe('theme picture validation', () => {
  it('keeps the picture and strips Canvas or embedded application metadata', () => {
    expect(validThemeBanner(url(jpeg))).toBe(true);
    const withMetadata = url(jpeg.slice(0, 2) + '\xff\xe1\0\x06Exif' + jpeg.slice(2));
    expect(validThemeBanner(withMetadata)).toBe(false);
    expect(stripThemeBannerMetadata(withMetadata)).toBe(url(jpeg));
  });

  it('rejects other types, oversized frames, truncation and trailing data', () => {
    const frame = jpeg.indexOf('\xff\xc0');
    const tooWide = jpeg.slice(0, frame + 7) + '\x04\x01' + jpeg.slice(frame + 9);
    for (const invalid of [
      'data:image/svg+xml;base64,PHN2Zz4=',
      url(tooWide),
      url(jpeg.slice(0, -1)),
      url(jpeg + 'extra'),
      url(jpeg + ' '.repeat(65536)),
    ]) {
      expect(validThemeBanner(invalid)).toBe(false);
      expect(stripThemeBannerMetadata(invalid)).toBeNull();
    }
  });
});
