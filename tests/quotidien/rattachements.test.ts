import { describe, expect, test } from "bun:test";
import { consommerLien, definirProfil, demanderLien, type Cles, type Compte, type Profil } from "@obs/quotidien/comptes/depot-comptes";
import {
  ajouterRattachement,
  estPersonnelPour,
  peutEtrePersonnel,
  personnelPossibles,
  rattachements,
  retirerRattachement,
} from "@obs/quotidien/comptes/rattachements";
import { baseDeTest, type BaseDeTest } from "./aide-base";

function cle(valeur: number): string {
  return btoa(String.fromCharCode(...new Uint8Array(32).fill(valeur)));
}
const CLES: Cles = { chiffrement: cle(1), empreinte: cle(2) };
const T0 = new Date("2026-12-15T10:00:00.000Z");
const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
const apres = (ms: number, depuis = T0) => new Date(depuis.getTime() + ms);

const NANTES = ["0440001A", "0440002B", "0440003C", "0440004D", "0440005E", "0440006F"];
const RENNES = "0350001A";
const INACTIF = "0440099Z";

function base(): BaseDeTest {
  const db = baseDeTest();
  const inserer = db.brut.prepare(
    `insert into etablissements (uai, nom, nom_recherche, commune, dep, academie, degre, famille, secteur, internat, territoire, actif)
     values (?, ?, ?, ?, ?, ?, 'premier', 'ecole', 'public', 0, 'metropole', ?)`,
  );
  NANTES.forEach((uai, i) => inserer.run(uai, `École ${String.fromCharCode(70 - i)}`, "ecole", "Nantes", "44", "Nantes", 1));
  inserer.run(RENNES, "École de Rennes", "ecole", "Rennes", "35", "Rennes", 1);
  inserer.run(INACTIF, "École fermée", "ecole", "Nantes", "44", "Nantes", 0);
  return db;
}

async function compte(db: BaseDeTest, adresse: string, profil: Profil): Promise<Compte> {
  const r = await demanderLien(db, CLES, adresse, null, T0);
  if (!("jeton" in r)) throw new Error("pas de jeton");
  const c = await consommerLien(db, CLES, r.jeton, T0);
  if (!c || !("compte" in c)) throw new Error("connexion refusée");
  await definirProfil(db, c.compte.id, profil, true, true, false);
  return { ...c.compte, profil };
}

function nombreDeLignes(db: BaseDeTest): number {
  return (db.brut.query("select count(*) as n from rattachements").get() as { n: number }).n;
}

function declarer(db: BaseDeTest, compteId: string, uai: string): void {
  db.brut.run("insert into constats (id, uai, type, degre, cree_le) values ('c1', ?, 'absence', 'premier', ?)", [uai, T0.toISOString()]);
  db.brut.run("insert into declarations (constat_id, compte, personnel, cases, cree_le, modifie_le) values ('c1', ?, 0, '[]', ?, ?)", [
    compteId,
    T0.toISOString(),
    T0.toISOString(),
  ]);
}

describe("ajouterRattachement", () => {
  test("cinq ajouts passent, le sixième est plein ; liste triée par nom", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    for (const uai of NANTES.slice(0, 5)) expect(await ajouterRattachement(db, c, uai, false, T0)).toBe("ok");
    expect(await ajouterRattachement(db, c, NANTES[5]!, false, T0)).toBe("plein");
    const liste = await rattachements(db, c.id);
    expect(liste.map((r) => r.nom)).toEqual(["École B", "École C", "École D", "École E", "École F"]);
    expect(liste[0]).toEqual({ uai: NANTES[4]!, nom: "École B", commune: "Nantes", personnel: false, ajouteLe: T0.toISOString() });
  });

  test("même établissement deux fois : deja ; UAI inconnu ou inactif : inconnu", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    expect(await ajouterRattachement(db, c, NANTES[0]!, false, T0)).toBe("ok");
    expect(await ajouterRattachement(db, c, NANTES[0]!, false, T0)).toBe("deja");
    expect(await ajouterRattachement(db, c, "9999999X", false, T0)).toBe("inconnu");
    expect(await ajouterRattachement(db, c, INACTIF, false, T0)).toBe("inconnu");
    expect(nombreDeLignes(db)).toBe(1);
  });
});

