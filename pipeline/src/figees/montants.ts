// Montants tels que publiés par la Ville de Marseille : « 14 154 € » (espaces fines insécables), « 62 000,00 € »,
// « 9M € ». Absent ou sans chiffre : null, jamais 0.

export function lireMontant(s: string | null | undefined): number | null {
  if (s === null || s === undefined) return null;
  const t = s.replace(/[\s  €]/g, "");
  if (!/\d/.test(t)) return null;
  const millions = /M$/i.test(t);
  const n = Number(t.replace(/M$/i, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.round(millions ? n * 1_000_000 : n);
}
