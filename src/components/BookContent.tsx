import { Fragment, useState, type ReactNode } from 'react';
import { choiceLink, parseCombatText, type Enemy } from '../lib/gamebook';
import { illustrationUrl, mapImageUrl, mapPageUrl } from '../lib/aon';
import type { ChoiceCheck } from '../lib/choices';
import type { ChartEffect } from '../lib/chartnotes';

/** What taking a choice costs; `instead`: a second way to take it ("or lose 3 ENDURANCE points"). */
export interface ChoiceCost { effects: ChartEffect[]; label: string; instead?: { effects: ChartEffect[]; label: string } }

export interface RenderContext {
  bookCode: string;
  onNavigate: (id: string, costs?: ChartEffect[]) => void;
  visited: Set<string>;
  /** Render links as plain text (for excerpts shown outside the reader, e.g. discipline info). */
  inertLinks?: boolean;
  /** Choices that depend on a discipline, and whether the character meets them. */
  choiceChecks?: Map<Element, ChoiceCheck>;
  /** What taking a choice costs or gives ("pay the innkeeper 2 Gold Crowns"), made when it's taken. */
  choiceCosts?: Map<Element, ChoiceCost>;
  /** Choices taken in earlier attempts: one that ended in death, or one explored before. */
  choiceMemory?: Map<Element, 'death' | 'explored'>;
  /** Opens the app's own Action Chart or Random Number Table instead of the book's printed ones. */
  onOpenTool?: (tool: 'chart' | 'random') => void;
  /** Extra content shown after a paragraph (Action Chart notes). */
  afterParagraph?: Map<Element, ReactNode>;
  /** Opens the fight with an enemy named in the text. */
  onFight?: (enemy: Enemy) => void;
  /** Enemies here already beaten, as "name|COMBAT SKILL". */
  wonFights?: Set<string>;
  /** The section's fight is over after its one round, or your first wound: what happened. */
  roundFought?: string;
}

// Book HTML is turned into React elements through this allow-list (never innerHTML),
// so nothing in a downloaded file can run script or load unexpected resources.
const TAGS = new Set([
  'p', 'div', 'span', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'h3', 'h4', 'h5',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'small', 'cite', 'i', 'em', 'b', 'strong', 'sup', 'sub', 'br', 'hr', 'q', 'code', 'pre',
]);
const NO_TEXT = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol', 'dl']);

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
export function romanToInt(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]] ?? 0;
    n += v < (ROMAN[s[i + 1]] ?? 0) ? -v : v;
  }
  return n;
}

function children(el: Element, ctx: RenderContext): ReactNode[] {
  const strip = NO_TEXT.has(el.tagName.toLowerCase());
  return Array.from(el.childNodes)
    .filter((n) => !(strip && n.nodeType === Node.TEXT_NODE && !n.nodeValue?.trim()))
    .map((n, i) => renderNode(n, ctx, i));
}

function Illustration({ text, code }: { text: string; code: string }) {
  const m = /Illustration\s+([IVXL]+)/i.exec(text);
  if (!m) return null;
  return (
    <figure className="illustration">
      <img
        src={illustrationUrl(code, romanToInt(m[1].toUpperCase()))}
        alt={text.replace(/[[\]]/g, '')}
        loading="lazy"
        onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = 'none'; }}
      />
    </figure>
  );
}

