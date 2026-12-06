// Footnotes that change which choice applies: "To preserve continuity, if you no longer possess the Seal of
// Hammerdal, you leave the shop immediately. Turn to Section 186." (Book 2, §289).
import type { Character } from './character';
import { hasItem } from './choices';
import type { Gamebook } from './gamebook';

export interface FootnoteRule {
  /** The footnote's number as printed, e.g. "11". */
  mark: string;
  /** The item you must still have to take the section's other choices. */
  item: string;
  /** Where you go without it. */
  target: string;
  /** What happens, e.g. "you leave the shop immediately". */
  outcome: string;
}

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const RULE = /\bif you no longer (?:possess|have) (?:the |a |an |your )?([^,]+?),\s*(.*?)\.?\s*Turn to (?:Section )?(\d+)\b/i;

/** The rule a footnote's text sets, if it is one the reader can check. */
export function footnoteRule(text: string, mark = ''): FootnoteRule | undefined {
  const m = RULE.exec(clean(text));
  return m ? { mark, item: m[1].trim(), outcome: m[2].trim(), target: `sect${m[3]}` } : undefined;
}

/** The footnotes a section points to, with the paragraph each is marked in. */
export function footnotesIn(gb: Gamebook, section: Element): { paragraph: Element; text: string }[] {
  return Array.from(section.querySelectorAll('a[href*="-foot"]')).flatMap((a) => {
    const id = a.getAttribute('href')!.slice(1);
    const page = gb.anchors.get(id);
    const note = page ? gb.sections.get(page)?.querySelector(`[id="${id}"]`)?.closest('p') : undefined;
    const paragraph = a.closest('p');
    return note && paragraph ? [{ paragraph, text: clean(note.textContent) }] : [];
  });
}

/** "If you do not have a Backpack, you may choose to assume here that you are outfitted with one by Rhygar." */
export function footnoteGivesBackpack(text: string): boolean {
  return /\bif you do not (?:have|possess) a Backpack\b[^.]*\b(?:outfitted|given|provided|supplied|equipped)\b/i.test(text);
}

/** The text of the footnotes a section points to. */
export function footnoteTexts(gb: Gamebook, section: Element): string[] {
  return Array.from(section.querySelectorAll('a[href*="-foot"]')).flatMap((a) => {
    const id = a.getAttribute('href')!.slice(1);
    const page = gb.anchors.get(id);
    const note = page ? gb.sections.get(page)?.querySelector(`[id="${id}"]`)?.closest('p') : undefined;
    return note ? [clean(note.textContent)] : [];
  });
}

/** Rules from the footnotes a section points to. */
export function footnoteRules(gb: Gamebook, section: Element): FootnoteRule[] {
  return Array.from(section.querySelectorAll('a[href*="-foot"]')).flatMap((a) => {
    const id = a.getAttribute('href')!.slice(1);
    const page = gb.anchors.get(id);
    const note = page ? gb.sections.get(page)?.querySelector(`[id="${id}"]`)?.closest('p') : undefined;
    const rule = note && footnoteRule(note.textContent ?? '', clean(a.textContent));
    return rule ? [rule] : [];
  });
}

/** Whether the rule sends you elsewhere: you no longer have the item. */
export function ruleApplies(rule: FootnoteRule, c: Character): boolean {
  return !hasItem([...c.specialItems, ...c.backpack, ...c.weapons], rule.item);
}