describe("retirerRattachement", () => {
  test("un retrait après 24 heures compte ; le suivant attend 365 jours", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    await ajouterRattachement(db, c, NANTES[0]!, false, T0);
    await ajouterRattachement(db, c, NANTES[1]!, false, T0);
    const premier = apres(2 * JOUR);
    expect(await retirerRattachement(db, c.id, NANTES[0]!, premier)).toEqual({ resultat: "ok" });
    expect(await retirerRattachement(db, c.id, NANTES[1]!, apres(100 * JOUR, premier))).toEqual({
      resultat: "trop-tot",
      possibleLe: "2027-12-17",
    });
    expect((await rattachements(db, c.id)).map((r) => r.uai)).toEqual([NANTES[1]!]);
    expect(await retirerRattachement(db, c.id, NANTES[1]!, apres(365 * JOUR, premier))).toEqual({ resultat: "ok" });
  });

  test("absent : jamais rattaché, ou déjà retiré", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    expect(await retirerRattachement(db, c.id, NANTES[0]!, T0)).toEqual({ resultat: "absent" });
  });

  test("moins de 24 heures sans déclaration : le retrait ne compte pas", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    await ajouterRattachement(db, c, NANTES[0]!, false, T0);
    await ajouterRattachement(db, c, NANTES[1]!, false, apres(-2 * JOUR));
    expect(await retirerRattachement(db, c.id, NANTES[0]!, apres(23 * HEURE))).toEqual({ resultat: "ok" });
    expect(await retirerRattachement(db, c.id, NANTES[1]!, apres(23 * HEURE))).toEqual({ resultat: "ok" });
  });

  test("moins de 24 heures avec une déclaration sur l'établissement : le retrait compte", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    await ajouterRattachement(db, c, NANTES[0]!, false, T0);
    await ajouterRattachement(db, c, NANTES[1]!, false, apres(-2 * JOUR));
    declarer(db, c.id, NANTES[0]!);
    expect(await retirerRattachement(db, c.id, NANTES[0]!, apres(HEURE))).toEqual({ resultat: "ok" });
    expect(await retirerRattachement(db, c.id, NANTES[1]!, apres(2 * HEURE))).toEqual({
      resultat: "trop-tot",
      possibleLe: "2027-12-15",
    });
  });

  test("après un retrait, le même établissement peut être rajouté", async () => {
    const db = base();
    const c = await compte(db, "marie@orange.fr", "parent");
    await ajouterRattachement(db, c, NANTES[0]!, false, T0);
    await retirerRattachement(db, c.id, NANTES[0]!, apres(HEURE));
    expect(await ajouterRattachement(db, c, NANTES[0]!, false, apres(2 * HEURE))).toBe("ok");
    expect((await rattachements(db, c.id)).map((r) => r.uai)).toEqual([NANTES[0]!]);
  });
});

