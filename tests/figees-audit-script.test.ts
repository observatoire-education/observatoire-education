import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DepotLocal } from "../pipeline/src/depot.ts";
import { lireProvenance } from "../pipeline/src/figees/provenance.ts";
import { lireReferencesVille } from "../pipeline/src/figees/rattachement.ts";
import { decrireFichier, extraireAudit, type Telechargement } from "../scripts/figees/marseille-audit-2019.ts";

const F = join(import.meta.dir, "fixtures", "figees-bruts");
const lire = (d: string, f: string) => readFileSync(join(d, f), "utf8");

describe("decrireFichier", () => {
  test("noms des deux prestataires", () => {
    expect(decrireFichier("1279_Synthese_Maternelle_Belle_De_Mai.pdf")).toEqual({ equipement: "1279", role: "synthese", prestataire: "second", type: "maternelle", nom: "Belle De Mai" });
    expect(decrireFichier("1038-Synthese-elementaire_Batarelle.pdf")).toMatchObject({ equipement: "1038", type: "elementaire", nom: "Batarelle" });
    expect(decrireFichier("rapport_synthese_1277-Ecole élémentaire-Abeilles.pdf")).toEqual({ equipement: "1277", role: "synthese", prestataire: "qualiconsult", type: "elementaire", nom: "Abeilles" });
    expect(decrireFichier("rapport_1277-Ecole élémentaire-Abeilles.pdf")).toMatchObject({ role: "rapport", prestataire: "qualiconsult" });
    expect(decrireFichier("rapport_synthese_25998-Réfectoire-Abeilles Elem.pdf")).toMatchObject({ type: "autre", nom: "Abeilles Elem" });
    expect(decrireFichier("13001_Abeilles.zip")).toEqual({ equipement: null, role: "zip", prestataire: null, type: null, nom: "Abeilles" });
  });
});

