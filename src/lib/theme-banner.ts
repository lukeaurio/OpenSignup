export const MAX_THEME_BANNER_BYTES = 64 * 1024;
const JPEG_PREFIX = 'data:image/jpeg;base64,';

// Accept one small baseline JPEG like the browser's Canvas output. Reject
// metadata (except the fixed JFIF header), extra frames and trailing payloads.
// The server never runs an image decoder or contacts a picture host.
export function validThemeBanner(value: string): boolean {
  return readBanner(value, false) !== null;
}

export function stripThemeBannerMetadata(value: string): string | null {
  const bytes = readBanner(value, true);
  return bytes === null ? null : `${JPEG_PREFIX}${btoa(bytes)}`;
}

function readBanner(value: string, stripMetadata: boolean): string | null {
  if (!value.startsWith(JPEG_PREFIX)) return null;
  const encoded = value.slice(JPEG_PREFIX.length);
  if (
    encoded.length > Math.ceil(MAX_THEME_BANNER_BYTES / 3) * 4 ||
    encoded.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  )
    return null;
  let bytes: string;
  try {
    bytes = atob(encoded);
  } catch {
    return null;
  }
  const at = (i: number) => bytes.charCodeAt(i);
  const word = (i: number) => at(i) * 256 + at(i + 1);
  if (bytes.length > MAX_THEME_BANNER_BYTES || word(0) !== 0xffd8) return null;
  let frame = false;
  let clean = bytes.slice(0, 2);
  for (let i = 2; i + 4 <= bytes.length; ) {
    if (at(i) !== 0xff) return null;
    const marker = at(i + 1);
    const len = word(i + 2);
    const end = i + 2 + len;
    if (len < 2 || end > bytes.length) return null;
    if (stripMetadata && ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)) {
      i = end;
      continue;
    }
    if (marker === 0xe0) {
      if (i !== 2 || len !== 16 || bytes.slice(i + 4, i + 9) !== 'JFIF\0' || word(i + 16) !== 0)
        return null;
    } else if (marker === 0xc0) {
      if (frame || (len !== 11 && len !== 17) || at(i + 4) !== 8) return null;
      const height = word(i + 5);
      const width = word(i + 7);
      if (height < 1 || height > 512 || width < 1 || width > 1024) return null;
      frame = true;
    } else if (marker === 0xda) {
      if (!frame || (len !== 8 && len !== 12) || end >= bytes.length - 2) return null;
      for (let j = end; j < bytes.length; j++) {
        if (at(j) !== 0xff) continue;
        const next = at(++j);
        if (next === 0xd9) return j === bytes.length - 1 ? clean + bytes.slice(i) : null;
        if (next !== 0 && !(next >= 0xd0 && next <= 0xd7)) return null;
      }
      return null;
    } else if (marker !== 0xdb && marker !== 0xc4 && marker !== 0xdd) {
      return null;
    }
    clean += bytes.slice(i, end);
    i = end;
  }
  return null;
}
