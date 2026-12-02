export type Series = 'kai' | 'magnakai' | 'grandmaster' | 'neworder';

export interface BookInfo {
  number: number;
  code: string;
  title: string;
  series: Series;
}

// Project Aon file codes for the Lone Wolf series.
export const BOOKS: BookInfo[] = [
  { number: 1, code: '01fftd', title: 'Flight from the Dark', series: 'kai' },
  { number: 2, code: '02fotw', title: 'Fire on the Water', series: 'kai' },
  { number: 3, code: '03tcok', title: 'The Caverns of Kalte', series: 'kai' },
  { number: 4, code: '04tcod', title: 'The Chasm of Doom', series: 'kai' },
  { number: 5, code: '05sots', title: 'Shadow on the Sand', series: 'kai' },
  { number: 6, code: '06tkot', title: 'The Kingdoms of Terror', series: 'magnakai' },
  { number: 7, code: '07cd', title: 'Castle Death', series: 'magnakai' },
  { number: 8, code: '08tjoh', title: 'The Jungle of Horrors', series: 'magnakai' },
  { number: 9, code: '09tcof', title: 'The Cauldron of Fear', series: 'magnakai' },
  { number: 10, code: '10tdot', title: 'The Dungeons of Torgar', series: 'magnakai' },
  { number: 11, code: '11tpot', title: 'The Prisoners of Time', series: 'magnakai' },
  { number: 12, code: '12tmod', title: 'The Masters of Darkness', series: 'magnakai' },
  { number: 13, code: '13tplor', title: 'The Plague Lords of Ruel', series: 'grandmaster' },
  { number: 14, code: '14tcok', title: 'The Captives of Kaag', series: 'grandmaster' },
  { number: 15, code: '15tdc', title: 'The Darke Crusade', series: 'grandmaster' },
  { number: 16, code: '16tlov', title: 'The Legacy of Vashna', series: 'grandmaster' },
  { number: 17, code: '17tdoi', title: 'The Deathlord of Ixia', series: 'grandmaster' },
  { number: 18, code: '18dotd', title: 'Dawn of the Dragons', series: 'grandmaster' },
  { number: 19, code: '19wb', title: "Wolf's Bane", series: 'grandmaster' },
  { number: 20, code: '20tcon', title: 'The Curse of Naar', series: 'grandmaster' },
  { number: 21, code: '21votm', title: 'Voyage of the Moonstone', series: 'neworder' },
  { number: 22, code: '22tbos', title: 'The Buccaneers of Shadaki', series: 'neworder' },
  { number: 23, code: '23mh', title: "Mydnight's Hero", series: 'neworder' },
  { number: 24, code: '24rw', title: 'Rune War', series: 'neworder' },
  { number: 25, code: '25totw', title: 'Trail of the Wolf', series: 'neworder' },
  { number: 26, code: '26tfobm', title: 'The Fall of Blood Mountain', series: 'neworder' },
  { number: 27, code: '27v', title: 'Vampirium', series: 'neworder' },
  { number: 28, code: '28thos', title: 'The Hunger of Sejanoz', series: 'neworder' },
  { number: 29, code: '29tsoc', title: 'The Storms of Chai', series: 'neworder' },
];

export function bookByCode(code: string): BookInfo | undefined {
  return BOOKS.find((b) => b.code === code);
}

export function nextBook(code: string): BookInfo | undefined {
  const b = bookByCode(code);
  return b ? BOOKS.find((x) => x.number === b.number + 1) : undefined;
}

const norm = (t: string) => t.toLowerCase().replace(/[’‘']/g, "'").replace(/\s+/g, ' ').trim();

/** Identify a downloaded book file by its <title>. */
export function bookFromHtml(html: string): BookInfo | undefined {
  const m = /<title>([^<]*)<\/title>/i.exec(html);
  if (!m) return undefined;
  const t = norm(m[1].replace(/&rsquo;|&#8217;|&apos;/g, "'"));
  return BOOKS.find((b) => norm(b.title) === t);
}