describe("extraireAudit", () => {
  /** Faux serveur de la Ville : Bonneveine est indisponible ; pdftotext renvoie les textes des fixtures. */
  const telecharger = async (url: string, dest: string): Promise<Telechargement> => {
    if (url.includes("83e92fcc")) return { statut: "indisponible", motif: "redirection vers /erreur/maintenance.php" };
    writeFileSync(dest, `contenu de ${url}`);
    return { statut: "ok" };
  };
  const pdftotext = async (chemin: string) =>
    lire(F, chemin.includes("Belle_De_Mai") ? "synthese_belle_de_mai.txt" : "synthese_abeilles.txt");

  async function lancer(sortie: string, archives: string) {
    const refs = await lireReferencesVille(join(F, "ecoles_elementaires_2024.csv"), join(F, "ecoles_maternelles_2024.csv"));
    return extraireAudit({
      index: join(F, "audit_index.csv"), cache: mkdtempSync(join(tmpdir(), "cache-")), sortie, date: "2026-12-01",
      depot: new DepotLocal(archives), referencesVille: refs, telecharger, pdftotext,
    });
  }

  test("tout ce qui répond est archivé (noms rendus uniques), les synthèses sont lues, le reste listé", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "audit-"));
    const archives = mkdtempSync(join(tmpdir(), "archives-"));
    const r = await lancer(sortie, archives);
    expect(r).toEqual({ archives: 3, indisponibles: 1, extraits: 2 });
    expect(readdirSync(join(archives, "figee-marseille-audit-2019"))).toHaveLength(3);
    expect(readdirSync(join(archives, "figee-marseille-audit-2019")).every((n) => /^[0-9a-f]{8}_/.test(n))).toBe(true);
    // Noms sans accent ni espace : GitHub renommerait sinon le fichier joint, et le lien enregistré serait mort.
    expect(readdirSync(join(archives, "figee-marseille-audit-2019")).every((n) => /^[A-Za-z0-9._-]+$/.test(n))).toBe(true);
    expect(lireProvenance(sortie).releves[0]!.fichiers.filter((f) => f.archive).every((f) => /\/[A-Za-z0-9._-]+$/.test(f.archive!))).toBe(true);

    const sites = lire(sortie, "sites.csv");
    expect(sites.split("\n")[0]).toBe("equipement,site,type,nom,arrondissement,adresse,lat,lon,prestataire,date_visite,categorie_erp,effectif,uai,methode,verifie,statut,url_synthese,archive_synthese");
    expect(sites).toContain("1277,Abeilles,elementaire,Abeilles,13001,14 rue Flegier,");
    expect(sites).toMatch(/1277,.*,qualiconsult,2019-11-18,3,265,0130672K,auto-nom,false,extrait,/);
    expect(sites).toMatch(/1279,Belle de Mai,maternelle,Belle De Mai,13003,.*,second,,,,,aucun,false,extrait,/);
    expect(sites).toMatch(/1288,Bonneveine,maternelle,Bonneveine,13008,.*,qualiconsult,,,,,aucun,false,indisponible,https:\/\/documents\.e-mrs\.fr\/83e92fcc/);

    const postes = lire(sortie, "postes.csv");
    expect(postes.split("\n")[0]).toBe("equipement,code,famille,note");
    expect(postes).toContain("1279,05B,locaux,2.9");
    expect(postes).toContain("1279,06C,equipement,\n");
    expect(postes).not.toContain("1277,");

    expect(lire(sortie, "indisponibles.csv")).toContain("13008,Bonneveine,rapport_synthese_1288-Ecole maternelle-Bonneveine.pdf,");
    const p = lireProvenance(sortie);
    expect(p.releves[0]!.fichiers).toHaveLength(4);
    expect(p.releves[0]!.fichiers.find((f) => f.nom.endsWith(".zip"))!.statut).toBe("archive");
    expect(p.dateDonnees).toBe("2019-12");
  });

  test("une synthèse citée deux fois dans l'index ne donne qu'un bâtiment", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "audit-"));
    const index = join(mkdtempSync(join(tmpdir(), "index-")), "index.csv");
    const brut = lire(F, "audit_index.csv");
    const autre = brut.split("\n").find((l) => l.includes("1279_Synthese"))!.replace("76061705-ec9a", "76061705-0000");
    writeFileSync(index, `${brut}${brut.split("\n").find((l) => l.includes("1279_Synthese"))!}\n${autre}\n`);
    const refs = await lireReferencesVille(join(F, "ecoles_elementaires_2024.csv"), join(F, "ecoles_maternelles_2024.csv"));
    await extraireAudit({
      index, cache: mkdtempSync(join(tmpdir(), "cache-")), sortie, date: "2026-12-01",
      depot: new DepotLocal(mkdtempSync(join(tmpdir(), "archives-"))), referencesVille: refs, telecharger, pdftotext,
    });
    expect(lire(sortie, "sites.csv").split("\n").filter((l) => l.startsWith("1279,"))).toHaveLength(1);
    expect(lire(sortie, "postes.csv").split("\n").filter((l) => l.startsWith("1279,05B,"))).toHaveLength(1);
  });

  test("index piégé : nom de fichier qui remonte l'arborescence ramené au cache, URL sans identifiant écartée", async () => {
    const racine = mkdtempSync(join(tmpdir(), "piege-"));
    const cache = join(racine, "cache");
    const index = join(racine, "index.csv");
    const ecrits: string[] = [];
    writeFileSync(index, [
      "SITE,ARRONDISSEMENT,COMMUNE,ADRESSE1,ADRESSE2,LONGITUDE,LATITUDE,Nom_Fichier,Taille_fichier,URL_Fichier",
      "X,13001,Marseille,,,5.38,43.30,../../evade.pdf,1 Mo,https://documents.e-mrs.fr/12345678-1234-1234-1234-123456789abc",
      "Y,13001,Marseille,,,5.38,43.30,y.pdf,1 Mo,https://ailleurs.example/sans-identifiant",
    ].join("\n"));
    const refs = await lireReferencesVille(join(F, "ecoles_elementaires_2024.csv"), join(F, "ecoles_maternelles_2024.csv"));
    const r = await extraireAudit({
      index, cache, sortie: join(racine, "sortie"), date: "2026-12-01",
      depot: new DepotLocal(join(racine, "archives")), referencesVille: refs,
      telecharger: async (url, dest) => { ecrits.push(dest); writeFileSync(dest, url); return { statut: "ok" }; },
      pdftotext,
    });
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]!.startsWith(`${cache}/`)).toBe(true);
    expect(ecrits[0]).not.toContain("..");
    expect(r).toEqual({ archives: 1, indisponibles: 1, extraits: 0 });
    expect(lireProvenance(join(racine, "sortie")).releves[0]!.fichiers.find((f) => f.nom === "y.pdf")!.motif).toContain("identifiant");
  });

  test("synthèse Qualiconsult illisible : le script continue, le bâtiment est dit indisponible", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "audit-"));
    const refs = await lireReferencesVille(join(F, "ecoles_elementaires_2024.csv"), join(F, "ecoles_maternelles_2024.csv"));
    const r = await extraireAudit({
      index: join(F, "audit_index.csv"), cache: mkdtempSync(join(tmpdir(), "cache-")), sortie, date: "2026-12-01",
      depot: new DepotLocal(mkdtempSync(join(tmpdir(), "archives-"))), referencesVille: refs, telecharger,
      pdftotext: async (chemin: string) => (chemin.includes("Belle_De_Mai") ? lire(F, "synthese_belle_de_mai.txt") : "page illisible"),
    });
    expect(r.extraits).toBe(1);
    expect(lire(sortie, "sites.csv")).toMatch(/1277,.*,qualiconsult,.*,indisponible,/);
    expect(lireProvenance(sortie).releves[0]!.fichiers.find((f) => f.nom.startsWith("rapport_synthese_1277"))!.motif).toContain("illisible");
  });

  test("relancé : rien ne change", async () => {
    const sortie = mkdtempSync(join(tmpdir(), "audit-"));
    const archives = mkdtempSync(join(tmpdir(), "archives-"));
    await lancer(sortie, archives);
    const avant = ["sites.csv", "postes.csv", "indisponibles.csv", "provenance.json", "a-relire.csv"].map((f) => lire(sortie, f));
    await lancer(sortie, archives);
    expect(["sites.csv", "postes.csv", "indisponibles.csv", "provenance.json", "a-relire.csv"].map((f) => lire(sortie, f))).toEqual(avant);
  });
});
