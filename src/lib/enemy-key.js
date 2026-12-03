// Shared by the app and scripts/build-enemy-art.mjs (plain JS so Node can run the script directly).
/** Normalise an enemy name: "Giak 1" / "Giaks" / "3 Giaks" -> "giak". */
export function enemyKey(name) {
  let n = name.trim().replace(/:$/, '').replace(/\s*\(.*\)$/, '').replace(/^\d+\s+/, '').replace(/\s+\d+$/, '').toLowerCase();
  if (/[a-z]s$/.test(n) && !/ss$/.test(n)) n = n.slice(0, -1);
  return n;
}
