import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { euros } from "../shared/src/format.ts";
import { DIST_TEST, doc, page, siteTest, texte } from "./site.ts";

beforeAll(async () => {
  await siteTest();
}, 180_000);

const existe = (chemin: string) => existsSync(join(DIST_TEST, chemin));

describe("page France", () => {
  test("titre, carte à trois vues, liste des académies sans établissement", () => {
    const d = doc("france");
    const t = texte("france");
    expect(d.querySelector("h1")!.textContent!.trim()).toBe("France");
    expect(t).toContain("Part des élèves dans le privé sous contrat");
    expect(t).toContain("Écart d'IPS moyen privé − public des collèges");
    expect(d.querySelectorAll("input[name=vue-carte]")).toHaveLength(3);
    const liste = d.querySelector("#liste-territoires")!;
    expect(liste.querySelector("a[href='/academie/17/']")).not.toBeNull();
    expect(liste.querySelector("a[href^='/etablissement/']")).toBeNull();
  });

  test("les vues forment un groupe nommé (fieldset et legend)", () => {
    const fieldset = doc("france").querySelector("fieldset.vues-carte")!;
    expect(fieldset).not.toBeNull();
    expect(fieldset.querySelector("legend")!.textContent!.trim()).not.toBe("");
    expect(fieldset.querySelectorAll("input[name=vue-carte]")).toHaveLength(3);
  });

  test("CSV des académies", () => {
    const lignes = page("france/academies.csv").trim().split("\n");
    expect(lignes[0]).toBe("code;libelle;etablissements_public;etablissements_prive;eleves_public;eleves_prive;part_prive;ecart_ips_colleges;part_multiniveaux");
    expect(lignes.some((l) => l.startsWith("17;Nantes;"))).toBe(true);
  });
});

describe("page académie", () => {
  test("fil d'Ariane, départements, moyennes face à la France", () => {
    const d = doc("academie/17");
    expect(d.querySelector("h1")!.textContent!.trim()).toBe("Académie de Nantes");
    expect(d.querySelector(".crumb a[href='/france/']")).not.toBeNull();
    expect(d.querySelector("a[href='/departement/44/']")).not.toBeNull();
    const entetes = [...d.querySelectorAll("#college table.cmp thead th")].map((th) => th.textContent!.trim());
    expect(entetes.some((e) => e.startsWith("Académie"))).toBe(true);
    expect(entetes.some((e) => e.startsWith("France"))).toBe(true);
    expect(entetes.some((e) => e.startsWith("Dép."))).toBe(false);
  });

  test("CSV des départements", () => {
    const lignes = page("academie/17/departements.csv").trim().split("\n");
    expect(lignes[0]).toBe("code;libelle;etablissements_public;etablissements_prive;eleves_public;eleves_prive;part_prive;ecart_ips_colleges;part_multiniveaux");
    expect(lignes.some((l) => l.startsWith("44;Loire-Atlantique;"))).toBe(true);
  });
});

