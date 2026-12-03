import { describe, expect, it } from 'vitest';
import { unwrapSavedPage } from '../src/lib/savedpage';
import { looksLikeBook, parseGamebook } from '../src/lib/gamebook';

const html = '<!DOCTYPE html><html><head><title>Flight from the Dark</title></head><body>'
  + '<div class="frontmatter"><h2><a id="tssf">The Story So Far…</a></h2><p>Sommerlund – “Kai”</p></div>'
  + '<div class="numbered"><h2><a id="numbered">Numbered Sections</a></h2><h3><a id="sect1">1</a></h3><p>Start.</p></div>'
  + '</body></html>';

const qp = (s: string) => Array.from(new TextEncoder().encode(s))
  .map((b) => (b === 61 || b > 126 ? `=${b.toString(16).toUpperCase().padStart(2, '0')}` : String.fromCharCode(b)))
  .join('').replace(/(.{70})/g, '$1=\r\n');

const mhtml = (encoding: string, body: string) => [
  'From: <Saved by Blink>',
  'Subject: Flight from the Dark',
  'MIME-Version: 1.0',
  'Content-Type: multipart/related;',
  '\ttype="text/html";',
  '\tboundary="----MultipartBoundary--abc----"',
  '',
  '',
  '------MultipartBoundary--abc----',
  'Content-Type: text/html',
  `Content-Transfer-Encoding: ${encoding}`,
  'Content-Location: https://www.projectaon.org/en/xhtml-simple/lw/01fftd.htm',
  '',
  body,
  '------MultipartBoundary--abc----',
  'Content-Type: text/css',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  'h1 { color: red; }',
  '------MultipartBoundary--abc------',
  '',
].join('\r\n');

describe('unwrapSavedPage', () => {
  it('leaves plain HTML alone', () => {
    expect(unwrapSavedPage(html)).toBe(html);
  });

  for (const [name, file] of [
    ['quoted-printable', mhtml('quoted-printable', qp(html))],
    ['binary', mhtml('binary', html)],
    ['base64', mhtml('base64', btoa(String.fromCharCode(...new TextEncoder().encode(html))))],
  ] as const) {
    it(`unwraps a ${name} MHTML page`, () => {
      const out = unwrapSavedPage(file);
      expect(out.trim()).toBe(html);
      expect(looksLikeBook(out)).toBe(true);
      const gb = parseGamebook(out);
      expect(gb.sections.has('tssf')).toBe(true);
      expect(gb.sections.get('tssf')!.textContent).toContain('“Kai”');
    });
  }
});

describe('links in a saved page', () => {
  it('points the book’s own links back inside the book', () => {
    const own = 'https://www.projectaon.org/en/xhtml-simple/lw/01fftd.htm';
    const saved = '<html><body>'
      + '<div class="frontmatter"><h2><a id="tssf">Story</a></h2><p><a href="https://www.projectaon.org/en/xhtml-simple/lw/02fotw.htm#title">Book 2</a></p></div>'
      + '<div class="numbered"><h2><a id="numbered">Numbered Sections</a></h2>'
      + `<h3><a id="sect1">1</a></h3><p class="choice"><a href="${own}#sect2">Turn to 2</a> or see the <a href="${own}#random">Random Number Table</a>.</p>`
      + `<h3><a id="sect2">2</a></h3><p class="choice"><a href="${own}#sect1">Turn to 1</a></p></div>`
      + '</body></html>';
    const gb = parseGamebook(saved);
    const hrefs = (id: string) => Array.from(gb.sections.get(id)!.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs('sect1')).toEqual(['#sect2', '#random']);
    expect(hrefs('sect2')).toEqual(['#sect1']);
    expect(hrefs('tssf')).toEqual(['https://www.projectaon.org/en/xhtml-simple/lw/02fotw.htm#title']);
  });
});
