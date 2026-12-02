# Lone Wolf Reader

A browser reader for Joe Dever's **Lone Wolf** gamebooks (books 1–28), using the free editions
published by [Project Aon](https://www.projectaon.org/).

## Features

- **Library** of all 28 books, grouped by series (Kai, Magnakai, Grand Master, New Order), showing
  how far you've got in each.
- **Reader**: front matter (rules, disciplines, equipment) and numbered sections. Choices become
  buttons, and choices you've already taken are ticked. Includes illustrations and footnotes, plus a
  jump-to-section box.
- **Action Chart**: Combat Skill, Endurance, disciplines, weapons, backpack, meals, Gold Crowns,
  special items and notes. Warns when you go over a limit.
- **Character setup** for each book: roll stats or type in your own, pick disciplines, roll your
  Weaponskill weapon, or **continue from the previous book** (Endurance is restored to full, and you
  pick one new discipline).
- **Combat resolver**: a "Fight" button on each enemy in the text fills in its stats. It applies
  Mindblast/Psi-surge/Kai-surge, Weaponskill and no-weapon modifiers (plus a free modifier), works
  through the Combat Results Table round by round and updates your Endurance. You can also type in
  a number you rolled yourself.
- **Random Number Table** (0–9).
- **Auto-healing**: with Healing, Curing or Deliverance you gain +1 Endurance for each new section
  that has no combat.
- **Saving**: progress is saved automatically in the browser. **Back** undoes your last move,
  including any Action Chart changes since. Named **bookmarks** let you return to a save point.
  There's a death screen when your adventure ends.

## Running

```bash
npm install
npm run dev        # http://localhost:5173 — Vite proxies /aon/* to projectaon.org
```

Production / always-on:

```bash
npm run build
npm start          # http://127.0.0.1:5173 (set HOST=0.0.0.0 for your LAN, PORT to change port)
```

`npm test` runs the unit tests (XML parsing, combat table, character rules, saves).

## How books are loaded

The repo contains no book text. When you first open a book, the app downloads its XML from
`projectaon.org/data/trunk/en/xml/<code>.xml` through a local proxy (needed because Project Aon
doesn't send CORS headers). It then keeps the XML in the browser's Cache Storage, and the server
keeps a copy in `.aon-cache/`, which git ignores.

## License note

The Lone Wolf books are © Joe Dever and the illustrators, and are distributed by Project Aon under the
[Project Aon License](https://www.projectaon.org/en/Main/License). That license lets you download
and read the books for free, but **not redistribute them publicly**. So run this for yourself or
your LAN, and don't host it as a public mirror. This code is your own; the book content is not.
