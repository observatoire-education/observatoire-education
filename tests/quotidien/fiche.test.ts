import { expect, test } from "bun:test";
import { chiffresFiche as fiche } from "@obs/quotidien/regles/fiche";

const r = (type: string, cases: string[], quantite: number | null = null, classe?: string) => ({ id: type + classe + cases[0], type, classe, cases, quantite });

test("premier degré : union par classe, fermeture × classes", () => {
  const c = fiche([r("prof-absent", ["2026-12-14:matin", "2026-12-14:apres-midi"], null, "CM1"),
                   r("fermeture-totale", ["2026-12-14:matin", "2026-12-15:matin"])], { uai: "x", degre: "premier", nbClasses: 4 });
  // CM1 : 14 matin, 14 après-midi, 15 matin = 3 ; 3 autres classes : 2 chacune = 6
  expect(c.heuresPerdues).toEqual({ valeur: 9 });
  expect(c.uniteHeures).toBe("demi-journees");
  expect(c.fermeturesTotales).toBeNull();
});
test("premier degré, nombre de classes inconnu : fermeture à part, en demi-journées", () => {
  const c = fiche([r("prof-absent", ["2026-12-14:matin"], null, "CM1"), r("fermeture-totale", ["2026-12-15:matin", "2026-12-15:apres-midi"])],
    { uai: "x", degre: "premier", nbClasses: null });
  expect(c.fermeturesTotales).toBe(2);
  expect(c.uniteFermetures).toBe("demi-journees");
});
test("premier degré : constats sans classe regroupés dans une classe inconnue", () => {
  const c = fiche([r("prof-absent", ["2026-12-14:matin"]), r("classe-renvoyee", ["2026-12-14:matin", "2026-12-14:apres-midi"])],
    { uai: "x", degre: "premier", nbClasses: 5 });
  expect(c.heuresPerdues).toEqual({ valeur: 2 });
});
test("premier degré : fermeture seule, chaque classe compte", () => {
  const c = fiche([r("fermeture-totale", ["2026-12-14:matin"])], { uai: "x", degre: "premier", nbClasses: 5 });
  expect(c.heuresPerdues).toEqual({ valeur: 5 });
});
test("second degré : chevauchement même classe = le plus grand", () => {
  const c = fiche([r("prof-absent", ["2026-12-14", "2026-12-15"], 7, "4e B"), r("classe-renvoyee", ["2026-12-15"], 3, "4e B"),
                   r("prof-absent", ["2026-12-14"], 2, "3e A")], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.heuresPerdues).toEqual({ valeur: 9 });
  expect(c.uniteHeures).toBe("heures");
});
test("second degré : composante connexe A-B-C même si A et C sans jour commun", () => {
  const c = fiche([r("prof-absent", ["2026-12-14"], 2, "4e B"), r("prof-absent", ["2026-12-14", "2026-12-15"], 5, "4e B"),
                   r("classe-renvoyee", ["2026-12-15"], 3, "4e B"), r("prof-absent", ["2026-12-17"], 1, "4e B")], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.heuresPerdues).toEqual({ valeur: 6 });
});
test("second degré : sans quantité ne compte pas ; fermeture en journées distinctes", () => {
  const c = fiche([r("prof-absent", ["2026-12-14"], null, "4e B"), r("fermeture-totale", ["2026-12-14", "2026-12-15"]), r("fermeture-totale", ["2026-12-15"])],
    { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.heuresPerdues).toBeNull();
  expect(c.fermeturesTotales).toBe(2);
  expect(c.uniteFermetures).toBe("journees");
});
test("petite école masquée, nombre de classes inconnu masqué", () => {
  const cs = [r("prof-absent", ["2026-12-14:matin"], null, "CP")];
  expect(fiche(cs, { uai: "x", degre: "premier", nbClasses: 2 }).heuresPerdues).toEqual({ masque: "petite-ecole" });
  expect(fiche(cs, { uai: "x", degre: "premier", nbClasses: null }).heuresPerdues).toEqual({ masque: "petite-ecole" });
});
test("rien de confirmé : null partout, jamais 0", () => {
  const c = fiche([], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.heuresPerdues).toBeNull();
  expect(c.fermeturesTotales).toBeNull();
  expect(c.autresPersonnelsJours).toBeNull();
  expect(c.batimentJours).toBeNull();
  expect(c.froidPlusHaute).toBeNull();
  expect(c.chaudPlusBasse).toBeNull();
  expect(c.transportTrajets).toBeNull();
  expect(c.internatNuits).toBeNull();
  expect(c.accueilJours).toBeNull();
  expect(fiche([], { uai: "x", degre: "premier", nbClasses: null }).heuresPerdues).toBeNull();
});
test("bâtiment : jours distincts ; températures retenues", () => {
  const c = fiche([r("froid", ["2026-12-14"], 14), r("froid", ["2026-12-15"], 16), r("fuite", ["2026-12-14"]),
                   r("chaud", ["2026-12-16"], 30), r("internat-chaud", ["2026-12-16"], 27), r("internat-froid", ["2026-12-14"], 17)],
    { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.batimentJours).toBe(3);
  expect(c.froidPlusHaute).toBe(17);
  expect(c.chaudPlusBasse).toBe(27);
  expect(c.internatNuits).toBe(2);
});
test("autres personnels, transport, accueil, types inconnus ignorés", () => {
  const c = fiche([r("aesh", ["2026-12-14"]), r("cpe", ["2026-12-14", "2026-12-15"]), r("car-absent", ["2026-12-14"], 2), r("car-retard", ["2026-12-15"], 1),
                   r("cantine-fermee", ["2026-12-14"]), r("inconnu", ["2026-12-14"], 9)], { uai: "x", degre: "second", nbClasses: 20 });
  expect(c.autresPersonnelsJours).toBe(2);
  expect(c.transportTrajets).toBe(3);
  expect(c.accueilJours).toBe(1);
});
