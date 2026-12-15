import { describe, expect, test } from "bun:test";
import { academieDuDomaine, DOMAINES_ACADEMIQUES, domaineDe, estJetable, formeCanonique, formeConnexion, normaliserAdresse } from "@obs/quotidien/comptes/adresse";

const ACADEMIES = [
  "Aix-Marseille", "Amiens", "Besançon", "Bordeaux", "Clermont-Ferrand", "Corse", "Créteil", "Dijon", "Grenoble", "Guadeloupe",
  "Guyane", "La Réunion", "Lille", "Limoges", "Lyon", "Martinique", "Mayotte", "Montpellier", "Nancy-Metz", "Nantes",
  "Nice", "Normandie", "Orléans-Tours", "Paris", "Poitiers", "Reims", "Rennes", "Strasbourg", "Toulouse", "Versailles",
];

describe("normaliserAdresse", () => {
  test("retire les espaces et met le domaine en minuscules, partie locale conservée", () => {
    expect(normaliserAdresse("  Marie.Dupont+ecole@Gmail.COM ")).toBe("Marie.Dupont+ecole@gmail.com");
  });
  test("refuse les adresses invalides", () => {
    for (const a of ["a@b", "ab.fr", "a@@b.fr", "a b@c.fr", `${"a".repeat(65)}@b.fr`, "@b.fr", "é@b.fr", "a@bé.fr", "+a@x.fr", ".@gmail.com", ".a@x.fr", "a.@x.fr", "a..b@x.fr", '"a b"@x.fr', `a@${"b".repeat(250)}.fr`]) {
      expect(normaliserAdresse(a)).toBeNull();
    }
  });
  test("accepte 64 caractères en partie locale", () => {
    expect(normaliserAdresse(`${"a".repeat(64)}@b.fr`)).not.toBeNull();
  });
});

describe("formeCanonique", () => {
  test("Gmail : suffixe, points et googlemail", () => {
    expect(formeCanonique("Marie.Dupont+ecole@gmail.com")).toBe("mariedupont@gmail.com");
    expect(formeCanonique("mariedupont@googlemail.com")).toBe("mariedupont@gmail.com");
  });
  test("majuscules et points distincts hors Gmail", () => {
    expect(formeCanonique("A.B@X.fr")).toBe("a.b@x.fr");
    expect(formeCanonique("a.b@x.fr")).not.toBe(formeCanonique("ab@x.fr"));
  });
  test("hors Gmail : points gardés", () => {
    expect(formeCanonique("Jean.Martin+x@ac-nantes.fr")).toBe("jean.martin@ac-nantes.fr");
  });
});

describe("formeConnexion", () => {
  test("Gmail : même boîte", () => {
    expect(formeConnexion(normaliserAdresse("Marie.Dupont+ecole@Gmail.com")!)).toBe("mariedupont@gmail.com");
    expect(formeConnexion("mariedupont@googlemail.com")).toBe("mariedupont@gmail.com");
  });
  test("hors Gmail : adresse entière, mais même clé anti-doublon", () => {
    expect(formeConnexion("Jean.Martin+x@ac-nantes.fr")).toBe("jean.martin+x@ac-nantes.fr");
    expect(formeConnexion("Jean.Martin+x@ac-nantes.fr")).not.toBe(formeConnexion("jean.martin@ac-nantes.fr"));
    expect(formeCanonique("Jean.Martin+x@ac-nantes.fr")).toBe(formeCanonique("jean.martin@ac-nantes.fr"));
  });
});

test("domaineDe", () => {
  expect(domaineDe("a@ac-nantes.fr")).toBe("ac-nantes.fr");
});

describe("estJetable", () => {
  test("domaine et sous-domaines de la liste", () => {
    expect(estJetable("yopmail.com")).toBe(true);
    expect(estJetable("mail.yopmail.com")).toBe(true);
    expect(estJetable("ac-nantes.fr")).toBe(false);
    expect(estJetable("orange.fr")).toBe(false);
  });
});

describe("academieDuDomaine", () => {
  test("domaines connus", () => {
    expect(academieDuDomaine("ac-nantes.fr")).toBe("Nantes");
    expect(academieDuDomaine("ac-reunion.fr")).toBe("La Réunion");
    expect(academieDuDomaine("ac-rouen.fr")).toBe("Normandie");
  });
  test("autres domaines", () => {
    for (const d of ["education.gouv.fr", "ac-inconnue.fr", "x.ac-nantes.fr"]) expect(academieDuDomaine(d)).toBeNull();
  });
  test("libellés du référentiel", () => {
    expect(DOMAINES_ACADEMIQUES.size).toBe(32);
    for (const libelle of DOMAINES_ACADEMIQUES.values()) expect(ACADEMIES).toContain(libelle);
    expect(new Set(DOMAINES_ACADEMIQUES.values()).size).toBe(30);
  });
});
