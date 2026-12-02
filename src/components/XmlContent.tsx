import { Fragment, type ReactNode } from 'react';
import { CHARS, childElements, isNumberedId, parseCombat, sectionTitle, type Enemy } from '../lib/gamebook';
import { imageUrl } from '../lib/aon';

export interface RenderContext {
  bookCode: string;
  /** The viewable section being rendered (nested sections are rendered inline). */
  sectionId: string;
  onNavigate: (idref: string) => void;
  onFight: (enemy: Enemy) => void;
  visited: Set<string>;
}

const INLINE: Record<string, string> = {
  em: 'em', strong: 'strong', cite: 'cite', 'book-title': 'cite', bookref: 'cite',
  thought: 'em', spell: 'em', onomatopoeia: 'em', foreign: 'em', typ: 'span',
  code: 'code', 'link-text': 'strong', quote: 'q', small: 'small',
};

const BLOCK: Record<string, string> = {
  p: 'p', ul: 'ul', ol: 'ol', li: 'li', dl: 'dl', dt: 'dt', dd: 'dd',
  blockquote: 'blockquote', table: 'table', tr: 'tr', th: 'th', td: 'td',
  caption: 'caption', tbody: 'tbody', thead: 'thead',
};

// Containers in which whitespace text is not valid HTML content.
const NO_TEXT = new Set(['table', 'tbody', 'thead', 'tr', 'ul', 'ol', 'dl']);

function renderChildren(el: Element, ctx: RenderContext): ReactNode[] {
  const strip = NO_TEXT.has(el.tagName);
  return Array.from(el.childNodes)
    .filter((n) => !(strip && n.nodeType === Node.TEXT_NODE && !n.nodeValue?.trim()))
    .map((n, i) => renderNode(n, ctx, i));
}

function Illustration({ el, ctx }: { el: Element; ctx: RenderContext }) {
  const instances = childElements(el, 'instance');
  const inst =
    instances.find((i) => i.getAttribute('class') === 'html') ??
    instances.find((i) => /\.(png|gif|jpe?g)$/i.test(i.getAttribute('src') ?? ''));
  const src = inst?.getAttribute('src');
  if (!src) return null;
  return (
    <figure className={`illustration ${el.getAttribute('class') ?? ''}`}>
      <img src={imageUrl(ctx.bookCode, src)} alt="" loading="lazy" />
    </figure>
  );
}

export function renderNode(node: Node, ctx: RenderContext, key: number | string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
    return node.nodeValue;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName;

  if (tag.startsWith('ch.')) return CHARS[tag.slice(3)] ?? '';

  switch (tag) {
    case 'meta':
      return null;
    case 'br':
    case 'line-break':
      return <br key={key} />;
    case 'data':
      return <Fragment key={key}>{renderChildren(el, ctx)}</Fragment>;
    case 'section': {
      const id = el.getAttribute('id') ?? undefined;
      // A numbered section nested in a page is linked rather than inlined.
      if (isNumberedId(id) && id !== ctx.sectionId) return null;
      const data = childElements(el, 'data')[0];
      return (
        <section key={key} id={id} className="subsection">
          <h3>{sectionTitle(el)}</h3>
          {data && renderChildren(data, ctx)}
        </section>
      );
    }
    case 'choice': {
      const idref = el.getAttribute('idref');
      return (
        <p key={key} className="choice">
          <button
            type="button"
            className={idref && ctx.visited.has(idref) ? 'visited' : undefined}
            onClick={() => idref && ctx.onNavigate(idref)}
          >
            {renderChildren(el, ctx)}
          </button>
        </p>
      );
    }
    case 'a': {
      const idref = el.getAttribute('idref');
      const href = el.getAttribute('href');
      if (idref) {
        return (
          <a key={key} href={`#${idref}`} onClick={(e) => { e.preventDefault(); ctx.onNavigate(idref); }}>
            {renderChildren(el, ctx)}
          </a>
        );
      }
      if (href) {
        return <a key={key} href={href} target="_blank" rel="noreferrer">{renderChildren(el, ctx)}</a>;
      }
      return <span key={key} id={el.getAttribute('id') ?? undefined}>{renderChildren(el, ctx)}</span>;
    }
    case 'combat': {
      const enemy = parseCombat(el);
      return (
        <div key={key} className="combat-box">
          <span className="enemy-name">{enemy.name}</span>
          <span>COMBAT SKILL <b>{enemy.combatSkill}</b></span>
          <span>ENDURANCE <b>{enemy.endurance}</b></span>
          <button type="button" onClick={() => ctx.onFight(enemy)}>Fight</button>
        </div>
      );
    }
    case 'illustration':
      return <Illustration key={key} el={el} ctx={ctx} />;
    case 'instance':
      return null;
    case 'deadend':
      return <p key={key} className="deadend">{renderChildren(el, ctx)}</p>;
    case 'signpost':
      return <div key={key} className="signpost">{renderChildren(el, ctx)}</div>;
    case 'poetry':
      return <div key={key} className="poetry">{renderChildren(el, ctx)}</div>;
    case 'line':
      return <div key={key} className="line">{renderChildren(el, ctx)}</div>;
    case 'footref':
      return <sup key={key}><a href={`#${el.getAttribute('idref')}`}>{renderChildren(el, ctx)}</a></sup>;
    case 'footnotes':
      return <aside key={key} className="footnotes">{renderChildren(el, ctx)}</aside>;
    case 'footnote':
      return <div key={key} id={el.getAttribute('id') ?? undefined} className="footnote">{renderChildren(el, ctx)}</div>;
    case 'puzzle':
      return <div key={key} className="puzzle">{renderChildren(el, ctx)}</div>;
  }

  const id = el.getAttribute('id') ?? undefined;
  const block = BLOCK[tag];
  if (block) {
    const Tag = block as 'p';
    return <Tag key={key} id={id}>{renderChildren(el, ctx)}</Tag>;
  }
  const inline = INLINE[tag];
  const Tag = (inline ?? 'span') as 'span';
  return <Tag key={key} id={id} className={inline ? undefined : `x-${tag}`}>{renderChildren(el, ctx)}</Tag>;
}

export function XmlContent({ section, ctx }: { section: Element; ctx: RenderContext }) {
  const data = childElements(section, 'data')[0];
  if (!data) return null;
  return <>{renderChildren(data, ctx)}</>;
}
