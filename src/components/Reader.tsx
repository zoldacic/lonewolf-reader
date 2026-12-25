import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { BOOKS, nextBook, type BookInfo } from '../lib/books';
import { loadBook } from '../lib/aon';
import type { Character } from '../lib/character';
import { healOnArrival } from '../lib/healing';
import { RULES } from '../lib/rules';
import { checkChoice, sectionConditions, type ChoiceCheck } from '../lib/choices';
import { acceptsFee, acceptsOffer, declinesFee, offersBribe, listOffers, applyEffect, goldOfferIn, arrivalEffects, chartEffects, feedsYou, choiceEffects, describe, feeIn, isApplied, huntingDiscipline, OFFER, offeredItems, type ChartEffect } from '../lib/chartnotes';
import { ChartNote } from './ChartNote';
import { bookEquipment } from '../lib/equipment';
import {
  choicesIn, choiceTarget, combatSkillHints, combatsIn, allyDamage, doubleEnemyLoss, immuneTo, disciplineInfo, isDeathSection, isNumberedId, parseGamebook, sectionNumber,
  type Enemy, type Gamebook,
} from '../lib/gamebook';
import { goForward,
  addBookmark, emptySave, loadSettings, writeSettings, type PickState, type Settings, type NoteState, exploredOf, goBack, goTo, loadSave, restartSave, removeBookmark, restoreBookmark, writeSave, type BookSave,
  savePoints, itemsEverHeld,
} from '../lib/storage';
import { ActionChart } from './ActionChart';
import { CharacterSetup } from './CharacterSetup';
import { CombatPanel } from './CombatPanel';
import { CombatScreen } from './CombatScreen';
import { roundDrain } from '../lib/drain';
import { describeRound, endsWhenWounded, isOneRoundFight, roundChoices, woundChoices } from '../lib/oneround';
import { enemyArt } from '../lib/enemyart';
import { RandomNumber } from './RandomNumber';
import { RandomPickBox } from './RandomPickBox';
import { goldFor, modifierCheck, pickTotal, randomPick, type RandomPick } from '../lib/randompick';
import { diceGame, wheelGame } from '../lib/portholes';
import { bans, huntingBan } from '../lib/hunting';
import { footnoteGivesBackpack, footnotesIn, footnoteTexts, footnoteRules, ruleApplies } from '../lib/footnotes';
import { DiceGameBox } from './DiceGameBox';
import { WheelGameBox } from './WheelGameBox';
import { BookContent, type ChoiceCost } from './BookContent';
import { MapView } from './MapView';
import { buildMap } from '../lib/bookmap';
import { ImportBook } from './ImportBook';
import { RecapView } from './RecapView';
import { ChronicleView } from './ChronicleView';
import { chronicleOf, emptyStats, trackChange } from '../lib/chronicle';
import { agoText, recapOf } from '../lib/recap';
import { AI_MODEL, AI_MODEL_LABEL, loadApiKey, recapInput, recapKey, writeAiRecap, writeApiKey } from '../lib/airecap';

export const CONTENTS = '__contents';
type Tab = 'chart' | 'combat' | 'random' | 'saves' | 'map';

