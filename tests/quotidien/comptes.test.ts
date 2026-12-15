import { describe, expect, test } from "bun:test";
import {
  adresseDuCompte,
  compteDeSession,
  consommerLien,
  definirProfil,
  demanderLien,
  fermerSession,
  ouvrirSession,
  supprimerCompteSansProfil,
  type Cles,
} from "@obs/quotidien/comptes/depot-comptes";
import { baseDeTest, type BaseDeTest } from "./aide-base";

function cle(valeur: number): string {
  return btoa(String.fromCharCode(...new Uint8Array(32).fill(valeur)));
}
const CLES: Cles = { chiffrement: cle(1), empreinte: cle(2) };
const T0 = new Date("2026-12-15T10:00:00.000Z");
const MINUTE = 60_000;
const JOUR = 24 * 60 * MINUTE;
const apres = (ms: number, depuis = T0) => new Date(depuis.getTime() + ms);

async function jetonPour(db: BaseDeTest, adresse: string, quand = T0, retour: string | null = null): Promise<string> {
  const r = await demanderLien(db, CLES, adresse, retour, quand);
  if (!("jeton" in r)) throw new Error(`pas de jeton : ${JSON.stringify(r)}`);
  return r.jeton;
}

async function connecter(db: BaseDeTest, adresse: string, quand = T0) {
  const r = await consommerLien(db, CLES, await jetonPour(db, adresse, quand), quand);
  if (!r || !("compte" in r)) throw new Error(`connexion refusée : ${JSON.stringify(r)}`);
  return r;
}

function nombreDeComptes(db: BaseDeTest): number {
  return (db.brut.query("select count(*) as n from comptes").get() as { n: number }).n;
}