describe("personnel vérifié", () => {
  test("académie de l'adresse seulement, 2 au plus, rien n'est créé en cas de refus", async () => {
    const db = base();
    const c = await compte(db, "agent@ac-nantes.fr", "personnel");
    expect(await peutEtrePersonnel(db, c, NANTES[0]!)).toBe(true);
    expect(await peutEtrePersonnel(db, c, RENNES)).toBe(false);
    expect(await ajouterRattachement(db, c, RENNES, true, T0)).toBe("personnel-refuse");
    expect(nombreDeLignes(db)).toBe(0);
    expect(await ajouterRattachement(db, c, NANTES[0]!, true, T0)).toBe("ok");
    expect(await ajouterRattachement(db, c, NANTES[1]!, true, T0)).toBe("ok");
    expect(await peutEtrePersonnel(db, c, NANTES[2]!)).toBe(false);
    expect(await ajouterRattachement(db, c, NANTES[2]!, true, T0)).toBe("personnel-refuse");
    expect(nombreDeLignes(db)).toBe(2);
    expect(await ajouterRattachement(db, c, NANTES[2]!, false, T0)).toBe("ok");
    expect(await ajouterRattachement(db, c, RENNES, false, T0)).toBe("ok");
    expect((await rattachements(db, c.id)).filter((r) => r.personnel).map((r) => r.uai).sort()).toEqual([NANTES[0]!, NANTES[1]!]);
  });

  test("compte parent académique ou personnel hors domaine académique : personnel-refuse", async () => {
    const db = base();
    const parent = await compte(db, "parent@ac-nantes.fr", "parent");
    const orange = await compte(db, "agent@orange.fr", "personnel");
    expect(await ajouterRattachement(db, parent, NANTES[0]!, true, T0)).toBe("personnel-refuse");
    expect(await ajouterRattachement(db, orange, NANTES[0]!, true, T0)).toBe("personnel-refuse");
    expect(nombreDeLignes(db)).toBe(0);
  });

  test("personnelPossibles : même réponse que peutEtrePersonnel, en deux requêtes quel que soit le nombre d'établissements", async () => {
    const db = base();
    const agent = await compte(db, "agent@ac-nantes.fr", "personnel");
    const parent = await compte(db, "parent@ac-nantes.fr", "parent");
    const uais = [...NANTES, RENNES, INACTIF, "9999999X"];
    let requetes = 0;
    const compteur = { prepare: (sql: string) => (requetes++, db.prepare(sql)) };
    const attendu = async (c: Compte) => {
      const oui = new Set<string>();
      for (const u of uais) if (await peutEtrePersonnel(db, c, u)) oui.add(u);
      return oui;
    };
    expect(await personnelPossibles(compteur, agent, uais)).toEqual(await attendu(agent));
    expect(requetes).toBeLessThanOrEqual(2);
    expect((await personnelPossibles(db, agent, uais)).has(NANTES[0]!)).toBe(true);
    expect(await personnelPossibles(db, parent, uais)).toEqual(new Set());
    expect(await personnelPossibles(db, agent, [])).toEqual(new Set());
    await ajouterRattachement(db, agent, NANTES[0]!, true, T0);
    expect(await personnelPossibles(db, agent, uais)).toEqual(await attendu(agent));
    await ajouterRattachement(db, agent, NANTES[1]!, true, T0);
    expect(await personnelPossibles(db, agent, uais)).toEqual(new Set());
    expect(await attendu(agent)).toEqual(new Set());
  });

  test("estPersonnelPour : vrai seulement dans le cas autorisé, faux après un retrait", async () => {
    const db = base();
    const agent = await compte(db, "agent@ac-nantes.fr", "personnel");
    const parent = await compte(db, "parent@ac-nantes.fr", "parent");
    await ajouterRattachement(db, agent, NANTES[0]!, true, T0);
    await ajouterRattachement(db, agent, NANTES[1]!, false, T0);
    await ajouterRattachement(db, parent, NANTES[0]!, false, T0);
    expect(await estPersonnelPour(db, agent.id, NANTES[0]!)).toBe(true);
    expect(await estPersonnelPour(db, agent.id, NANTES[1]!)).toBe(false);
    expect(await estPersonnelPour(db, agent.id, NANTES[2]!)).toBe(false);
    expect(await estPersonnelPour(db, parent.id, NANTES[0]!)).toBe(false);
    await retirerRattachement(db, agent.id, NANTES[0]!, apres(HEURE));
    expect(await estPersonnelPour(db, agent.id, NANTES[0]!)).toBe(false);
  });
});
