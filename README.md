# Lone Wolf Reader

A phone-friendly reader for Joe Dever's **Lone Wolf** gamebooks (books 1–29), using the free editions
published by [Project Aon](https://www.projectaon.org/).

## Features

- **Library** of all 29 books, grouped by series (Kai, Magnakai, Grand Master, New Order), showing
  how far you've got in each.
- **Reader**: front matter (rules, disciplines, equipment) and numbered sections. Choices become
  buttons, and choices you've already taken are ticked. Includes illustrations and footnotes, plus a
  jump-to-section box.
- **Action Chart**: Combat Skill, Endurance, disciplines, weapons, backpack, meals, Gold Crowns,
  special items and notes. Warns when you go over a limit.
- **Start page** for each new book: the book's own *The Story So Far* and links to the rules, then
  create your character (or read without one).
- **Discipline descriptions**: tap ⓘ next to any discipline (in character setup or on the Action
  Chart) to read the book's own description of it.
- **Character setup** for each book: roll stats or type in your own, pick disciplines, roll your
  Weaponskill weapon, or **continue from the previous book** (Endurance is restored to full, and you
  pick one new discipline).
- **Combat resolver**: a "Fight" button on each enemy in the text fills in its stats. It applies
  Mindblast/Psi-surge/Kai-surge, Weaponskill and no-weapon modifiers (plus a free modifier), works
  through the Combat Results Table round by round and updates your Endurance. You can also type in
  a number you rolled yourself.
- **Random Number Table** (0–9).
- **Auto-healing**: with Healing (Kai) or Curing (Magnakai), and always from Grand Master on, you gain
  +1 Endurance for each new section that has no combat (New Order: at most 10 per book).
- **Saving**: progress is saved automatically in the browser. **Back** undoes your last move,
  including any Action Chart changes since. Named **bookmarks** let you return to a save point.
  There's a death screen when your adventure ends.

## On your phone (GitHub Pages)

Every push to `main` runs the tests, builds the app and publishes it with GitHub Actions
(`.github/workflows/deploy.yml`) to **https://zoldacic.github.io/lonewolf-reader/**.

1. Open that address on your phone.
2. Add it to your home screen (Chrome: ⋮ → *Add to Home screen* / *Install app*; Safari: Share →
   *Add to Home Screen*). It then opens like an app and works offline.
3. Open a book. The first time, the app asks for the book file: long-press the link it shows, choose
   *Download link* / *Download Linked File*, then tap *Choose book file…* and pick the download.
   You can also import several downloaded books at once from the library.

Books and progress are stored on the phone; nothing is uploaded anywhere. App updates keep both.
The app asks the browser to keep its data even when space runs low. Use **Back up progress** in the
library to save characters, positions and bookmarks to a file (on phones this opens the share sheet,
e.g. to save to Drive or Files), and **Restore from backup…** to bring them back or move them to
another phone. Books aren't in the backup; import them again.

**Why the import step?** projectaon.org doesn't let other websites download its files (no CORS
headers), and GitHub Pages can only serve fixed files, so it can't relay the download.
Publishing the books along with the app would put them on a public website, which the Project Aon
license forbids. If you'd rather have books download automatically, host the repo on
[Netlify](https://www.netlify.com/) instead: `netlify.toml` is already set up to relay the downloads.

## Development

```bash
npm install
npm run dev        # http://localhost:5173 — Vite relays /aon/book/* to projectaon.org
npm test           # unit tests
npm run build && npm start   # optional self-hosting server with a download cache
```

The parser reads Project Aon's single-page edition
(`https://www.projectaon.org/en/xhtml-simple/lw/<code>.htm`). To check it against real books,
download them into a folder and run `LWR_BOOKS_DIR=/that/folder npm test`. Every section of every
book should be present, every choice should lead to a section that exists, and every combat line
should be read. Don't commit book files.

## License note

The Lone Wolf books are © Joe Dever and the illustrators, and are distributed by Project Aon under the
[Project Aon License](https://www.projectaon.org/en/Main/License). That license lets you download
and read the books for free, but **not redistribute them publicly**. This repo and the published
app contain no book text; each reader gets the books from Project Aon themselves. This code is your own; the book content is not.