describe("page commune", () => {
  test("titre, fil d'Ariane, moyenne calculée, liste triée, carte de points", () => {
    const d = doc("commune/44109");
    expect(d.querySelector("title")!.textContent).toContain("Nantes (44)");
    for (const href of ["/france/", "/academie/17/", "/departement/44/"]) {
      expect(d.querySelector(`.crumb a[href='${href}']`)).not.toBeNull();
    }
    const t = texte("commune/44109");
    expect(t).toContain("moyenne calculée par l'observatoire · 1 collège");
    expect(t).toContain("Loire-Atlantique : 106,4"); // moyenne DEPP du département, en repère
    const noms = [...d.querySelectorAll("#liste-college tbody td:first-child")].map((td) => td.textContent!.trim());
    expect(noms.length).toBeGreaterThan(1);
    expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b, "fr")));
    expect(d.querySelector("#carte-territoire svg[role=img] circle")).not.toBeNull();
  });

  test("secteur sans établissement : l'absence est dite", () => {
    // Le libellé de la famille est celui de FAMILLES, au singulier et en minuscules.
    expect(texte("commune/44109")).toContain("Aucun lycée général et technologique privé dans la commune");
  });

  test("CSV des établissements de la commune", () => {
    const lignes = page("commune/44109/etablissements.csv").trim().split("\n");
    expect(lignes[0]).toBe("uai;nom;famille;secteur;commune;ep;eleves;eleves_par_etp_ens;eleves_par_etp_vs;part_enseignantes;ips;session_brevet;reussite_brevet;va_brevet;session_bac_gt;reussite_bac_gt;va_bac_gt;session_bac_pro;reussite_bac_pro;va_bac_pro;rentree_eleves;rentree_ips;poursuite_etudes;emploi_6_mois;va_emploi_6_mois;cumul_insertion");
    expect(lignes.some((l) => l.startsWith("0440001A;"))).toBe(true);
    expect(lignes.find((l) => l.startsWith("0440201A;"))!.split(";").slice(-6, -4)).toEqual(["2025", ""]); // maternelle : IPS non publié
    // maison familiale rurale de Nantes : famille mfr, après le second degré
    expect(lignes.find((l) => l.startsWith("0440401D;"))!.split(";")[2]).toBe("mfr");
  });

  test("commune sous le seuil : pas de page, nom sans lien dans la fiche", () => {
    expect(existe("commune/2A004/index.html")).toBe(false);
    const crumb = doc("etablissement/6200001F").querySelector(".crumb")!;
    expect(crumb.textContent).toContain("Ajaccio");
    expect(crumb.querySelector("a[href^='/commune/']")).toBeNull();
  });

  test("la fiche lie vers sa commune, son académie et la France", () => {
    const d = doc("etablissement/0440001A");
    expect(d.querySelector(".crumb a[href='/commune/44109/']")).not.toBeNull();
    expect(d.querySelector(".crumb a[href='/academie/17/']")).not.toBeNull();
    expect(d.querySelector(".crumb a[href='/france/']")).not.toBeNull();
  });

  test("Paris : une page pour la ville, aucune par arrondissement", () => {
    expect(existe("commune/75056/index.html")).toBe(true);
    expect(existe("commune/75115/index.html")).toBe(false);
    const crumb = doc("etablissement/0751501A").querySelector(".crumb")!;
    const lien = crumb.querySelector("a[href='/commune/75056/']");
    expect(lien).not.toBeNull();
    expect(lien!.textContent!.trim()).toBe("Paris");
    expect(texte("commune/75056")).toContain("Paris 15e arrondissement");
  });
});

describe("page département : puces des communes", () => {
  test("Paris : une seule puce, par code, comptant les arrondissements", () => {
    const d = doc("departement/75");
    const puces = [...d.querySelectorAll(".chips .chip")];
    expect(puces).toHaveLength(1);
    expect(puces[0]!.getAttribute("href")).toBe("/commune/75056/");
    expect(puces[0]!.textContent!.trim()).toBe("Paris · 3");
  });
});

