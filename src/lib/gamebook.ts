// Parsing of Project Aon gamebook XML (the "gamebook" DTD).

/** Replacement text for Project Aon's <ch.*> (self-closing) character elements and the matching entities. */
export const CHARS: Record<string, string> = {
  apos: '’', nbsp: ' ', ellips: '…', endash: '–', emdash: '—',
  lsquot: '‘', rsquot: '’', ldquot: '“', rdquot: '”', minus: '−',
  ampersand: '&', thinspace: ' ', frac12: '½', frac14: '¼', frac34: '¾',
  plusmn: '±', times: '×', copy: '©', eacute: 'é', egrave: 'è', ecirc: 'ê',
  aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', ouml: 'ö', uuml: 'ü',
  oacute: 'ó', ograve: 'ò', iacute: 'í', uacute: 'ú', ccedil: 'ç', ntilde: 'ñ',
  aelig: 'æ', deg: '°', frac116: '1⁄16', lellips: '…', blankline: '_______',
  emdash2: '——', lsaquo: '‹', rsaquo: '›', laquo: '«', raquo: '»',
  half: '½', quot: '"', mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
};

const XML_BUILTIN = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

/**
 * Make Project Aon XML parseable by DOMParser: the files reference an external
 * DTD and use entities declared there, which a browser will not load.
 */
export function preprocessXml(text: string): string {
  return text
    .replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\]\s*)?>/, '')
    .replace(/&([A-Za-z][\w.-]*);/g, (whole, name: string) => {
      if (XML_BUILTIN.has(name)) return whole;
      const ch = CHARS[name.replace(/^ch\./, '')];
      if (ch === undefined) return '';
      return ch === '&' ? '&amp;' : ch;
    });
}

/** Text content with <ch.*> (self-closing) elements expanded. */
export function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
    return node.nodeValue ?? '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as Element;
  if (el.tagName.startsWith('ch.')) return CHARS[el.tagName.slice(3)] ?? '';
  let s = '';
  el.childNodes.forEach((c) => (s += textOf(c)));
  return s;
}

export function childElements(el: Element, tag?: string): Element[] {
  return Array.from(el.children).filter((c) => !tag || c.tagName === tag);
}

export function sectionTitle(section: Element): string {
  const meta = childElements(section, 'meta')[0];
  const title = meta && childElements(meta, 'title')[0];
  return title ? textOf(title).trim() : section.getAttribute('id') ?? '';
}

export function sectionData(section: Element): Element | undefined {
  return childElements(section, 'data')[0];
}

export interface Enemy {
  name: string;
  combatSkill: number;
  endurance: number;
}

export interface ContentsEntry {
  id: string;
  title: string;
  /** The container of all numbered sections; navigate to the first one instead. */
  numbered: boolean;
}

export interface Gamebook {
  title: string;
  /** Viewable sections: front/back matter pages and numbered sections. */
  sections: Map<string, Element>;
  contents: ContentsEntry[];
  /** Maps any element id (anchor, footnote, section) to the viewable section containing it. */
  anchors: Map<string, string>;
  numberedCount: number;
}

export const isNumberedId = (id: string | null | undefined): id is string =>
  !!id && /^sect\d+$/.test(id);

export function sectionNumber(id: string): number | undefined {
  return isNumberedId(id) ? Number(id.slice(4)) : undefined;
}

export function parseGamebook(xmlText: string): Gamebook {
  const doc = new DOMParser().parseFromString(preprocessXml(xmlText), 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new Error(`Could not parse book XML: ${err.textContent?.slice(0, 200)}`);
  const root = doc.documentElement;
  if (root.tagName !== 'gamebook') throw new Error(`Not a gamebook (root is <${root.tagName}>)`);

  const gbMeta = childElements(root, 'meta')[0];
  const gbTitle = gbMeta && childElements(gbMeta, 'title')[0];

  // Top-level pages are the children of the root wrapper section's <data>
  // (if there is a wrapper), otherwise the top-level sections themselves.
  const top = childElements(root, 'section');
  let pages: Element[] = top;
  if (top.length === 1) {
    const data = sectionData(top[0]);
    const inner = data ? childElements(data, 'section') : [];
    if (inner.length) pages = inner;
  }

  const sections = new Map<string, Element>();
  const contents: ContentsEntry[] = [];
  for (const p of pages) {
    const id = p.getAttribute('id');
    if (!id) continue;
    const numberedContainer = p.getAttribute('class') === 'numbered' && !isNumberedId(id);
    contents.push({ id, title: sectionTitle(p), numbered: numberedContainer });
    if (!numberedContainer) sections.set(id, p);
  }
  let numberedCount = 0;
  for (const s of Array.from(root.getElementsByTagName('section'))) {
    const id = s.getAttribute('id');
    if (isNumberedId(id)) {
      sections.set(id, s);
      numberedCount++;
    }
  }

  const anchors = new Map<string, string>();
  for (const el of Array.from(root.querySelectorAll('[id]'))) {
    let cur: Element | null = el;
    while (cur && !(cur.tagName === 'section' && sections.has(cur.getAttribute('id')!))) {
      cur = cur.parentElement;
    }
    if (cur) anchors.set(el.getAttribute('id')!, cur.getAttribute('id')!);
  }

  return {
    title: gbTitle ? textOf(gbTitle).trim() : contents[0]?.title ?? 'Untitled',
    sections,
    contents,
    anchors,
    numberedCount,
  };
}

/** Enemies from the <combat> elements directly in a section's data. */
export function combatsIn(section: Element): Enemy[] {
  const data = sectionData(section);
  if (!data) return [];
  return Array.from(data.getElementsByTagName('combat'))
    .filter((c) => c.closest('section') === section)
    .map(parseCombat);
}

export function parseCombat(combat: Element): Enemy {
  const attr = (cls: string) => {
    const a = childElements(combat, 'enemy-attribute').find((e) => e.getAttribute('class') === cls);
    return a ? parseInt(textOf(a), 10) || 0 : 0;
  };
  const enemy = childElements(combat, 'enemy')[0];
  return {
    name: enemy ? textOf(enemy).trim() : 'Enemy',
    combatSkill: attr('combatskill'),
    endurance: attr('endurance'),
  };
}

/** Section ids that a section's choices lead to. */
export function choicesIn(section: Element): string[] {
  const data = sectionData(section);
  if (!data) return [];
  return Array.from(data.getElementsByTagName('choice'))
    .map((c) => c.getAttribute('idref'))
    .filter((x): x is string => !!x);
}

export function isDeathSection(section: Element): boolean {
  const data = sectionData(section);
  return !!data && data.getElementsByTagName('deadend').length > 0 && choicesIn(section).length === 0;
}
