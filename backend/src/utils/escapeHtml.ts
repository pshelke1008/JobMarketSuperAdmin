/** Makes a value safe to place inside HTML text or a quoted attribute. */
export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** A link that is safe inside href or src. Anything other than a web address becomes an empty string. */
export const safeUrlAttribute = (value: unknown): string => {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' || url.protocol === 'http:' ? escapeHtml(url.toString()) : '';
  } catch {
    return '';
  }
};

/** A value written inside a <script> block. Plain JSON could contain "</script>". */
export const scriptJson = (value: unknown): string =>
  JSON.stringify(value ?? null)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