describe("premier degré sur les territoires", () => {
  const ECOLES_OUVERTES = ["0440201A", "0440202B", "0440203C", "0440104D", "0440105E", "0440108H"];
  const bloc = (chemin: string) => doc(chemin).querySelector("#premier-degre");

  test("département : écoles, élèves, élèves par classe, IPS des écoles, hors contrat en nombre", () => {
    const b = bloc("departement/44")!;
    expect(b).not.toBeNull();
    expect(b.querySelector("h2")!.textContent!.trim()).toBe("Écoles");
    const t = b.textContent!.replace(/\s+/g, " ");
    expect(t).toContain("5 publiques");
    expect(t).toContain("1 privée s. c.");
    expect(t).toContain("Élèves par classe");
    expect(t).toContain("23,8"); // 524 élèves ÷ 22 classes
    expect(t).toContain("99,9"); // moyenne DEPP des écoles publiques du département
    expect(t).toContain("1 école");
    expect(t).toContain("non couvert par les statistiques publiques");
    expect(doc("departement/44").querySelector("nav.onglets a[href='#o-ecoles']")).not.toBeNull();
    expect(doc("departement/44").querySelector("#o-ecoles #premier-degre")).not.toBeNull();
  });

  test("département : aucune liste nominative d'écoles, renvoi au CSV du département", () => {
    const d = doc("departement/44");
    for (const uai of ECOLES_OUVERTES) expect(d.querySelector(`a[href='/etablissement/${uai}/']`)).toBeNull();
    expect(texte("departement/44")).not.toContain("École maternelle Les Lilas");
    expect(bloc("departement/44")!.querySelector("a[href='/departement/44/etablissements.csv']")).not.toBeNull();
  });

  test("évolution des écoles et des classes, fermetures par année", () => {
    const b = bloc("departement/44")!;
    const arias = [...b.querySelectorAll("svg[role=img]")].map((s) => s.getAttribute("aria-label")!);
    expect(arias.some((a) => a.startsWith("Écoles : 2014 3"))).toBe(true);
    expect(arias.some((a) => a.includes("2019 2"))).toBe(true); // fusion des Tilleuls : deux écoles fermées
    expect(arias.some((a) => a.includes("29 en 2025"))).toBe(true); // 0440105E (0 classe) hors du total
    expect(b.outerHTML).not.toMatch(/NaN/);
    const t = b.textContent!.replace(/\s+/g, " ");
    expect(t).toContain("1 école sans nombre de classes publié, non comptée");
    expect(t).toContain("la fusion de deux écoles en une compte pour deux fermetures");
  });

  test("département : communes qui ont ou ont eu une école, par lettre, noms seuls", () => {
    const liste = doc("departement/44").querySelector("#communes-ecoles")!;
    expect(liste).not.toBeNull();
    const liens = [...liste.querySelectorAll("a")];
    expect(liens.map((a) => a.getAttribute("href"))).toEqual(["/commune/44888/", "/commune/44109/", "/commune/44150/", "/commune/44903/"]);
    expect(liens.map((a) => a.textContent!.trim())).toEqual(["Les Sables", "Nantes", "Saint-Aubin", "Val-de-l'Erdre"]);
    expect([...liste.querySelectorAll("dt")].map((x) => x.textContent!.trim())).toEqual(["L", "N", "S", "V"]);
  });

  test("académie, région, France : synthèse sans liste de communes", () => {
    for (const chemin of ["academie/17", "region/52", "france"]) {
      const b = bloc(chemin)!;
      expect(b).not.toBeNull();
      expect(b.textContent).toContain("Élèves par classe");
      expect(doc(chemin).querySelector("#communes-ecoles")).toBeNull();
    }
    expect(bloc("region/52")!.textContent).toContain("moyenne calculée par l'observatoire");
  });

  test("département sans école : pas de bloc", () => {
    expect(bloc("departement/75")).toBeNull();
  });
});

describe("titre de liste d'une commune", () => {
  test("un seul établissement : forme naturelle, jamais « Les 1 »", () => {
    for (const c of ["commune/44109", "departement/44", "departement/75"]) {
      const t = texte(c);
      expect(t).not.toMatch(/Les 1 /);
    }
    const titres = ["departement/44", "departement/75", "commune/44109"].flatMap((c) => [...doc(c).querySelectorAll("h3.sous-titre")].map((h) => h.textContent!.trim()));
    expect(titres.some((t) => /^Le (collège|lycée)/.test(t))).toBe(true);
    expect(titres.some((t) => /^Les [2-9] /.test(t))).toBe(true);
  });
});