describe("demanderLien", () => {
  test("renvoie un jeton ; aucune colonne ne contient l'adresse en clair", async () => {
    const db = baseDeTest();
    const r = await demanderLien(db, CLES, "marie@orange.fr", "/etablissement/0440001A/", T0);
    expect("jeton" in r).toBe(true);
    const lignes = db.brut.query("select * from liens_connexion").all() as Record<string, unknown>[];
    expect(lignes).toHaveLength(1);
    for (const v of Object.values(lignes[0]!)) expect(String(v)).not.toContain("@");
    expect(lignes[0]!.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(lignes[0]!.empreinte_canonique).toMatch(/^[0-9a-f]{64}$/);
  });

  test("messagerie jetable et adresse invalide sont refusées", async () => {
    const db = baseDeTest();
    expect(await demanderLien(db, CLES, "x@yopmail.com", null, T0)).toEqual({ refus: "jetable" });
    expect(await demanderLien(db, CLES, "pas-une-adresse", null, T0)).toEqual({ refus: "invalide" });
  });

  test("3 liens par 15 minutes, puis une demande passe après 15 minutes", async () => {
    const db = baseDeTest();
    for (let i = 0; i < 3; i++) await jetonPour(db, "marie@orange.fr", apres(i * MINUTE));
    expect(await demanderLien(db, CLES, "marie@orange.fr", null, apres(3 * MINUTE))).toEqual({ limite: true });
    expect("jeton" in (await demanderLien(db, CLES, "marie@orange.fr", null, apres(15 * MINUTE)))).toBe(true);
  });

  test("10 liens par 24 heures", async () => {
    const db = baseDeTest();
    for (let i = 0; i < 10; i++) await jetonPour(db, "marie@orange.fr", apres(i * 60 * MINUTE));
    expect(await demanderLien(db, CLES, "marie@orange.fr", null, apres(11 * 60 * MINUTE))).toEqual({ limite: true });
    expect("jeton" in (await demanderLien(db, CLES, "marie@orange.fr", null, apres(JOUR)))).toBe(true);
  });

  test("les variantes +suffixe partagent le même quota", async () => {
    const db = baseDeTest();
    for (let i = 1; i <= 3; i++) await jetonPour(db, `jean+${i}@orange.fr`);
    expect(await demanderLien(db, CLES, "jean+4@orange.fr", null, T0)).toEqual({ limite: true });
    expect(await demanderLien(db, CLES, "jean@orange.fr", null, T0)).toEqual({ limite: true });
    expect("jeton" in (await demanderLien(db, CLES, "autre@orange.fr", null, T0))).toBe(true);
  });

  test("purge les liens expirés depuis plus d'un jour", async () => {
    const db = baseDeTest();
    await jetonPour(db, "marie@orange.fr");
    await jetonPour(db, "paul@orange.fr", apres(JOUR + 15 * MINUTE + 1));
    expect((db.brut.query("select count(*) as n from liens_connexion").get() as { n: number }).n).toBe(1);
  });
});

describe("consommerLien", () => {
  test("crée le compte, puis renvoie null au second usage du jeton", async () => {
    const db = baseDeTest();
    const jeton = await jetonPour(db, "marie@orange.fr", T0, "/etablissement/0440001A/");
    const r = await consommerLien(db, CLES, jeton, apres(MINUTE));
    expect(r).toEqual({
      compte: { id: expect.any(String), academie: null, profil: null, relances: true, lettre: false },
      nouveau: true,
      retour: "/etablissement/0440001A/",
    });
    expect(await consommerLien(db, CLES, jeton, apres(2 * MINUTE))).toBeNull();
    const ligne = db.brut.query("select * from comptes").get() as Record<string, unknown>;
    for (const v of Object.values(ligne)) expect(String(v)).not.toContain("@");
    expect(ligne.cree_le).toBe(apres(MINUTE).toISOString());
  });

  test("jeton expiré (16 minutes) ou inconnu : null", async () => {
    const db = baseDeTest();
    const jeton = await jetonPour(db, "marie@orange.fr");
    expect(await consommerLien(db, CLES, jeton, apres(16 * MINUTE))).toBeNull();
    expect(await consommerLien(db, CLES, "inconnu", T0)).toBeNull();
    expect(nombreDeComptes(db)).toBe(0);
  });

  test("deux consommations simultanées du même jeton : une seule réussit", async () => {
    const db = baseDeTest();
    const jeton = await jetonPour(db, "marie@orange.fr");
    const [a, b] = await Promise.all([consommerLien(db, CLES, jeton, T0), consommerLien(db, CLES, jeton, T0)]);
    expect([a, b].filter((r) => r !== null)).toHaveLength(1);
    expect(nombreDeComptes(db)).toBe(1);
  });

  test("Marie.Dupont+a@gmail.com puis mariedupont@gmail.com mènent au même compte", async () => {
    const db = baseDeTest();
    const premier = await connecter(db, "Marie.Dupont+a@gmail.com");
    const second = await connecter(db, "mariedupont@gmail.com", apres(MINUTE));
    expect(premier.nouveau).toBe(true);
    expect(second.nouveau).toBe(false);
    expect(second.compte.id).toBe(premier.compte.id);
    expect(db.brut.query("select vu_le from comptes").get()).toEqual({ vu_le: apres(MINUTE).toISOString() });
  });

  test("jean+x@ac-nantes.fr puis jean@ac-nantes.fr : adresse voisine, pas de second compte", async () => {
    const db = baseDeTest();
    await connecter(db, "jean+x@ac-nantes.fr");
    const jeton = await jetonPour(db, "jean@ac-nantes.fr", apres(MINUTE));
    expect(await consommerLien(db, CLES, jeton, apres(MINUTE))).toEqual({ refus: "adresse-voisine" });
    expect(nombreDeComptes(db)).toBe(1);
    expect(await consommerLien(db, CLES, jeton, apres(MINUTE))).toBeNull();
  });

  test("deux liens différents pour une même adresse nouvelle, consommés ensemble : un seul compte", async () => {
    const db = baseDeTest();
    const j1 = await jetonPour(db, "marie@orange.fr");
    const j2 = await jetonPour(db, "marie@orange.fr");
    const [a, b] = await Promise.all([consommerLien(db, CLES, j1, T0), consommerLien(db, CLES, j2, T0)]);
    if (!a || !("compte" in a) || !b || !("compte" in b)) throw new Error("connexion refusée");
    expect(a.compte.id).toBe(b.compte.id);
    expect([a.nouveau, b.nouveau].sort()).toEqual([false, true]);
    expect(nombreDeComptes(db)).toBe(1);
  });

  test("académie déduite du domaine", async () => {
    const db = baseDeTest();
    expect((await connecter(db, "jean@ac-nantes.fr")).compte.academie).toBe("Nantes");
    expect((await connecter(db, "paul@orange.fr")).compte.academie).toBeNull();
  });
});

describe("sessions", () => {
  test("ouverte, retrouvée, prolongée sous 90 jours restants, null après 180 jours ou fermeture", async () => {
    const db = baseDeTest();
    const { compte } = await connecter(db, "marie@orange.fr");
    const { jeton, expire } = await ouvrirSession(db, compte.id, T0);
    expect(expire).toEqual(apres(180 * JOUR));
    expect(db.brut.query("select jeton_hache from sessions").get()).not.toEqual({ jeton_hache: jeton });

    expect(await compteDeSession(db, jeton, apres(JOUR))).toEqual({ compte, prolongee: null });
    expect(await compteDeSession(db, jeton, apres(90 * JOUR))).toEqual({ compte, prolongee: null });
    const r = await compteDeSession(db, jeton, apres(91 * JOUR));
    expect(r).toEqual({ compte, prolongee: apres(271 * JOUR) });
    expect(await compteDeSession(db, jeton, apres(181 * JOUR))).toEqual({ compte, prolongee: null });
    expect(await compteDeSession(db, jeton, apres(271 * JOUR))).toBeNull();
    expect((db.brut.query("select count(*) as n from sessions").get() as { n: number }).n).toBe(0);

    const autre = await ouvrirSession(db, compte.id, T0);
    expect(await compteDeSession(db, autre.jeton, apres(180 * JOUR))).toBeNull();

    const troisieme = await ouvrirSession(db, compte.id, T0);
    await fermerSession(db, troisieme.jeton);
    expect(await compteDeSession(db, troisieme.jeton, T0)).toBeNull();
    expect(await compteDeSession(db, "inconnu", T0)).toBeNull();
  });

  test("vu_le suit la prolongation de la session, pas une simple lecture", async () => {
    const db = baseDeTest();
    const { compte } = await connecter(db, "marie@orange.fr");
    const { jeton } = await ouvrirSession(db, compte.id, T0);
    const vuLe = () => (db.brut.query("select vu_le from comptes where id = ?").get(compte.id) as { vu_le: string }).vu_le;
    await compteDeSession(db, jeton, apres(60 * JOUR));
    expect(vuLe()).toBe(T0.toISOString());
    await compteDeSession(db, jeton, apres(91 * JOUR));
    expect(vuLe()).toBe(apres(91 * JOUR).toISOString());
    await compteDeSession(db, jeton, apres(100 * JOUR));
    expect(vuLe()).toBe(apres(91 * JOUR).toISOString());
  });
});

describe("definirProfil et adresseDuCompte", () => {
  test("élève de moins de 15 ans : refus, rien ne change", async () => {
    const db = baseDeTest();
    const { compte } = await connecter(db, "marie@orange.fr");
    expect(await definirProfil(db, compte.id, "eleve", false, false, true)).toBe("moins-de-15-ans");
    const { jeton } = await ouvrirSession(db, compte.id, T0);
    expect((await compteDeSession(db, jeton, T0))?.compte).toEqual(compte);
  });

  test("supprimerCompteSansProfil : refus des moins de 15 ans, compte et sessions effacés, un nouveau lien recrée un compte vierge", async () => {
    const db = baseDeTest();
    const { compte } = await connecter(db, "marie@orange.fr");
    await ouvrirSession(db, compte.id, T0);
    await ouvrirSession(db, compte.id, T0);
    expect(await definirProfil(db, compte.id, "eleve", false, false, true)).toBe("moins-de-15-ans");
    expect(await supprimerCompteSansProfil(db, compte.id)).toBe(true);
    expect(db.brut.query("select count(*) as n from comptes where id = ?").get(compte.id)).toEqual({ n: 0 });
    expect(db.brut.query("select count(*) as n from sessions where compte = ?").get(compte.id)).toEqual({ n: 0 });
    const r = await consommerLien(db, CLES, await jetonPour(db, "marie@orange.fr", apres(MINUTE)), apres(MINUTE));
    expect(r && "compte" in r && r.nouveau).toBe(true);
    if (!r || !("compte" in r)) throw new Error("connexion refusée");
    expect(r.compte.id).not.toBe(compte.id);
    expect(r.compte.profil).toBeNull();
  });

  test("supprimerCompteSansProfil : jamais un compte qui a un profil ou un rattachement", async () => {
    const db = baseDeTest();
    const avecProfil = (await connecter(db, "marie@orange.fr")).compte;
    await definirProfil(db, avecProfil.id, "parent", false, true, false);
    await ouvrirSession(db, avecProfil.id, T0);
    expect(await supprimerCompteSansProfil(db, avecProfil.id)).toBe(false);
    const rattache = (await connecter(db, "paul@orange.fr")).compte;
    db.brut.run(
      `insert into etablissements (uai, nom, nom_recherche, commune, dep, academie, degre, famille, secteur, internat, territoire, actif)
       values ('0440001A', 'École', 'ecole', 'Nantes', '44', 'Nantes', 'premier', 'ecole', 'public', 0, 'metropole', 1)`,
    );
    db.brut.run("insert into rattachements (compte, uai, personnel, ajoute_le) values (?, '0440001A', 0, ?)", [rattache.id, T0.toISOString()]);
    expect(await supprimerCompteSansProfil(db, rattache.id)).toBe(false);
    expect(nombreDeComptes(db)).toBe(2);
    expect(db.brut.query("select count(*) as n from sessions").get()).toEqual({ n: 1 });
  });

  test("profil enregistré avec les choix d'envoi", async () => {
    const db = baseDeTest();
    const { compte } = await connecter(db, "marie@orange.fr");
    expect(await definirProfil(db, compte.id, "eleve", true, false, true)).toBe("ok");
    const { jeton } = await ouvrirSession(db, compte.id, T0);
    expect((await compteDeSession(db, jeton, T0))?.compte).toEqual({ ...compte, profil: "eleve", relances: false, lettre: true });
  });

  test("adresse déchiffrée telle que saisie", async () => {
    const db = baseDeTest();
    const { compte } = await connecter(db, "Marie.Dupont+a@Gmail.com");
    expect(await adresseDuCompte(db, CLES, compte.id)).toBe("Marie.Dupont+a@gmail.com");
  });
});
