// Décisions des pages de connexion et de compte : textes, adresses de redirection, lien envoyé, ouverture.
import { describe, expect, test } from "bun:test";
import type { Compte } from "@obs/quotidien/comptes/depot-comptes";
import {
  adresseApresAction,
  adresseApresConnexion,
  connexionOuverte,
  dateEnLettres,
  lienConnexion,
  lireChoixProfil,
  messageResultat,
  redirection,
  resultatAjout,
} from "@obs/quotidien/comptes/presentation-compte";

describe("messageResultat", () => {
  test("plein", () => {
    expect(messageResultat("plein", null)).toBe(
      "Vous avez déjà 5 écoles ou établissements. Retirez-en un pour en ajouter un autre.",
    );
  });
  test("trop-tot avec sa date", () => {
    expect(messageResultat("trop-tot", "2027-12-20")).toBe(
      "Vous avez déjà retiré un établissement cette année. Prochain retrait possible le 20 décembre 2027.",
    );
  });
  test("trop-tot sans date lisible : la première phrase seule", () => {
    expect(messageResultat("trop-tot", "20/12/2027")).toBe("Vous avez déjà retiré un établissement cette année.");
    expect(messageResultat("trop-tot", null)).toBe("Vous avez déjà retiré un établissement cette année.");
  });
  test("personnel-refuse", () => {
    expect(messageResultat("personnel-refuse", null)).toBe(
      "Le statut de personnel vaut pour 2 établissements au plus, dans l'académie de votre adresse.",
    );
  });
  test("les autres résultats connus ont un texte", () => {
    for (const r of ["deja", "inconnu", "preferences"]) expect(messageResultat(r, null)).toBeString();
  });
  test("ajouté, retiré, absent", () => {
    expect(messageResultat("ajoute", null)).toBe("Établissement ajouté.");
    expect(messageResultat("retire", null)).toBe("Établissement retiré.");
    expect(messageResultat("absent", null)).toBe("Cet établissement ne fait pas partie de vos établissements.");
    expect(messageResultat("ok", null)).toBeNull();
  });
  test("valeur inconnue ou absente : null", () => {
    expect(messageResultat("n-importe-quoi", null)).toBeNull();
    expect(messageResultat(null, null)).toBeNull();
    expect(messageResultat("toString", null)).toBeNull();
  });
});

describe("ajout depuis la fiche par un compte qui aurait pu se dire personnel", () => {
  test("le message invite à retirer puis rajouter en cochant « J'y travaille »", () => {
    expect(messageResultat("ajoute-personnel-possible", null)).toBe(
      "Établissement ajouté. Si vous travaillez dans cet établissement, retirez-le dans les 24 heures puis ajoutez-le depuis cette page en cochant « J'y travaille ».",
    );
  });
  test("resultatAjout : ce code seulement pour un ajout réussi qui aurait pu être marqué personnel", () => {
    expect(resultatAjout("ok", true)).toBe("ajoute-personnel-possible");
    expect(resultatAjout("ok", false)).toBe("ajoute");
    expect(resultatAjout("deja", true)).toBe("deja");
    expect(resultatAjout("plein", true)).toBe("plein");
    expect(adresseApresAction(resultatAjout("ok", true))).toBe("/compte/?r=ajoute-personnel-possible");
  });
});

describe("dateEnLettres", () => {
  test("jour en lettres, sans décalage de fuseau", () => {
    expect(dateEnLettres("2027-12-20")).toBe("20 décembre 2027");
    expect(dateEnLettres("2027-01-01")).toBe("1 janvier 2027");
    expect(dateEnLettres("2027-07-31")).toBe("31 juillet 2027");
  });
  test("forme invalide : null", () => {
    expect(dateEnLettres("2027-13-01")).toBeNull();
    expect(dateEnLettres("demain")).toBeNull();
  });
});

describe("adresseApresAction", () => {
  test("résultat simple", () => {
    expect(adresseApresAction("ajoute")).toBe("/compte/?r=ajoute");
    expect(adresseApresAction({ resultat: "absent" })).toBe("/compte/?r=absent");
    expect(adresseApresAction("plein")).toBe("/compte/?r=plein");
  });
  test("trop-tot porte la date", () => {
    expect(adresseApresAction({ resultat: "trop-tot", possibleLe: "2027-12-20" })).toBe("/compte/?r=trop-tot&le=2027-12-20");
  });
});

describe("lienConnexion", () => {
  test("sans retour : seul le jeton", () => {
    expect(lienConnexion("https://q.exemple.fr", "abc_-1", null)).toBe("https://q.exemple.fr/connexion/verifier/?j=abc_-1");
  });
  test("avec retour : encodé", () => {
    expect(lienConnexion("https://q.exemple.fr/", "abc", "/e/0440001A/?x=1&y=2")).toBe(
      "https://q.exemple.fr/connexion/verifier/?j=abc&r=%2Fe%2F0440001A%2F%3Fx%3D1%26y%3D2",
    );
  });
});

const COMPTE: Compte = { id: "c", academie: null, profil: "parent", relances: true, lettre: false };

describe("adresseApresConnexion", () => {
  test("sans profil : la page de bienvenue, qui garde le retour", () => {
    expect(adresseApresConnexion({ ...COMPTE, profil: null }, "/e/0440001A/")).toBe("/bienvenue/?retour=%2Fe%2F0440001A%2F");
    expect(adresseApresConnexion({ ...COMPTE, profil: null }, null)).toBe("/bienvenue/?retour=%2Fcompte%2F");
  });
  test("avec profil : le retour s'il est local, sinon /compte/", () => {
    expect(adresseApresConnexion(COMPTE, "/e/0440001A/")).toBe("/e/0440001A/");
    expect(adresseApresConnexion(COMPTE, "//exemple.org/")).toBe("/compte/");
    expect(adresseApresConnexion(COMPTE, null)).toBe("/compte/");
  });
});

describe("connexionOuverte", () => {
  const ENV = { TURNSTILE_SITEKEY: "1x00000000000000000000AA", TURNSTILE_SECRET: "s", CLE_CHIFFREMENT: "a", CLE_EMPREINTE: "b" };
  test("sitekey et clés présentes", () => expect(connexionOuverte(ENV)).toBe(true));
  test("sitekey vide : fermée", () => expect(connexionOuverte({ ...ENV, TURNSTILE_SITEKEY: "" })).toBe(false));
  test("clé absente : fermée", () => expect(connexionOuverte({ ...ENV, CLE_EMPREINTE: undefined })).toBe(false));
  test("secret Turnstile absent : fermée", () => expect(connexionOuverte({ ...ENV, TURNSTILE_SECRET: "" })).toBe(false));
});

describe("lireChoixProfil", () => {
  const form = (champs: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(champs)) f.set(k, v);
    return f;
  };
  test("cases cochées et décochées", () => {
    expect(lireChoixProfil(form({ profil: "eleve", quinze: "oui", relances: "oui" }))).toEqual({
      profil: "eleve", quinzeAnsOuPlus: true, relances: true, lettre: false,
    });
    expect(lireChoixProfil(form({ profil: "parent", lettre: "oui" }))).toEqual({
      profil: "parent", quinzeAnsOuPlus: false, relances: false, lettre: true,
    });
  });
  test("profil absent ou inconnu : null", () => {
    expect(lireChoixProfil(form({}))).toBeNull();
    expect(lireChoixProfil(form({ profil: "directeur" }))).toBeNull();
  });
});

describe("redirection", () => {
  test("303, jamais en cache", () => {
    const r = redirection("/compte/");
    expect(r.status).toBe(303);
    expect(r.headers.get("Location")).toBe("/compte/");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