describe("évolution de l'IPS moyen", () => {
  const courbes = (chemin: string) =>
    [...doc(chemin).querySelectorAll(".card")].filter((c) => c.querySelector(".lab")?.textContent?.startsWith("Évolution de l'IPS moyen"));
  const ronds = (carte: Element, couleur: string) => [...carte.querySelectorAll("svg circle")].filter((r) => r.parentElement!.getAttribute("stroke") === couleur || r.parentElement!.getAttribute("fill") === couleur);

  test("page département : courbe de l'IPS moyen par famille, un trou pour une année sans valeur", () => {
    const [college] = courbes("departement/44");
    expect(college!.querySelector(".yr")!.textContent).toBe("2016 → 2025");
    expect(college!.querySelector("svg")!.getAttribute("aria-label")).toContain("privé sous contrat : 2016 non disponible");
    expect(college!.textContent).toContain("moyenne public · privé s. c.");
    expect(college!.textContent).not.toContain("établissement ·");
    // Le privé n'a que 4 valeurs : jamais de point à 0 pour les années manquantes.
    expect(ronds(college!, "var(--pri)")).toHaveLength(4);
    expect(college!.querySelector("svg")!.outerHTML).not.toMatch(/NaN/);
  });

  test("page commune : courbe calculée", () => {
    const [c] = courbes("commune/44109");
    expect(c).toBeDefined();
    expect(c!.textContent).toContain("○ moyenne calculée par l'observatoire");
    expect([...c!.querySelectorAll("svg circle")].some((r) => r.parentElement!.getAttribute("fill") === "var(--surface)")).toBe(true);
  });

  test("moins de deux rentrées : pas de carte", () => {
    // La famille sans historique suffisant n'affiche pas la carte : chaque carte présente au moins deux rentrées.
    for (const c of [...courbes("departement/44"), ...courbes("region/52")]) {
      const [a, b] = c.querySelector(".yr")!.textContent!.split(" → ").map(Number);
      expect(b! - a!).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("territoires en onglets", () => {
  const hrefs = (chemin: string) => [...doc(chemin).querySelectorAll("nav.onglets a")].map((a) => a.getAttribute("href"));
  /** Nombre écrit avec des espaces de groupement (« 3 690 ») ; null pour « — ». */
  const nombreDe = (t: string) => (/\d/.test(t) ? Number(t.replace(/[^\d]/g, "")) : null);

  test("département : onglets des blocs présents (fixtures : ni Résultats ni Moyens de la commune)", () => {
    expect(hrefs("departement/44")).toEqual(["#o-synthese", "#o-colleges", "#o-lycees", "#o-ecoles", "#o-mfr", "#o-cfa", "#o-transport", "#o-travaux", "#o-territoires", "#o-sources"]);
    const d = doc("departement/44");
    // chaque onglet a son panneau, la Synthèse est le panneau par défaut
    for (const h of hrefs("departement/44")) expect(d.querySelector(`${h}[data-onglet][role=tabpanel]`)).not.toBeNull();
    expect(d.querySelector("#o-synthese")!.hasAttribute("data-defaut")).toBe(true);
    // anciennes ancres : dans le panneau de leur famille ou de leur thème
    expect(d.querySelector("#o-colleges #college")).not.toBeNull();
    for (const f of ["legt", "lpo", "erea"]) expect(d.querySelector(`#o-lycees #${f}`)).not.toBeNull();
    expect(d.querySelector("#o-ecoles #premier-degre")).not.toBeNull();
    expect(d.querySelector("#o-transport #transport")).not.toBeNull();
    expect(d.querySelector("#o-travaux #travaux")).not.toBeNull();
    expect(d.querySelector("#o-territoires #communes")).not.toBeNull();
    expect(d.querySelector("#o-sources #sources")).not.toBeNull();
    // ni l'ancienne barre ni de carte hors de la Synthèse
    expect(d.querySelector(".tabs")).toBeNull();
    expect(d.querySelector("#o-synthese #carte-territoire")).not.toBeNull();
    // les chiffres forts passent avant la carte
    const kpis = d.querySelector("#o-synthese .kpis")!, carte = d.querySelector("#o-synthese #carte-territoire")!;
    expect(kpis.compareDocumentPosition(carte) & 4).toBe(4);
    expect(d.querySelector("script[src='/js/onglets.js']")).not.toBeNull();
  });

  test("département : élèves en collège et lycée = somme des cases « Élèves » des familles, familles non publiées dites", () => {
    const d = doc("departement/44");
    const familles = [...d.querySelectorAll("#o-colleges > section[id]:not([id^='heures-']), #o-lycees > section[id]:not([id^='heures-'])")];
    const eleves = familles.map((s) => nombreDe(s.querySelector(".kpis > div .v")!.textContent!));
    const somme = eleves.reduce<number>((a, n) => a + (n ?? 0), 0);
    const cas = d.querySelector("#o-synthese .eleves-second-degre")!;
    expect(cas.querySelector(".k")!.textContent).toContain("Élèves en collège et lycée");
    expect(nombreDe(cas.querySelector(".v")!.textContent!)).toBe(somme);
    expect(cas.textContent).toContain("somme des familles d'établissements");
    // l'EREA et le lycée professionnel agricole (0440301B) des fixtures n'ont pas d'effectif publié : le total le dit
    expect(eleves[familles.findIndex((s) => s.id === "erea")]).toBeNull();
    expect(cas.textContent).toContain("hors lycées professionnels, EREA (effectif non publié)");
    expect(d.querySelector("#o-synthese")!.textContent).toContain("Part du privé sous contrat");
  });

  test("département : la case IPS des collèges reprend celle de l'onglet Collèges", () => {
    const d = doc("departement/44");
    const v = (sel: string) => d.querySelector(sel)!.textContent!.replace(/\s+/g, " ").trim();
    expect(v("#o-synthese .kpis .v[style*='font-size:20px']")).toBe(v("#college .kpis .v[style*='font-size:20px']"));
  });

  test("département : la case Moyens affiche le montant du bloc Moyens des collèges", () => {
    const d = doc("departement/44");
    const montant = d.querySelector("#o-synthese .moyens-synthese .v")!.textContent!.trim();
    expect(montant).toMatch(/\d/);
    const ligne = [...d.querySelectorAll("#college .moyens-territoire tr")].find((tr) => tr.textContent!.includes("Fonctionnement hors personnel"))!;
    expect(ligne.textContent).toContain(montant);
  });

  test("académie : pas de case Moyens dans la Synthèse", () => {
    const d = doc("academie/17");
    expect(d.querySelector("#o-synthese")).not.toBeNull();
    expect(d.querySelector("#o-synthese .moyens-synthese")).toBeNull();
    expect(d.querySelector("#o-colleges #college .moyens-territoire")).not.toBeNull();
  });

  test("France : régions et académies dans l'onglet Territoires", () => {
    const d = doc("france");
    expect(d.querySelector("#o-territoires #regions")).not.toBeNull();
    expect(d.querySelector("#o-territoires #territoires")).not.toBeNull();
    expect(d.querySelector("#o-synthese .moyens-synthese")).not.toBeNull();
  });

  test("département à nuages : Résultats dans son onglet", () => {
    expect(hrefs("departement/35")).toContain("#o-resultats");
    expect(doc("departement/35").querySelector("#o-resultats #nuages")).not.toBeNull();
  });

  test("commune : moyens de la commune dans leur onglet, avant Sources ; écoles et dépense dans la Synthèse", () => {
    const d = doc("commune/44109");
    expect(d.querySelector("#moyens-commune")).not.toBeNull();
    expect(d.querySelector("#o-moyens-commune #moyens-commune")).not.toBeNull();
    expect(hrefs("commune/44109").slice(-2)).toEqual(["#o-moyens-commune", "#o-sources"]);
    expect(d.querySelector("#o-ecoles #ecoles")).not.toBeNull();
    const s = d.querySelector("#o-synthese")!;
    expect(s.querySelector(".ecoles-commune")).not.toBeNull();
    expect(s.querySelector(".moyens-synthese")).not.toBeNull();
    expect(s.querySelector(".ips-calcule")).not.toBeNull();
  });

  test("commune : case Moyens sans total, élèves à côté de chaque montant, résumé avant le bloc des moyens", () => {
    const d = doc("commune/44109");
    const s = d.querySelector("#o-synthese")!;
    const case_ = s.querySelector(".moyens-synthese")!;
    const t = case_.textContent!.replace(/\s+/g, " ");
    expect(t).toContain("Moyens de la commune pour ses écoles · exercice");
    expect(t).toContain("Écoles publiques");
    const publique = case_.querySelector(".ligne-public")!.textContent!.replace(/\s+/g, " ");
    expect(publique).toMatch(/Écoles publiques · \d[\d ,]* (?:M€|€) · \d[\d ]* élèves$/);
    expect(t).toContain("Écoles privées sous contrat");
    expect(case_.querySelector(".ligne-prive")!.textContent).toMatch(/\d+ élèves inscrits$/);
    expect(t).toContain("Ces deux montants ne se comparent pas.");
    expect(t).toContain("M€");
    expect(case_.querySelector("a[href='#o-moyens-commune']")).not.toBeNull();
    expect(s.querySelector(".eleves-ecoles")).toBeNull();
    // aucun montant égal à la somme public + versé
    const r = [...d.querySelectorAll("#resume-moyens-commune tbody tr")];
    const cellule = (debut: string) => r.find((x) => x.querySelector("th")?.textContent?.startsWith(debut))!.querySelector("td:last-child")!.firstChild!.textContent!;
    expect(cellule("Fonctionnement des écoles publiques")).toContain("M€");
    expect(t).toContain(cellule("Fonctionnement des écoles publiques").replace(/\s+/g, " ").trim());
    expect(t).toContain(euros(320_000).replace(/\s/g, " "));
    // exactement deux montants dans la case : le public et le versé, jamais leur somme
    const montants = t.match(/\d[\d ,]* (?:M€|€)/g) ?? [];
    expect(montants).toHaveLength(2);
    expect(montants[1]).toBe(euros(320_000).replace(/\s/g, " "));
    expect(r.some((x) => x.textContent!.includes("Dépenses de fonctionnement pour les écoles"))).toBe(false);
    const res = d.querySelector("#o-moyens-commune #resume-moyens-commune")!;
    expect(res).not.toBeNull();
    const ids = [...d.querySelectorAll("#o-moyens-commune section[id]")].map((x) => x.id);
    expect(ids.indexOf("resume-moyens-commune")).toBeLessThan(ids.indexOf("moyens-commune"));
    const ligne = [...res.querySelectorAll("tbody tr")].find((x) => x.querySelector("th")?.textContent?.startsWith("Versé aux écoles privées sous contrat"));
    expect(ligne).toBeDefined();
    expect(ligne!.textContent).toContain(euros(320_000));
    // une colonne par exercice, du plus ancien au plus récent, avec la rentrée des élèves
    const annees = [...res.querySelectorAll('thead th[scope="col"]')].slice(1).map((x) => x.textContent!.replace(/\s+/g, " ").trim());
    expect(annees.length).toBeGreaterThan(1);
    expect(annees.every((a) => /^\d{4} ?élèves \d{4}$/.test(a))).toBe(true);
    const ns = annees.map((a) => Number(a.slice(0, 4)));
    expect(ns).toEqual([...ns].sort((x, y) => x - y));
    expect(res.querySelector("h2")!.textContent).toBe(`En détail · exercices ${ns[0]} à ${ns.at(-1)} (élèves des rentrées ${ns[0]! - 1} à ${ns.at(-1)! - 1})`);
    for (const x of res.querySelectorAll("tbody tr")) expect(x.querySelectorAll("td").length).toBe(ns.length);
    const fonct = [...res.querySelectorAll("tbody tr")].find((x) => x.querySelector("th")?.textContent?.startsWith("Fonctionnement des écoles publiques"))!;
    expect(fonct.querySelector("td:last-child .mute")!.textContent).toMatch(/^\d[\d\s]*€ par élève$/);
  });

  test("commune au budget non publié : l'absence actuelle, ni élèves ni résumé", () => {
    const d = doc("commune/44150");
    expect(d.querySelector("#o-synthese .moyens-synthese .abs, #o-synthese .moyens-synthese")?.textContent).toContain("non publié");
    expect(d.querySelector("#o-synthese .eleves-ecoles")).toBeNull();
    expect(d.querySelector("#resume-moyens-commune")).toBeNull();
  });

  test("département : pas de case des élèves des écoles", () => {
    expect(doc("departement/44").querySelector("#o-synthese .eleves-ecoles")).toBeNull();
    expect(doc("departement/44").querySelector("#o-synthese .moyens-synthese")).not.toBeNull();
  });

  test("commune sans second degré : barre seulement à partir de trois onglets, aucun bloc perdu", () => {
    for (const c of ["44150", "44903", "44888"]) {
      const d = doc(`commune/${c}`);
      const n = hrefs(`commune/${c}`).length;
      const panneaux = d.querySelectorAll("[data-onglet]").length;
      // Fixtures : Synthèse (écoles de la commune), Écoles, Sources au moins ; la règle des trois onglets s'applique.
      expect(n >= 3 ? panneaux : 0).toBe(n);
      if (n < 3) expect(d.querySelector("nav.onglets")).toBeNull();
      expect(d.querySelector("#ecoles")).not.toBeNull();
      expect(d.querySelector("#o-synthese #carte-territoire")).toBeNull();
      expect(d.querySelector("#o-synthese .eleves-second-degre")).toBeNull();
    }
  });
});

describe("classes multiniveaux", () => {
  const encart = (chemin: string) => doc(chemin).querySelector("#multiniveaux");
  const propre = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

  test("département : part, écoles concernées, note", () => {
    const t = propre(encart("departement/44")?.textContent);
    expect(t).toContain("Classes multiniveaux");
    expect(t).toContain("26,7");
    expect(t).toContain("2 écoles sur 3");
    expect(t).toContain("Classes élémentaires seulement : la maternelle n'est publiée que d'un bloc. Rentrée 2025, seule rentrée publiée.");
  });

  test("commune : part et comparaison au département", () => {
    const t = propre(encart("commune/44109")?.textContent);
    expect(t).toContain("21,4");
    expect(t).toContain("Loire-Atlantique");
    expect(t).toContain("26,7");
  });

  test("tranche sans classe : non disponible, jamais 0 %", () => {
    const ligne = [...encart("departement/44")!.querySelectorAll("tr")].find((tr) => tr.textContent!.includes("11 et plus"))!;
    expect(ligne).toBeDefined();
    const cellules = [...ligne.querySelectorAll("td")].map((td) => propre(td.textContent));
    expect(cellules.at(-1)).not.toContain("0");
    expect(ligne.querySelector(".abs")).not.toBeNull();
  });

  test("commune sans classe élémentaire : pas d'encart", () => {
    expect(existe("commune/44888/index.html")).toBe(true);
    expect(encart("commune/44888")).toBeNull();
  });

  test("liste des académies : colonne et CSV", () => {
    const entetes = [...doc("france").querySelectorAll("#liste-territoires th")].map((th) => propre(th.textContent));
    expect(entetes.at(-1)).toBe("Classes multiniveaux");
    expect(page("france/academies.csv").split("\n")[0]!.trim().endsWith("part_multiniveaux")).toBe(true);
  });

  test("méthode : section dédiée", () => {
    expect(doc("methode").querySelector("#classes-multiniveaux")).not.toBeNull();
  });
});