export function Reader({ book, onExit, onOpenBook }: { book: BookInfo; onExit: () => void; onOpenBook: (code: string) => void }) {
  const [gb, setGb] = useState<Gamebook>();
  const [error, setError] = useState<string>();
  const [save, setSave] = useState<BookSave>(() => loadSave(book.code) ?? emptySave(book.code, CONTENTS));
  const [tab, setTab] = useState<Tab>('chart');
  // On phones the side panel is a bottom sheet that can be closed.
  const [panelOpen, setPanelOpen] = useState(false);
  const openTab = (t: Tab) => {
    setPanelOpen((open) => !(open && t === tab));
    setTab(t);
  };
  // The current fight: one enemy after another for sections with several.
  const [fight, setFight] = useState<{ queue: Enemy[]; index: number; key: number; fromText: boolean }>();
  // "Read the text" hides the fight without ending it, so you can come back to it.
  const [fightHidden, setFightHidden] = useState(false);
  useEffect(() => setFightHidden(false), [fight?.key, fight?.index]);
  // Set when moving to a section, so its fight opens once we get there.
  const [reload, setReload] = useState(0);
  const [scrollTo, setScrollTo] = useState<string>();
  const [jump, setJump] = useState('');
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const changeSettings = (s: Settings) => { setSettings(s); writeSettings(s); };
  // "Previously...": on opening a book part-way through, and on coming back to the app after a while.
  const [recap, setRecap] = useState<{ open: boolean; ago?: string }>(() => {
    const s = loadSave(book.code);
    return { open: !!s && isNumberedId(s.section) && s.history.length > 0, ago: agoText(s?.playedAt) };
  });
  // Nothing to recap when the book opens (just begun): don't show one later, part-way through reading.
  useEffect(() => {
    if (gb && recap.open && !recapOf(gb, save)) setRecap({ open: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gb, recap.open]);
  // A recap written by Claude, when the reader has entered an API key.
  const [apiKey, setApiKey] = useState(() => loadApiKey());
  const [aiPending, setAiPending] = useState<{ key: string; error?: string }>();
  useEffect(() => {
    if (!gb || !recap.open || !apiKey) return;
    const key = recapKey(save);
    if (save.aiRecap?.key === key && save.aiRecap.model === AI_MODEL) return;
    if (aiPending?.key === key) return;
    const input = recapInput(gb, book.title, save);
    if (!input) return;
    setAiPending({ key });
    writeAiRecap(apiKey, input).then(
      (text) => {
        setSave((s) => ({ ...s, aiRecap: { key, text, model: AI_MODEL } }));
        setAiPending(undefined);
      },
      (e: unknown) => setAiPending({ key, error: e instanceof Error ? e.message : String(e) }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gb, recap.open, apiKey]);
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 20 * 60000) setRecap({ open: true, ago: agoText(new Date(hiddenAt).toISOString()) });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  // Numbers picked in the text ("Pick a number from the Random Number Table"), by section.

  useEffect(() => {
    let live = true;
    setGb(undefined);
    setError(undefined);
    loadBook(book.code)
      .then((html) => live && setGb(parseGamebook(html)))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [book.code, reload]);

  useEffect(() => writeSave(save), [save]);
  // The run's numbers for the chronicle: what changes on the Action Chart as you play, steps back and deaths.
  const track = useRef({ character: save.character, depth: save.history.length, dead: false });
  useEffect(() => {
    const prev = track.current;
    const el = gb && isNumberedId(save.section) ? gb.sections.get(save.section) : undefined;
    const deadNow = !!el && (isDeathSection(el) || (!!save.character && save.character.endurance <= 0));
    track.current = { character: save.character, depth: save.history.length, dead: deadNow };
    if (!save.setupDone || !save.character) return;
    const old = save.run ?? emptyStats();
    let run = old;
    if (save.history.length < prev.depth) run = { ...run, backs: run.backs + 1 };
    else if (prev.character) run = trackChange(run, prev.character, save.character);
    if (deadNow && !prev.dead) run = { ...run, deaths: run.deaths + 1 };
    if (run !== old || !save.run) setSave((s) => ({ ...s, run }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gb, save.character, save.history.length, save.section]);
  const fightWon = (enemy: Enemy, rounds: number) => setSave((s) => {
    const run = s.run ?? emptyStats();
    const key = `${s.section}|${enemy.name}|${enemy.combatSkill}`;
    const won = s.won?.includes(key) ? s.won : [...(s.won ?? []), key];
    // Every enemy beaten without a wound, where a wound would have ended it.
    const here = gb?.sections.get(s.section);
    const unhurt = here && endsWhenWounded(here) && combatsIn(here).every((e) => won.includes(`${s.section}|${e.name}|${e.combatSkill}`));
    return { ...s, won, ...(unhurt ? { rounds: { ...s.rounds, [s.section]: { you: 0, enemy: enemy.endurance, killed: true } } } : {}), run: { ...run, fights: [...run.fights, { name: enemy.name, combatSkill: enemy.combatSkill, endurance: enemy.endurance, rounds }] } };
  });
  // Remember where adventures end (a death section, or ENDURANCE at zero), across attempts.
  useEffect(() => {
    if (!gb || !isNumberedId(save.section) || save.deaths?.includes(save.section)) return;
    const el = gb.sections.get(save.section);
    if ((el && isDeathSection(el)) || (save.character && save.character.endurance <= 0)) {
      setSave((s) => (s.deaths?.includes(s.section) ? s : { ...s, deaths: [...(s.deaths ?? []), s.section] }));
    }
  }, [gb, save.section, save.character?.endurance, save.deaths]);


  // Before painting, so the new page never shows at the old scroll position.
  useLayoutEffect(() => {
    const el = scrollTo ? document.getElementById(scrollTo) : undefined;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else mainRef.current?.scrollTo({ top: 0 });
  }, [save.section, scrollTo]);

  // Page turn: forwards when moving on, backwards when going back. None when the book opens.
  // The old page is copied as it was on screen (the DOM still shows it while rendering the new one):
  // going forward it flips over to the left, uncovering the new page; going back the new page flips onto it.
  const articleRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const turn = useRef<{ section: string; depth: number; dir?: 'forward' | 'back'; old?: { html: string; scroll: number; key: number } }>({ section: save.section, depth: save.history.length });
  if (turn.current.section !== save.section) {
    // Without ids (no duplicates) and without its own turn, so the copy doesn't animate again.
    const html = articleRef.current?.outerHTML.replace(/\sid="[^"]*"/g, '').replace(/\bturn-(forward|back)\b/g, '');
    turn.current = {
      section: save.section,
      depth: save.history.length,
      dir: save.history.length < turn.current.depth ? 'back' : 'forward',
      old: html ? { html, scroll: mainRef.current?.scrollTop ?? 0, key: Date.now() } : undefined,
    };
  }
  const endTurn = (e: React.AnimationEvent) => {
    // Only the page's own flip, not animations inside it or its shadow.
    if (e.target !== e.currentTarget || e.pseudoElement) return;
    turn.current.old = undefined;
    redraw();
  };

  const previous = useMemo(() => findPreviousCharacter(book), [book]);
  // Character setup is opened by the reader (from the start page, or when beginning without one).
  const [setupOpen, setSetupOpen] = useState(false);
  const needsSetup = useRef(!save.setupDone);
  needsSetup.current = !save.setupDone;
  const [startAfterSetup, setStartAfterSetup] = useState<string>();
  const bookMap = useMemo(() => (gb ? buildMap(gb) : undefined), [gb]);
  const equipment = useMemo(() => (gb ? bookEquipment(gb) : undefined), [gb]);
  const disciplines = useMemo(
    () => (gb ? disciplineInfo(gb, RULES[save.character?.series ?? book.series].disciplines) : undefined),
    [gb, save.character?.series, book.series],
  );

  /** `costs`: what the choice taken costs or gives ("pay the driver 3 Gold Crowns and turn to 37"). */
  const navigate = useCallback((idref: string, costs: ChartEffect[] = []) => {
    if (!gb) return;
    const target = idref === CONTENTS ? CONTENTS : gb.sections.has(idref) ? idref : gb.anchors.get(idref);
    if (!target) return;
    if (needsSetup.current && isNumberedId(target)) {
      setStartAfterSetup(target);
      setSetupOpen(true);
      return;
    }
    setFight(undefined);
    setScrollTo(target === idref ? undefined : idref);
    // The way it's taken: going Back and then forward another way ("or lose 3 ENDURANCE") arrives afresh.
    const via = costs.length ? JSON.stringify(costs) : undefined;
    const book = gb;
    setSave((s1) => ({ ...arrive(s1, target, book), via }));
    function arrive(s1: BookSave, target: string, gb: Gamebook): BookSave {
      // Back and then the same way forward again: the section as you left it, fights won and all.
      const again = goForward(s1, target, via);
      if (again) return again;
      const s0 = s1.ahead ? { ...s1, ahead: undefined } : s1;
      // Arriving again means picking a number again, and fighting again.
      let s = s0.picks?.[target] ? { ...s0, picks: Object.fromEntries(Object.entries(s0.picks).filter(([k]) => k !== target)) } : s0;
      if (target !== s.section && s.rounds?.[target]) s = { ...s, rounds: Object.fromEntries(Object.entries(s.rounds).filter(([k]) => k !== target)) };
      if (target !== s.section && s.won?.some((k) => k.startsWith(`${target}|`))) s = { ...s, won: s.won.filter((k) => !k.startsWith(`${target}|`)) };
      let character = s.character;
      const section = gb.sections.get(target);
      if (character && costs.length) {
        // "You must eat a Meal or lose 3 ENDURANCE points and turn to 178": Hunting finds food instead.
        const discipline = huntingDiscipline(character);
        const hunter = bans(huntingBan(gb, [...s.history.map((h) => h.section), s.section]), discipline) ? undefined : discipline;
        character = costs.filter((e) => !(e.kind === 'meal' && hunter)).reduce(applyEffect, character);
      }
      // Items and gold the text adds or takes away ("Record this Platinum Amulet as a Special Item").
      // Back restores the chart from before, and coming here again adds them again; a loop back to a
      // section already on the path doesn't.
      if (character && section && isNumberedId(target) && target !== s.section && !s.history.some((h) => h.section === target)) {
        character = arrivalEffects(section, character).reduce(applyEffect, character);
      }
      // Healing-type disciplines restore 1 EP for each new section without combat.
      const heal = healOnArrival(character, target, section, s.visited, s.healed);
      if (target === s.section) return goTo(s, target, heal.character);
      return { ...goTo(s, target, heal.character), healed: heal.healed || undefined, heal: heal.note };
    }
  }, [gb]);

  const setCharacter = (c: Character) => setSave((s) => ({ ...s, character: c }));
  // The buttons pressed under the text, kept with the section for Back and forward again.
  const noteProps = (key: string) => ({ saved: save.notes?.[key], onSave: (st: NoteState) => setSave((s) => ({ ...s, notes: { ...s.notes, [key]: st } })) });
  // A number picked in the text, and the ENDURANCE the outcome it lands on costs (changing the
  // adjustments moves it to another outcome, so the difference is made up).
  const setPick = (pick: RandomPick, id: string, state: PickState) => setSave((s) => {
    const total = pickTotal(pick, state.roll, state.on);
    const applied = pick.outcomes.filter((o) => o.range.test(total)).reduce((sum, o) => sum + o.endurance, 0);
    const before = s.picks?.[id]?.applied ?? 0;
    const c = s.character;
    let character = c && applied !== before
      ? { ...c, endurance: Math.max(0, Math.min(c.maxEndurance, c.endurance + applied - before)) }
      : c;
    // "how much gold you have lost": no more than you have; winnings no more than the Belt Pouch holds.
    const goldBefore = s.picks?.[id]?.gold ?? 0;
    let gold = goldBefore;
    if (character && pick.gold) {
      const had = character.gold - goldBefore;
      const want = goldFor(pick, state.roll);
      gold = want < 0 ? -Math.min(-want, had) : Math.min(want, Math.max(0, RULES[character.series].maxGold - had));
      character = { ...character, gold: had + gold };
    }
    return { ...s, character, picks: { ...s.picks, [id]: { ...state, applied, ...(pick.gold ? { gold } : {}) } } };
  });

  if (error) {
    return <ImportBook book={book} onImported={() => setReload((n) => n + 1)} onExit={onExit} />;
  }
  if (!gb) return <div className="center-msg">Loading {book.title}…</div>;

  const section = save.section === CONTENTS ? undefined : gb.sections.get(save.section);
  const choiceParas = section ? Array.from(section.querySelectorAll('p.choice')) : [];
  const openTool = (t: 'chart' | 'random') => { setTab(t); setPanelOpen(true); };
  const afterParagraph = new Map<Element, ReactNode>();
  const pick = section && isNumberedId(save.section) ? randomPick(section) : undefined;
  // ENDURANCE that depends on the number picked is left to the pick, not offered as a button too.
  const pickedParas = new Set(pick?.outcomes.filter((o) => o.endurance).map((o) => o.paragraph));
  // "She offers you 40 Gold Crowns" for your ring, and a choice to accept her offer: the gold comes with
  // that choice, not as something to take here.
  const storyText = section ? Array.from(section.querySelectorAll('p')).filter((p) => !/\bchoice\b/.test(p.className)).map((p) => p.textContent ?? '').join(' ') : '';
  const goldOffer = choiceParas.some((p) => acceptsOffer(p.textContent ?? '')) ? goldOfferIn(storyText) : undefined;
  // Hunting can't find food here if an earlier section said so ("on your journey through the Wildlands").
  const ban = huntingBan(gb, [...save.history.map((h) => h.section), save.section]);
  // "Unless you have just eaten": did the section you came from feed you?
  const cameFrom = save.history.at(-1)?.section;
  const before = cameFrom ? gb.sections.get(cameFrom) : undefined;
  const fedAt = cameFrom && before && feedsYou(before) ? cameFrom.replace(/^sect/, '') : undefined;
  if (section && save.character && isNumberedId(save.section)) {
    // "A quick search of their bodies reveals the following items:" and a list: a Take button for each.
    // The text just around such a list ("Remember to mark them on your Action Chart") is covered by its buttons.
    const listed = new Set<Element>();
    listOffers(section).forEach(({ list, effects }, i) => {
      for (const p of [list.previousElementSibling, list.nextElementSibling]) if (p?.tagName === 'P') listed.add(p);
      afterParagraph.set(list, (
        <ChartNote key={`${save.section}-list-${i}`} {...noteProps(`${save.section}-list-${i}`)} effects={effects} character={save.character!} onChange={setCharacter} onFixChart={() => openTool('chart')} huntingBan={ban} />
      ));
    });
    // "the boy will sell the papers to you for however many you have, including 0 Crowns" (a footnote).
    const upTo = footnoteTexts(gb, section).some((t) => /\bfor however many you have\b/i.test(t));
    chartEffects(section).forEach(({ paragraph, effects: all }, i) => {
      const found = (pickedParas.has(paragraph) ? all.filter((e) => !(e.kind === 'endurance' && e.optional)) : all)
        .map((e) => (upTo && e.kind === 'add' && e.price ? { ...e, priceUpTo: true } : e))
        .filter((e) => !(goldOffer && e.kind === 'gold' && e.delta === goldOffer && e.optional));
      if (!found.length) return;
      // "...6 Gold Crowns and a Tablet of Perfumed Soap. You may take these items": the items named, too.
      const offered = OFFER.test(paragraph.textContent ?? '')
        ? offeredItems(paragraph).filter((o) => o.kind === 'add' && !found.some((e) => e.kind === 'add' && (e.item === o.item || (e.slot === 'meals' && o.slot === 'meals'))))
        : [];
      const effects = [...found, ...offered];
      afterParagraph.set(paragraph, (
        <ChartNote key={`${save.section}-${i}`} {...noteProps(`${save.section}-${i}`)} fedAt={fedAt} effects={effects} character={save.character!} onChange={setCharacter} onFixChart={() => openTool('chart')} huntingBan={ban} />
      ));
    });
    // A footnote that hands you a Backpack if you have none ("outfitted with one by Rhygar"): a Take button.
    footnotesIn(gb, section).forEach(({ paragraph, text }, i) => {
      if (!footnoteGivesBackpack(text)) return;
      const key = `${save.section}-foot-${i}`;
      const box = <ChartNote key={key} {...noteProps(key)} effects={[{ kind: 'add', item: 'Backpack', slot: 'backpack', optional: true }]} character={save.character!} onChange={setCharacter} onFixChart={() => openTool('chart')} huntingBan={ban} />;
      const note = afterParagraph.get(paragraph);
      afterParagraph.set(paragraph, note ? <>{note}{box}</> : box);
    });
    // Other changes the text asks for ("adjust your Action Chart accordingly"): open the chart to make them.
    for (const p of Array.from(section.querySelectorAll('p'))) {
      if (afterParagraph.has(p) || listed.has(p) || /\b(choice|combat)\b/.test(p.className)) continue;
      const chart = /Action Chart|Weapons List|Special Items list|Belt Pouch/i.test(p.textContent ?? '');
      const effects = chart || OFFER.test(p.textContent ?? '') ? offeredItems(p) : [];
      if (!chart && !effects.length) continue;
      // Items it names get their own Take button; the chart button covers anything else.
      afterParagraph.set(p, (
        <ChartNote key={`${save.section}-v${afterParagraph.size}`} {...noteProps(`${save.section}-v${afterParagraph.size}`)} effects={effects} character={save.character} onChange={setCharacter} onOpenChart={chart ? () => openTool('chart') : undefined} onFixChart={() => openTool('chart')} huntingBan={ban} />
      ));
    }
  }
  const choiceChecks = new Map<Element, ChoiceCheck>();
  // What taking a choice costs or gives, applied when it's taken.
  const choiceCosts = new Map<Element, ChoiceCost>();
  if (save.character) {
    // A price named in the story ("for a fee of 2 Gold Crowns") for choices that just accept it.
    const fee = section ? feeIn(Array.from(section.querySelectorAll('p')).filter((p) => !/\bchoice\b/.test(p.className)).map((p) => p.textContent ?? '').join(' ')) : undefined;
    for (const p of choiceParas) {
      // Giving away something you don't have costs nothing.
      const effects = choiceEffects(p.textContent ?? '', fee).filter((e) => e.kind !== 'remove' || !isApplied(save.character!, e));
      if (goldOffer && acceptsOffer(p.textContent ?? '') && !effects.some((e) => e.kind === 'gold')) effects.push({ kind: 'gold', delta: goldOffer, optional: false });
      if (!effects.length) continue;
      // "You must eat a Meal or lose 3 ENDURANCE points": with a Meal to eat (and no Hunting to find food),
      // eating it or taking the loss are two ways to go.
      const meal = effects.find((e) => e.kind === 'meal');
      const discipline = huntingDiscipline(save.character);
      const hunter = bans(ban, discipline) ? undefined : discipline;
      if (meal?.kind === 'meal' && !hunter && save.character.meals >= meal.count) {
        const rest = effects.filter((e) => e !== meal);
        const eat: ChartEffect[] = [...rest, { kind: 'add', item: 'Meal', slot: 'meals', optional: false, count: -meal.count }];
        const lose: ChartEffect[] = [...rest, { kind: 'endurance', delta: -meal.loss, optional: false }];
        choiceCosts.set(p, { effects: eat, label: eat.map(describe).join(' · '), instead: { effects: lose, label: lose.map(describe).join(' · ') } });
      } else choiceCosts.set(p, { effects, label: effects.map(describe).join(' · ') });
    }
  }
  sectionConditions(choiceParas.map((p) => p.textContent ?? '')).forEach((c, i) => {
    const check = checkChoice(c, save.character, c?.kind === 'item' && c.ever ? itemsEverHeld(book.code) : []);
    if (check) choiceChecks.set(choiceParas[i], check);
  });
  // A footnote that sends you elsewhere without an item: "if you no longer possess the Seal of Hammerdal,
  // you leave the shop immediately. Turn to Section 186."
  if (section && save.character) {
    for (const rule of footnoteRules(gb, section)) {
      if (!ruleApplies(rule, save.character)) continue;
      const why = `Footnote ${rule.mark}: you no longer have the ${rule.item}, so ${rule.outcome}`;
      for (const p of choiceParas) {
        choiceChecks.set(p, choiceTarget(p) === rule.target
          ? { met: true, chosen: true, icon: '📝', label: why }
          : { met: false, icon: '📝', label: `${why}: this choice doesn’t apply` });
      }
    }
  }
  // "If you accept the offer": can you pay the fee? And "If you cannot" is only for those who can't.
  let feeAsked: number | undefined;
  for (const p of choiceParas) {
    const cost = choiceCosts.get(p)?.effects.find((e) => e.kind === 'gold' && e.delta < 0);
    if (cost?.kind !== 'gold') continue;
    feeAsked ??= -cost.delta;
    if (acceptsFee(p.textContent ?? '')) {
      if (choiceChecks.has(p)) continue;
      const check = checkChoice({ kind: 'gold', min: -cost.delta }, save.character);
      if (check) choiceChecks.set(p, check);
    }
  }
  // "If you wish to purchase a White Pass" when you already have one: nothing to buy.
  if (save.character) {
    for (const p of choiceParas) {
      const effects = choiceCosts.get(p)?.effects ?? [];
      if (!effects.some((e) => e.kind === 'gold' && e.delta < 0)) continue;
      const owned = effects.find((e) => e.kind === 'add' && e.slot !== 'meals' && isApplied(save.character!, e));
      if (owned?.kind === 'add') choiceChecks.set(p, { met: false, label: `You already have a ${owned.item}` });
    }
  }
  // "If you decide to offer them a bribe": not without money.
  for (const p of choiceParas) {
    if (choiceChecks.has(p) || !offersBribe(p.textContent ?? '')) continue;
    const check = checkChoice({ kind: 'gold', min: feeAsked ?? 1 }, save.character);
    if (check) choiceChecks.set(p, check);
  }
  if (feeAsked) {
    for (const p of choiceParas) {
      if (choiceChecks.has(p) || !declinesFee(p.textContent ?? '')) continue;
      const check = checkChoice({ kind: 'gold', max: feeAsked - 1 }, save.character);
      if (check) choiceChecks.set(p, check);
    }
  }
  // "If the number you have picked is 0–4, turn to 23": once picked, the choice it leads to.
  if (pick) {
    const checks = pick.modifiers.map((m) => modifierCheck(m.text, save.character));
    const applies = checks.map((c) => c?.met);
    const why = checks.map((c) => c?.label ?? '');
    const state = save.picks?.[save.section];
    const id = save.section;
    const box = (
      <RandomPickBox
        key={`pick-${id}`}
        pick={pick}
        state={state}
        applies={applies}
        why={state?.why ?? why}
        onRoll={(roll) => setPick(pick, id, { roll, on: applies.map((a) => a === true), why })}
        onToggle={(i) => state && setPick(pick, id, { ...state, on: state.on.map((v, j) => (j === i ? !v : v)) })}
      />
    );
    const note = afterParagraph.get(pick.paragraph);
    afterParagraph.set(pick.paragraph, note ? <>{note}{box}</> : box);
    if (state) {
      const total = pickTotal(pick, state.roll, state.on);
      const what = pick.modifiers.length ? 'total' : 'number';
      pick.ranges.forEach((r, i) => {
        if (!r || !choiceParas[i]) return;
        const met = r.test(total);
        choiceChecks.set(choiceParas[i], { met, chosen: met, label: met ? `Your ${what} ${total} is ${r.label}` : `Your ${what} is ${total}, not ${r.label}` });
      });
    }
  }
  // "You will only be able to fight one round of combat": once fought, the choice its losses lead to.
  const oneRound = !!section && isNumberedId(save.section) && isOneRoundFight(section);
  const outcome = oneRound ? save.rounds?.[save.section] : undefined;
  if (outcome) {
    roundChoices(choiceParas.map((p) => p.textContent ?? ''), outcome).forEach((met, i) => {
      if (met !== undefined) choiceChecks.set(choiceParas[i], { met, chosen: met, icon: met ? '⚔' : undefined, label: describeRound(outcome) });
    });
  }
  // "If you lose any ENDURANCE points during the course of the combat, turn immediately to 66".
  const firstWound = !!section && isNumberedId(save.section) && endsWhenWounded(section);
  const wound = firstWound ? save.rounds?.[save.section] : undefined;
  if (wound) {
    const label = wound.you ? `You lost ${wound.you} ENDURANCE in the fight` : 'You won without losing any ENDURANCE';
    woundChoices(choiceParas.map((p) => p.textContent ?? ''), wound.you).forEach((met, i) => {
      if (met !== undefined) choiceChecks.set(choiceParas[i], { met, chosen: met, icon: met ? '⚔' : undefined, label });
    });
  }
  const roundFought = outcome ? `✓ ${describeRound(outcome)}` : wound?.you ? `🩸 You lost ${wound.you} ENDURANCE: the fight is over` : undefined;
  // "Portholes": a dice game played round by round for Gold Crowns.
  const game = section && save.character && isNumberedId(save.section) ? diceGame(section) : undefined;
  if (game && save.character) {
    const box = <DiceGameBox key={`dice-${save.section}`} game={game} character={save.character} onChange={setCharacter} />;
    const note = afterParagraph.get(game.paragraph);
    afterParagraph.set(game.paragraph, note ? <>{note}{box}</> : box);
  }
  // "Cartwheel": bet on a number.
  const wheel = section && save.character && isNumberedId(save.section) ? wheelGame(section) : undefined;
  if (wheel && save.character) {
    const id = save.section;
    const box = (
      <WheelGameBox key={`wheel-${id}`} game={wheel} character={save.character} onChange={setCharacter}
        tokenUsed={(save.tokens ?? []).includes(id)}
        onUseToken={() => setSave((s) => ({ ...s, tokens: [...(s.tokens ?? []), id] }))} />
    );
    const note = afterParagraph.get(wheel.paragraph);
    afterParagraph.set(wheel.paragraph, note ? <>{note}{box}</> : box);
    // "You are given a silver token worth 1 Gold Crown, that can only be used in this gaming-house": it is bet
    // in the game below, not kept on the Action Chart (nor are the Weapons left at the door taken off it).
    const tokenPara = wheel.token ? Array.from(section!.querySelectorAll('p')).find((p) => /\btoken worth\b/i.test(p.textContent ?? '')) : undefined;
    if (tokenPara && tokenPara !== wheel.paragraph) {
      const used = (save.tokens ?? []).includes(id);
      afterParagraph.set(tokenPara, (
        <p className="chart-note token-note">
          🪙 {used
            ? 'You have already had your free silver token here.'
            : `Silver token worth ${wheel.token} Gold Crown${wheel.token === 1 ? '' : 's'}: it is bet first in the game below, and only here.`}
          {/\bWeapons?\b[^.]*\b(left|leave)\b/i.test(section!.textContent ?? '') && ' Your Weapons stay on your Action Chart.'}
        </p>
      ));
    }
  }
  const num = sectionNumber(save.section);
  // Enemies here already beaten, as "name|COMBAT SKILL".
  const wonFights = new Set((oneRound ? [] : save.won ?? []).filter((k) => k.startsWith(`${save.section}|`)).map((k) => k.slice(save.section.length + 1)));
  const visited = new Set(save.visited);
  const choiceMemory = new Map<Element, 'death' | 'explored'>();
  const dead = (section && isDeathSection(section)) || (save.character && save.character.endurance <= 0);
  // Earlier attempts: where they ended, and where they went (for marking choices).
  if (settings.pastHints) {
    const deaths = new Set(save.deaths ?? []);
    const explored = new Set(exploredOf(save));
    for (const p of choiceParas) {
      const target = choiceTarget(p);
      if (!target || visited.has(target)) continue;
      if (deaths.has(target)) choiceMemory.set(p, 'death');
      else if (explored.has(target)) choiceMemory.set(p, 'explored');
    }
  }
  const finished = !!section && num !== undefined && !dead && choicesIn(section).length === 0 && num === gb.numberedCount;
  const next = nextBook(book.code);

  // Finishing keeps this run's chronicle with the book (once).
  const complete = (s: BookSave): BookSave => (s.completed ? s : { ...s, completed: true, chronicles: [...(s.chronicles ?? []), chronicleOf(s)] });
  const finishBook = () => {
    setSave(complete);
    if (next) onOpenBook(next.code);
  };

  // Combat opens its own full-screen view. Fights against the section's own enemies also
  // get its picture and COMBAT SKILL changes.
  const startFight = (enemy: Enemy) => {
    if (!save.character) {
      setSetupOpen(true);
      return;
    }
    const fromText = !!section && combatsIn(section).some((e) => e.name === enemy.name && e.combatSkill === enemy.combatSkill);
    setPanelOpen(false);
    setFight({ queue: [enemy], index: 0, key: Date.now(), fromText });
  };

  /** The fight with an enemy named in the text: back to the hidden one, or start it. */
  const fightFromText = (enemy: Enemy) => {
    const same = (e: Enemy) => e.name === enemy.name && e.combatSkill === enemy.combatSkill;
    if (fight && fightHidden && same(fight.queue[fight.index])) { setFightHidden(false); return; }
    const queue = section ? combatsIn(section) : [enemy];
    const index = Math.max(0, queue.findIndex(same));
    setPanelOpen(false);
    setFight({ queue: queue.length ? queue : [enemy], index, key: Date.now(), fromText: true });
  };

  const restart = () => {
    if (!confirm('Restart this book? Your progress and character for this book will be reset (bookmarks and the map are kept).')) return;
    setSave((s) => restartSave(s, CONTENTS));
    setPanelOpen(false);
    setFight(undefined);
  };

  return (
    <div className="reader">
      <header className="topbar">
        <button type="button" onClick={onExit} title="Library">☰<span className="wide"> Library</span></button>
        <button type="button" onClick={() => navigate(CONTENTS)} title="Contents">≡<span className="wide"> Contents</span></button>
        <button type="button" disabled={!save.history.length} onClick={() => { setScrollTo(undefined); setSave(goBack); }} title="Back (undoes changes made since)">←<span className="wide"> Back</span></button>
        <span className="title">{book.number}. {gb.title}{num !== undefined ? ` — §${num}` : section ? ` — ${(gb.sectionTitles.get(save.section) ?? '')}` : ''}</span>
        <form onSubmit={(e) => { e.preventDefault(); if (jump) navigate(`sect${Number(jump)}`); setJump(''); }}>
          <input className="small" placeholder="§" value={jump} onChange={(e) => setJump(e.target.value.replace(/\D/g, ''))} title="Go to section number" />
        </form>
        <button type="button" title="Bookmark this section" onClick={() => setSave((s) => addBookmark(s, num !== undefined ? `§${num}` : 'Bookmark'))}>★<span className="wide"> Bookmark</span></button>
      </header>

      <div className="reader-body">
        <main className="reader-main" ref={mainRef}>
          {turn.current.old && (
            <div key={turn.current.old.key} className={`old-page old-page-${turn.current.dir}`} aria-hidden="true" onAnimationEnd={endTurn}>
              <div style={{ transform: `translateY(${-turn.current.old.scroll}px)` }} dangerouslySetInnerHTML={{ __html: turn.current.old.html }} />
            </div>
          )}
          <article ref={articleRef} key={save.section} className={`book-text${turn.current.dir ? ` turn-${turn.current.dir}` : ''}`}>
            {!section && !save.setupDone ? (
              <StartPage
                gb={gb}
                book={book}
                onNavigate={navigate}
                onCreate={() => setSetupOpen(true)}
                continueFrom={previous?.book.number}
              />
            ) : !section ? (
              <Contents gb={gb} started={save.history.some((h) => isNumberedId(h.section))} onNavigate={navigate} />
            ) : (
              <>
                {!save.setupDone && (
                  <div className="setup-banner">
                    <span>{previous ? `Your Lone Wolf from book ${previous.book.number} hasn’t joined this book yet.` : 'You haven’t created a character yet.'}</span>
                    <button type="button" className="primary" onClick={() => setSetupOpen(true)}>{previous ? `Continue from book ${previous.book.number}` : 'Create character'}</button>
                  </div>
                )}
                <h1>{num !== undefined ? num : (gb.sectionTitles.get(save.section) ?? '')}</h1>
                {save.heal?.section === save.section && (
                  <p className={`heal-note ${save.heal.capped ? 'capped' : ''}`}>
                    {save.heal.capped
                      ? <>✚ {save.heal.discipline}: no ENDURANCE restored, the {RULES[save.character?.series ?? book.series].healingCapPerBook}-point limit for this book is used up</>
                      : <>✚ {save.heal.discipline}: +1 ENDURANCE, no fight here <span className="heal-total">{save.heal.to}/{save.heal.max}</span></>}
                  </p>
                )}
                <BookContent
                  section={section}
                  ctx={{
                    bookCode: book.code,
                    onNavigate: navigate,
                    visited,
                    choiceChecks,
                    choiceCosts,
                    choiceMemory,
                    afterParagraph,
                    onOpenTool: openTool,
                    onFight: save.character ? fightFromText : undefined,
                    wonFights,
                    roundFought,
                  }}
                />
                {dead && (
                  <div className="banner death">
                    <b>{section && isDeathSection(section) ? 'Your adventure ends here.' : 'Your ENDURANCE has fallen to zero: your adventure ends here.'}</b>
                    <button type="button" disabled={!save.history.length} onClick={() => setSave(goBack)}>Go back</button>
                    <button type="button" onClick={() => { setTab('saves'); setPanelOpen(true); }}>Load a bookmark</button>
                    <button type="button" onClick={restart}>Restart book</button>
                  </div>
                )}
                {finished && (
                  <div className="banner done">
                    <b>You have completed {book.title}!</b>
                    <h3 className="chronicle-title">📜 Your chronicle</h3>
                    <ChronicleView chronicle={chronicleOf(save)} onShowMap={() => openTab('map')} />
                    {next
                      ? <button type="button" className="primary" onClick={finishBook}>Continue to {next.number}. {next.title}</button>
                      : <button type="button" onClick={() => setSave(complete)}>Mark as completed</button>}
                  </div>
                )}
              </>
            )}
          </article>
        </main>

        {panelOpen && <div className="sheet-backdrop" onClick={() => setPanelOpen(false)} aria-hidden="true" />}
        <aside className={`sidebar tab-${tab} ${panelOpen ? 'open' : ''}`}>
          {panelOpen && (
            <button type="button" className="sheet-handle" onClick={() => setPanelOpen(false)} aria-label="Lower panel">
              <span className="grip" aria-hidden="true" />
            </button>
          )}
          <nav className="tabs">
            {([['chart', '📜', 'Chart', 'Action Chart'], ['combat', '⚔️', 'Combat', 'Combat'], ['random', '🎲', 'Random', 'Random Number Table'],
              ['saves', '🔖', 'Saves', 'Bookmarks'], ['map', '🗺️', 'Map', 'Map']] as const).map(([id, icon, label, full]) => (
              <button key={id} type="button" className={tab === id ? 'on' : ''} onClick={() => openTab(id)} aria-label={full} title={full}>
                <span className="tab-icon" aria-hidden="true">{icon}</span>{label}
              </button>
            ))}
          </nav>
          {tab === 'chart' && (save.character
            ? <ActionChart character={save.character} onChange={setCharacter} disciplineInfo={disciplines} bookCode={book.code} />
            : <NoCharacter continueFrom={previous?.book.number} onCreate={() => setSetupOpen(true)} />)}
          {tab === 'combat' && (save.character
            ? <CombatPanel key={save.section} enemies={section ? combatsIn(section) : []} won={wonFights} roundFought={roundFought} onStart={startFight} />
            : <NoCharacter continueFrom={previous?.book.number} onCreate={() => setSetupOpen(true)} />)}
          {tab === 'random' && <RandomNumber />}
          {tab === 'map' && bookMap && (
            <MapView
              gb={gb}
              map={bookMap}
              explored={exploredOf(save)}
              path={[...save.history.map((h) => h.section), save.section].filter(isNumberedId)}
              current={save.section}
              deaths={save.deaths ?? []}
              saves={savePoints(save.bookmarks)}
            />
          )}
          {tab === 'saves' && recapOf(gb, save) && (
            <button type="button" className="recap-button" onClick={() => { setPanelOpen(false); setRecap({ open: true }); }}>📖 Recap: the story so far</button>
          )}
          {tab === 'saves' && (
            <Bookmarks
              settings={settings}
              onSettings={changeSettings}
              apiKey={apiKey}
              onApiKey={(k) => { writeApiKey(k); setApiKey(loadApiKey()); setAiPending(undefined); }}
              save={save}
              onAdd={(label) => setSave((s) => addBookmark(s, label))}
              onRestore={(id) => { setScrollTo(undefined); setSave((s) => restoreBookmark(s, id)); }}
              onRemove={(id) => setSave((s) => removeBookmark(s, id))}
              onRestart={restart}
            />
          )}
        </aside>
      </div>

      {fight && save.character && (
        <CombatScreen
          key={`${fight.key}-${fight.index}`}
          character={save.character}
          enemy={fight.queue[fight.index]}
          hints={fight.fromText && section ? combatSkillHints(section) : []}
          drain={fight.fromText && section ? roundDrain(section) : undefined}
          ally={fight.fromText && section ? allyDamage(section) : undefined}
          doubleLoss={fight.fromText && section ? doubleEnemyLoss(section) : undefined}
          immune={!!(fight.fromText && section && RULES[save.character.series].mindblast && immuneTo(section, RULES[save.character.series].mindblast!.name))}
          art={enemyArt(book.code, fight.fromText ? section : undefined, fight.queue[fight.index].name)}
          next={fight.queue[fight.index + 1]}
          onNext={() => setFight({ ...fight, index: fight.index + 1 })}
          onCharacterChange={setCharacter}
          onClose={() => setFight(undefined)}
          hidden={fightHidden}
          onHide={() => setFightHidden(true)}
          onWin={(rounds) => fightWon(fight.queue[fight.index], rounds)}
          onOneRound={fight.fromText && oneRound ? (o) => setSave((s) => ({ ...s, rounds: { ...s.rounds, [s.section]: o } })) : undefined}
          onWounded={fight.fromText && firstWound ? (o) => setSave((s) => ({ ...s, rounds: { ...s.rounds, [s.section]: o } })) : undefined}
          onRestart={restart}
        />
      )}
      {fight && fightHidden && (
        <button type="button" className="back-to-fight primary" onClick={() => setFightHidden(false)}>
          ⚔ Back to the fight: {fight.queue[fight.index].name}
        </button>
      )}

      {recap.open && !setupOpen && !fight && (() => {
        const r = recapOf(gb, save);
        const key = recapKey(save);
        const ai = !apiKey ? undefined
          : save.aiRecap?.key === key && save.aiRecap.model === AI_MODEL ? { text: save.aiRecap.text, model: AI_MODEL_LABEL }
          : { error: aiPending?.key === key ? aiPending.error : undefined };
        return r ? <RecapView title={book.title} recap={r} ago={recap.ago} character={save.character} ai={ai} onClose={() => setRecap({ open: false })} /> : null;
      })()}

      {setupOpen && (
        <CharacterSetup
          book={book}
          previous={previous}
          disciplineInfo={disciplines}
          equipment={equipment}
          onCancel={() => { setSetupOpen(false); setStartAfterSetup(undefined); }}
          onDone={(c) => {
            setSave((s) => ({ ...s, setupDone: true, character: c ?? s.character }));
            setSetupOpen(false);
            needsSetup.current = false;
            if (startAfterSetup) {
              setStartAfterSetup(undefined);
              setTimeout(() => navigate(startAfterSetup));
            }
          }}
        />
      )}
    </div>
  );
}

function findPreviousCharacter(book: BookInfo) {
  // The latest earlier book with a saved character.
  for (let n = book.number - 1; n >= 1; n--) {
    const prev = bookForNumber(n);
    const s = prev && loadSave(prev.code);
    if (prev && s?.character) return { book: prev, character: s.character };
  }
  return undefined;
}

const bookForNumber = (n: number) => BOOKS.find((b) => b.number === n);

function Contents({ gb, started, onNavigate }: { gb: Gamebook; started: boolean; onNavigate: (id: string) => void }) {
  const begin = gb.contents.find((c) => c.numbered);
  return (
    <>
      <h1>{gb.title}</h1>
      {!started && begin && (
        <div className="start-actions">
          <button type="button" className="primary" onClick={() => onNavigate(begin.start ?? 'sect1')}>
            Begin the adventure ({gb.numberedCount} sections)
          </button>
        </div>
      )}
      <ul className="contents">
        {gb.contents.map((c) => (
          <li key={c.id}>
            {c.numbered
              ? <a href={`#${c.start ?? 'sect1'}`} onClick={(e) => { e.preventDefault(); onNavigate(c.start ?? 'sect1'); }}>
                  {c.title}{c.start && c.start !== 'sect1' ? ` (from §${sectionNumber(c.start)})` : ''}
                </a>
              : <a href={`#${c.id}`} onClick={(e) => { e.preventDefault(); onNavigate(c.id); }}>{c.title}</a>}
          </li>
        ))}
      </ul>
    </>
  );
}

function StartPage({ gb, book, onNavigate, onCreate, continueFrom }: {
  gb: Gamebook; book: BookInfo; onNavigate: (id: string) => void; onCreate: () => void;
  /** The book number of the character waiting to carry on into this book. */
  continueFrom?: number;
}) {
  const story = gb.sections.get('tssf');
  const rules = gb.contents.filter((c) => ['gamerulz', 'equipmnt', 'cmbtrulz', 'kaiwisdm'].includes(c.id));
  const actions = (
    <div className="start-actions">
      <button type="button" className="primary" onClick={onCreate}>{continueFrom ? `Continue from book ${continueFrom}` : 'Create your character'}</button>
    </div>
  );
  return (
    <div className="start-page">
      <p className="book-kicker">Lone Wolf · Book {book.number}</p>
      <h1>{gb.title}</h1>
      {/* Read the story so far first, then begin below it. */}
      {!story && actions}
      {rules.length > 0 && (
        <p className="hint">
          Before you begin you may want to read{' '}
          {rules.map((r, i) => (
            <span key={r.id}>
              {i > 0 && (i === rules.length - 1 ? ' and ' : ', ')}
              <a href={`#${r.id}`} onClick={(e) => { e.preventDefault(); onNavigate(r.id); }}>{r.title}</a>
            </span>
          ))}.
        </p>
      )}
      {story && (
        <section className="story-so-far">
          <h2>{gb.sectionTitles.get('tssf')}</h2>
          <BookContent section={story} ctx={{ bookCode: book.code, onNavigate, visited: new Set() }} />
        </section>
      )}
      {story && actions}
    </div>
  );
}

function NoCharacter({ onCreate, continueFrom }: { onCreate: () => void; continueFrom?: number }) {
  return (
    <div className="panel">
      <p>You are reading without a character.</p>
      <button type="button" className="primary" onClick={onCreate}>{continueFrom ? `Continue from book ${continueFrom}` : 'Create character'}</button>
    </div>
  );
}

function Bookmarks({ save, onAdd, onRestore, onRemove, onRestart, settings, onSettings, apiKey, onApiKey }: {
  save: BookSave; onAdd: (label: string) => void; onRestore: (id: string) => void; onRemove: (id: string) => void; onRestart: () => void;
  settings: Settings; onSettings: (s: Settings) => void; apiKey: string; onApiKey: (key: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  return (
    <div className="panel">
      <h2>Bookmarks</h2>
      <p className="hint">Your position, Action Chart and history are saved automatically. Bookmarks are extra save points you can return to.</p>
      <form className="list-add" onSubmit={(e) => { e.preventDefault(); onAdd(label || `§${sectionNumber(save.section) ?? save.section}`); setLabel(''); }}>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Bookmark name" />
        <button type="submit">Save here</button>
      </form>
      <ul className="bookmarks">
        {[...save.bookmarks].reverse().map((b) => (
          <li key={b.id}>
            <button type="button" className="link" onClick={() => onRestore(b.id)}>
              <b>{b.label}</b>
              <small>§{sectionNumber(b.snapshot.section) ?? b.snapshot.section} · {new Date(b.savedAt).toLocaleString()}
                {b.snapshot.character ? ` · EP ${b.snapshot.character.endurance}` : ''}</small>
            </button>
            <button type="button" className="icon" title="Delete" onClick={() => onRemove(b.id)}>×</button>
          </li>
        ))}
      </ul>
      {(save.chronicles?.length ?? 0) > 0 && (
        <div className="chronicles">
          <h2>Chronicles</h2>
          {[...save.chronicles!].reverse().map((c) => (
            <details key={c.finishedAt}>
              <summary>📜 Finished {new Date(c.finishedAt).toLocaleDateString()} · {c.path.length} sections · {c.stats.fights.length} fights won</summary>
              <ChronicleView chronicle={c} />
            </details>
          ))}
        </div>
      )}
      <label className="setting">
        <input type="checkbox" checked={settings.pastHints} onChange={(e) => onSettings({ ...settings, pastHints: e.target.checked })} />
        Mark choices from earlier attempts (☠ where you died, where you’ve been)
      </label>
      <details className="ai-settings" open={!!apiKey || undefined}>
        <summary>✨ Recaps written by Claude</summary>
        <p className="hint">Your Anthropic API key, kept only on this device.</p>
        {apiKey ? (
          <p className="ai-key-set">
            Key saved (…{apiKey.slice(-4)})
            <button type="button" onClick={() => onApiKey('')}>Remove key</button>
          </p>
        ) : (
          <form className="list-add" onSubmit={(e) => { e.preventDefault(); onApiKey(keyDraft); setKeyDraft(''); }}>
            <input type="password" autoComplete="off" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} placeholder="sk-ant-…" aria-label="Anthropic API key" />
            <button type="submit" disabled={!keyDraft.trim()}>Save key</button>
          </form>
        )}
      </details>
      <button type="button" className="danger" onClick={onRestart}>Restart book</button>
    </div>
  );
}
