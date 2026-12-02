// Some phone browsers save a downloaded web page as an "offline page" (MHTML): the book's
// HTML wrapped in MIME parts, often quoted-printable encoded. Unwrap it to the plain HTML.

const isMhtml = (text: string) =>
  /^[\s\S]{0,2000}?Content-Type:\s*multipart\/related/i.test(text.slice(0, 4000)) && !/^\s*<(!doctype|html)/i.test(text);

/** The book's HTML, unwrapped from a saved MHTML page if needed. Plain HTML is returned unchanged. */
export function unwrapSavedPage(text: string): string {
  if (!isMhtml(text)) return text;
  const boundary = /boundary="?([^";\r\n]+)"?/i.exec(text)?.[1];
  if (!boundary) return text;
  for (const part of text.split(`--${boundary}`)) {
    const split = /\r?\n\r?\n/.exec(part);
    if (!split) continue;
    const headers = part.slice(0, split.index);
    if (!/Content-Type:\s*text\/html/i.test(headers)) continue;
    const body = part.slice(split.index + split[0].length);
    const encoding = /Content-Transfer-Encoding:\s*([\w-]+)/i.exec(headers)?.[1].toLowerCase();
    if (encoding === 'quoted-printable') return decodeQuotedPrintable(body);
    if (encoding === 'base64') return utf8(Uint8Array.from(atob(body.replace(/\s+/g, '')), (c) => c.charCodeAt(0)));
    return body;
  }
  return text;
}

function decodeQuotedPrintable(body: string): string {
  const s = body.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const hex = s[i] === '=' ? s.slice(i + 1, i + 3) : '';
    if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      // Anything else is plain ASCII; keep non-ASCII as UTF-8 in case the file was re-encoded.
      bytes.push(...new TextEncoder().encode(s[i]));
    }
  }
  return utf8(new Uint8Array(bytes));
}

const utf8 = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes);