export function renderNode(node: Node, ctx: RenderContext, key: number | string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const cls = el.getAttribute('class') ?? '';
  const id = el.getAttribute('id') ?? undefined;

  if (tag === 'p' && /\bchoice\b/.test(cls)) {
    const link = choiceLink(el);
    const target = link?.getAttribute('href')?.slice(1);
    if (target) {
      const check = ctx.choiceChecks?.get(el);
      const locked = check && !check.met;
      const cost = ctx.choiceCosts?.get(el);
      const go = () => {
        if (locked && !confirm(`${check.label}. Go anyway?`)) return;
        ctx.onNavigate(target, cost?.effects);
      };
      const classes = [ctx.visited.has(target) && 'visited', locked && 'locked', check?.chosen && 'chosen', ctx.choiceMemory?.get(el) === 'death' && 'deadly'].filter(Boolean).join(' ') || undefined;
      return (
        <p key={key} className="choice">
          <button type="button" className={classes} onClick={go} aria-disabled={locked || undefined}>
            {Array.from(el.childNodes).map((n, i) =>
              n === link
                ? <strong key={i}>{n.textContent}</strong>
                // Any other link ("your Action Chart") is plain text: the whole button is the choice.
                : n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === 'A'
                  ? <span key={i}>{n.textContent}</span>
                  : renderNode(n, ctx, i))}
            {ctx.choiceMemory?.get(el) === 'death' && <span className="choice-memory death">☠ This path ended your adventure before</span>}
            {ctx.choiceMemory?.get(el) === 'explored' && <span className="choice-memory">Explored in an earlier attempt</span>}
            {cost && <span className="choice-cost" title="Made on your Action Chart when you take this choice">📜 {cost.label}</span>}
            {check && (
              <span className={`choice-req ${check.met ? 'met' : 'unmet'}`}>
                {check.icon ? `${check.icon} ` : check.chosen ? '🎲 ' : check.met ? '✓ ' : '🔒 '}{check.label}
              </span>
            )}
          </button>
          {cost?.instead && (
            <button type="button" className={`choice-instead${locked ? ' locked' : ''}`} onClick={() => {
              if (locked && !confirm(`${check.label}. Go anyway?`)) return;
              ctx.onNavigate(target, cost.instead!.effects);
            }}>
              Or instead: <b>{cost.instead.label}</b>, and turn to {target.replace(/^sect/, '')}
            </button>
          )}
        </p>
      );
    }
  }
  if (tag === 'p' && /\bcombat\b/.test(cls)) {
    const enemy = parseCombatText(el.textContent ?? '');
    if (enemy) {
      // The fight itself opens in the combat screen; the text just names the enemy.
      return (
        <p key={key} className="combat-line">
          <span className="enemy-name">{enemy.name}</span>
          <span>COMBAT SKILL <b>{enemy.combatSkill}</b></span>
          <span>ENDURANCE <b>{enemy.endurance}</b></span>
          {ctx.onFight && (ctx.roundFought
            ? <button type="button" className="fight-link won" disabled title="This fight is over">{ctx.roundFought}</button>
            : ctx.wonFights?.has(`${enemy.name}|${enemy.combatSkill}`)
            ? <button type="button" className="fight-link won" disabled title="You won this fight">✓ {enemy.name} defeated</button>
            : <button type="button" className="primary fight-link" onClick={() => ctx.onFight!(enemy)}>⚔ Fight {enemy.name}</button>)}
        </p>
      );
    }
  }
  if (tag === 'div' && /\billustration\b/.test(cls)) {
    return <Illustration key={key} text={el.textContent ?? ''} code={ctx.bookCode} />;
  }
  if (tag === 'a' && ctx.inertLinks) return <span key={key}>{children(el, ctx)}</span>;
  if (tag === 'a') {
    const href = el.getAttribute('href');
    // The printed Action Chart is replaced by the app's; the Random Number Table opens the app's own.
    if (href === '#action' && ctx.onOpenTool) return <span key={key} id={id}>{children(el, ctx)}</span>;
    if (href === '#random' && ctx.onOpenTool) {
      const open = ctx.onOpenTool;
      return <a key={key} id={id} href={href} onClick={(e) => { e.preventDefault(); open('random'); }}>{children(el, ctx)}</a>;
    }
    if (href?.startsWith('#')) {
      const target = href.slice(1);
      return (
        <a key={key} id={id} href={href} onClick={(e) => { e.preventDefault(); ctx.onNavigate(target); }}>
          {children(el, ctx)}
        </a>
      );
    }
    if (href && /^https?:\/\//.test(href)) {
      return <a key={key} id={id} href={href} target="_blank" rel="noreferrer">{children(el, ctx)}</a>;
    }
    return <span key={key} id={id}>{children(el, ctx)}</span>;
  }
  if (tag === 'img' || tag === 'script' || tag === 'style') return null;

  if (TAGS.has(tag)) {
    const props: Record<string, unknown> = { key, id, className: cls || undefined };
    for (const a of ['colspan', 'rowspan', 'scope'] as const) {
      const v = el.getAttribute(a);
      if (v) props[a === 'colspan' ? 'colSpan' : a === 'rowspan' ? 'rowSpan' : 'scope'] = v;
    }
    if (tag === 'br' || tag === 'hr') return <Fragment key={key}>{tag === 'br' ? <br /> : <hr />}</Fragment>;
    const Tag = tag as 'div';
    const after = ctx.afterParagraph?.get(el);
    if (after) return <Fragment key={key}><Tag {...props} key={undefined}>{children(el, ctx)}</Tag>{after}</Fragment>;
    return <Tag {...props}>{children(el, ctx)}</Tag>;
  }
  return <span key={key} id={id}>{children(el, ctx)}</span>;
}

/** The book's map, which the single-page edition only names: the picture from Project Aon, or a link to it. */
function BookMap({ code }: { code: string }) {
  const [failed, setFailed] = useState(false);
  return failed
    ? <p className="hint"><a href={mapPageUrl(code)} target="_blank" rel="noreferrer">Open the map on Project Aon</a> (it couldn’t be loaded here).</p>
    : (
      <figure className="illustration book-map">
        <a href={mapImageUrl(code)} target="_blank" rel="noreferrer" title="Open the map full size">
          <img src={mapImageUrl(code)} alt="Map" onError={() => setFailed(true)} />
        </a>
      </figure>
    );
}

export function BookContent({ section, ctx }: { section: Element; ctx: RenderContext }) {
  // The map page: just a heading in this edition.
  const isMap = section.getAttribute('data-section') === 'map';
  return <>{children(section, ctx)}{isMap && !ctx.inertLinks && <BookMap code={ctx.bookCode} />}</>;
}
