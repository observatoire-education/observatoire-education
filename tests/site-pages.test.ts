import { beforeAll, describe, expect, test } from "bun:test";
import type { EntreeIndex } from "@obs/shared/donnees";
import { estEcole, LIBELLES_ABSENCES, LIBELLES_BUDGET, LIBELLES_ONGLETS, LIBELLES_RESULTATS } from "@obs/shared/libelles";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COMMUNES_INDEXABLES, communeIndexable } from "../site/src/lib/indexation.ts";
import { compterFabrique } from "../site/src/lib/fabrique.ts";
import { noteCumuls } from "../site/src/lib/resultats.ts";
import { valeurTri } from "../site/src/lib/territoire.ts";
import { DIST_TEST, DONNEES_TEST, doc, fichiersDuPlan, page, planDuSite, siteTest, texte } from "./site.ts";

beforeAll(async () => {
  await siteTest();
}, 180_000);

describe("page département", () => {
  test("tri par nom, onglets par famille, hors contrat", () => {
    const d = doc("departement/44");
    const noms = [...d.querySelectorAll("#liste-college tbody td:first-child")].map((td) => td.textContent!.trim());
    expect(noms).toEqual(["Collège Jules-Verne", "Collège Saint-Exemple", "Collège Sans GPS", "Collège Simple"]);
    expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b, "fr")));
    // familles du second degré (collèges, puis lycées et EREA), puis le bloc du premier degré, chacun dans son onglet
    expect([...d.querySelectorAll("nav.onglets a")].map((a) => a.getAttribute("href")).slice(1, 4)).toEqual(["#o-colleges", "#o-lycees", "#o-ecoles"]);
    expect([...d.querySelectorAll("#o-colleges > section[id]:not([id^='heures-']), #o-lycees > section[id]:not([id^='heures-'])")].map((s) => `#${s.id}`)).toEqual(["#college", "#legt", "#lpo", "#lp", "#erea"]);
    expect(d.querySelector("#o-ecoles #premier-degre")).not.toBeNull();
    expect(texte("departement/44")).toContain("non couvert par les statistiques publiques");
  });

  test("bandeau, moyennes, vie scolaire du privé non publiée", () => {
    const t = texte("departement/44");
    expect(t).toContain("Loire-Atlantique");
    expect(t).toContain("Académie de Nantes");
    expect(t).toContain("14,8"); // moyenne publique élèves / ETP enseignant des collèges (590 / 40)
    expect(t).toContain("non publié pour le privé");
    expect(doc("departement/44").querySelector("#college svg[role=img]")).not.toBeNull();
  });

  test("liste : valeurs de tri numériques, absence dite", () => {
    const d = doc("departement/44");
    const ligne = [...d.querySelectorAll("#liste-college tbody tr")].find((tr) => tr.textContent!.includes("Saint-Exemple"))!;
    expect(ligne.getAttribute("data-s")).toBe("pri");
    const cellules = [...ligne.querySelectorAll("td")];
    expect(cellules.some((c) => c.textContent!.includes("non publié pour le privé"))).toBe(true);
    expect(cellules.find((c) => c.textContent!.trim() === "123,0")!.getAttribute("data-v")).toBe("123");
    expect(d.querySelector("#liste-college a[href='/etablissement/0440002B/']")).not.toBeNull();
  });

  test("CSV de la liste, généré au build", () => {
    const csv = page("departement/44/etablissements.csv");
    const lignes = csv.trim().split("\n");
    expect(lignes[0]).toBe("uai;nom;famille;secteur;commune;ep;eleves;eleves_par_etp_ens;eleves_par_etp_vs;part_enseignantes;ips;session_brevet;reussite_brevet;va_brevet;session_bac_gt;reussite_bac_gt;va_bac_gt;session_bac_pro;reussite_bac_pro;va_bac_pro;rentree_eleves;rentree_ips;poursuite_etudes;emploi_6_mois;va_emploi_6_mois;cumul_insertion");
    expect(lignes.find((l) => l.startsWith("0440002B"))).toContain(";non_publie_prive;");
    // Résultats du collège Saint-Exemple : brevet, session 2025, 60 % et +1 ; colonnes du bac vides.
    expect(lignes.find((l) => l.startsWith("0440002B"))!.split(";").slice(-15, -6)).toEqual(["2025", "60", "1", "", "", "", "", "", ""]);
    // rentrées des élèves et de l'IPS de chaque ligne, avant les colonnes d'insertion (écoles : 2025 et 2024)
    expect(lignes.find((l) => l.startsWith("0440202B"))!.split(";").slice(-6, -4)).toEqual(["2025", "2024"]);
    // 10 établissements actifs du second degré dans le 44 (dont 2 lycées agricoles), 3 maisons familiales rurales, 2 centres de formation d'apprentis, puis 6 écoles ouvertes
    expect(lignes).toHaveLength(1 + 10 + 3 + 2 + 6);
  });

  test("pas de page disparue dans les listes, Corse générée", () => {
    expect(page("departement/44")).not.toContain("0440099Z");
    expect(texte("departement/2A")).toContain("Collège Ajaccio");
  });

  test("fil d'Ariane, carte des établissements, puces des communes", () => {
    const d = doc("departement/44");
    expect(d.querySelector(".crumb a[href='/france/']")).not.toBeNull();
    expect(d.querySelector(".crumb a[href='/academie/17/']")).not.toBeNull();
    expect(d.querySelector("#carte-territoire svg[role=img]")).not.toBeNull();
    const nantes = d.querySelector(".chips a[href='/commune/44109/']");
    expect(nantes).not.toBeNull();
    expect(nantes!.textContent).toContain("Nantes");
  });
});

describe("accueil et recherche", () => {
  test("accueil : recherche et territoires", () => {
    const d = doc("index.html");
    expect(d.querySelector("input#q")).not.toBeNull();
    expect(d.querySelector("title")!.textContent).toBe("Observatoire citoyen de l'éducation en France");
    expect(d.querySelector("a[href='/departement/44/']")).not.toBeNull();
    const t = texte("index.html");
    expect(t).toContain("Toutes les données publiques sur l'école, rassemblées établissement par établissement.");
    expect(t).toContain("Nantes");
    expect(d.querySelector("a[href='/france/']")).not.toBeNull();
    expect(d.querySelector(".reg .aca-nom[href='/academie/17/']")!.textContent).toContain("Nantes");
    expect(t).toContain("Sans palmarès");
    expect(t).toContain("non couvert par les statistiques publiques");
  });

  test("accueil : fabrique, vitrine et comparatif", () => {
    const d = doc("index.html");
    const fabrique = compterFabrique(JSON.parse(readFileSync(join(DONNEES_TEST, "sources.json"), "utf8")));
    expect(d.querySelector(".fabrique")!.textContent!.replace(/\s+/g, " ")).toContain(`${fabrique.jeux} jeux de données publiques`);
    expect(d.querySelector(".vitrine a[href='/etablissement/0440001A/']")).not.toBeNull();
    expect(d.querySelector("a[href='/sources/#fiche']")).not.toBeNull();
    expect(texte("index.html")).toContain("l'État et les régions publient ces chiffres");
    const titres = [...d.querySelectorAll(".compare h3")].map((h) => h.textContent);
    expect(titres).toEqual(["Les portails officiels", "Les sites commerciaux", "L'observatoire"]);
    // Ordre : chiffres, puis recherche, puis bandeau de la fabrique.
    const html = page("index.html");
    const [kpis, q, fab] = [html.indexOf('class="kpis"'), html.indexOf('id="q"'), html.indexOf('class="fabrique"')];
    expect(kpis).toBeGreaterThan(-1);
    expect(kpis).toBeLessThan(q);
    expect(q).toBeLessThan(fab);
  });

  test("recherche : régions et départements servis à part, script et panneau de l'en-tête sur toutes les pages", () => {
    const { departements } = JSON.parse(page("recherche-territoires.json")) as { departements: { d: string; l: string; a: string }[] };
    expect(departements).toContainEqual(expect.objectContaining({ d: "44", l: "Loire-Atlantique" }));
    for (const chemin of ["index.html", "departement/44", "etablissement/0440001A"]) {
      const d = doc(chemin);
      expect([...d.querySelectorAll("script[src]")].map((s) => s.getAttribute("src"))).toContain("/js/recherche.js");
      expect(d.querySelector("header #q-entete")).not.toBeNull();
      expect(d.querySelector("header #res-entete")).not.toBeNull();
    }
    // Plus aucune donnée de recherche intégrée à l'accueil : tout est chargé à la première saisie.
    expect(doc("index.html").querySelector("script#departements, script#regions")).toBeNull();
  });

  test("recherche-communes.json : toutes les communes qui ont une page (second degré ou écoles), et elles seules", () => {
    const json = page("recherche-communes.json");
    const communes = JSON.parse(json) as { i: string; l: string; d: string }[];
    expect(communes).toContainEqual({ i: "44109", l: "Nantes", d: "44" });
    // communes des écoles seulement : une école ouverte (Saint-Aubin), des écoles fermées (Les Sables, Val-de-l'Erdre)
    expect(communes).toContainEqual({ i: "44150", l: "Saint-Aubin", d: "44" });
    expect(communes).toContainEqual(expect.objectContaining({ i: "44888", d: "44" }));
    expect(communes).toContainEqual({ i: "44903", l: "Val-de-l'Erdre", d: "44" });
    expect(communes.map((c) => c.i).sort()).toEqual(readdirSync(join(DIST_TEST, "commune")).sort());
    expect(json).not.toContain("2A004");
  });

  test("accueil : la liste des communes n'est plus intégrée à la page (chargée avec l'index)", () => {
    expect(doc("index.html").querySelector("script#communes")).toBeNull();
  });

  test("recherche.json : clés courtes", () => {
    const idx = JSON.parse(page("recherche.json")) as EntreeIndex[];
    expect(idx.length).toBe(52); // 24 actifs + 2 lycées agricoles + 3 MFR + 3 CFA + 3 pages du registre (dont 1 CFA) + 5 fiches historiques, et 11 écoles (dont 4 fermées)
    expect(Object.keys(idx.find((e) => e.u === "0440001A")!).sort()).toEqual(["c", "d", "f", "n", "s", "u"]);
    expect(idx.find((e) => e.u === "0440004D")).toBeUndefined();
  });

  test("écoles : dans la recherche, avec leur page et dans le plan du site", () => {
    const idx = JSON.parse(page("recherche.json")) as EntreeIndex[];
    expect(idx.filter((e) => estEcole(e.f)).length).toBe(11);
    expect(idx.find((e) => e.u === "0440202B")).toEqual({ u: "0440202B", n: "École élémentaire Jules-Ferry", c: "Nantes", d: "44", f: "elementaire", s: "public" });
    expect(page("etablissement/0440201A")).toContain("<h1>École maternelle Les Lilas</h1>");
    expect(planDuSite()).toContain("/etablissement/0440201A/");
  });

  test("accueil : le nombre d'établissements compte les écoles ouvertes", () => {
    // Écoles + collèges + lycées + EREA de la rangée de chiffres : les 34 établissements ouverts des fixtures (dont 2 lycées agricoles).
    const v = [...doc("index.html").querySelectorAll(".kpis > div")].slice(0, 4).map((x) => Number(x.querySelector(".v")!.textContent!.replace(/\s/g, "")));
    expect(v.reduce((a, b) => a + b, 0)).toBe(34);
  });
});

describe("sources, méthode, 404, sitemap", () => {
  test("sources : démonstration en tête", () => {
    const d = doc("sources");
    expect(d.querySelector("h1")!.textContent).toBe("D'où viennent les chiffres");
    expect(d.querySelector("title")!.textContent).toContain("Sources");
    expect(d.querySelector(".fabrique")).not.toBeNull();
    expect(texte("sources")).toContain("les régions Île-de-France et Bretagne");
    const fiche = JSON.parse(readFileSync(join(DONNEES_TEST, "fiches", "0440001A.json"), "utf8")) as { sources: { pageUrl: string }[] };
    const items = [...d.querySelectorAll("#fiche ol li")];
    expect(items.length).toBe(new Set(fiche.sources.map((x) => x.pageUrl)).size);
    for (const a of d.querySelectorAll("#fiche ol li a[href^='/sources/#']")) {
      const id = a.getAttribute("href")!.slice("/sources/#".length);
      expect(d.querySelector(`section[id='${id}']`) ? id : `${id} sans section`).toBe(id);
    }
    expect(doc("methode").querySelector("a[href='/sources/#fiche']")).not.toBeNull();
  });

  test("sources : chaque source, ses versions et leurs liens de téléchargement", () => {
    const d = doc("sources");
    const t = texte("sources");
    expect(t).toContain("Indices de position sociale des collèges");
    expect(d.querySelector("a[href='https://github.com/org/depot/releases/download/archives-ips_colleges-2026/ips_colleges.parquet']")).not.toBeNull();
    expect(t).toContain("Licence Ouverte");
    expect(t).toContain("ADMIN EXPRESS");
    expect(t).toContain("dernière édition disponible au 24 novembre 2026");
    expect(t).toContain("Licence Ouverte 2.0");
  });

  test("sources : données absentes, évaluations nationales par école et cartes scolaires non publiées", () => {
    const a = doc("sources").getElementById("absences")!;
    const t = a.textContent!.replace(/\s+/g, " ");
    expect(t).toContain(LIBELLES_ABSENCES.evaluations);
    // les deux départements des écoles du site d'essai (35, 44) ont leur carte scolaire
    expect(t).toContain(LIBELLES_ABSENCES.cartesToutes);
  });

  test("sources : les six exercices des balances DGFiP, chacun avec sa requête archivée", () => {
    const t = texte("sources");
    expect(t).toContain("DGFiP");
    for (const e of [2020, 2021, 2022, 2023, 2024, 2025]) {
      expect(t).toContain(`présentation croisée nature-fonction ${e}`);
    }
    const d = doc("sources");
    expect(d.querySelectorAll("section[id^='budget_'] .requete").length).toBe(6);
    expect(texte("sources")).toContain(LIBELLES_BUDGET.interface.requeteRejouee);
    expect(d.querySelector("section#budget_2025 .requete")!.textContent).toContain("where=budget_2025");
    expect(t).toContain("data.economie.gouv.fr");
  });

  test("méthode : budget des collectivités", () => {
    const d = doc("methode");
    const t = texte("methode");
    expect(d.getElementById("budget")).not.toBeNull();
    expect(t).toContain("Budget des collectivités");
    expect(t).toContain("(obnetdeb − oobdeb) − (obnetcre − oobcre)");
    for (const c of ["65511", "655111", "65512", "655112", "655122", "2042"]) expect(t).toContain(c);
    expect(t).toContain("comptes commençant par 64");
    expect(t).toContain("50 € par élève");
    expect(t).toContain("rentrée de septembre N−1");
    expect(t).toContain("enseignement agricole");
    expect(t).toContain("surestimé");
    expect(t).toContain("cités scolaires");
    expect(t).toContain("Creuse");
    expect(t).toContain("Meurthe-et-Moselle");
    expect(t).toContain("Lot-et-Garonne");
    expect(t).toContain("fonction 24");
    expect(t).toContain("Les établissements fermés qui ont une page sont comptés pour les rentrées où ils avaient des élèves");
    expect(t).not.toContain("fermés avant la mise en ligne de l'observatoire (fin 2026)");
    expect(t).toContain("EREA");
    expect(t).toContain("BTS, CPGE");
    expect(t).not.toContain("fermé depuis ne sont pas comptés");
    expect(t).toContain("aucune collectivité ne finance ces établissements dans les balances de la DGFiP");
    expect(t).toContain("collectivité non identifiée dans les balances de la DGFiP");
    expect(t).toContain("aucune contribution au privé identifiée");
    expect(t).toContain("euros courants");
    expect(t).toContain("depuis 2020");
    expect(t).toContain("fonction collèges non détaillée dans les comptes de la collectivité");
    expect(t).toContain("classé en fonctionnement hors personnel");
  });

  test("sources : les six jeux des écoles et l'absence de données sur les RASED", () => {
    const d = doc("sources");
    for (const id of ["effectifs_ecoles", "ips_ecoles_2016", "ips_ecoles", "personnels_ecoles", "classes_ecoles", "ecoles_ep"]) {
      expect(d.getElementById(id)).not.toBeNull();
    }
    expect(texte("sources")).toContain("RASED : aucune donnée ouverte");
  });

  test("méthode : IPS des écoles et écoles fermées", () => {
    const d = doc("methode");
    const t = texte("methode");
    expect(d.getElementById("ecoles-sans-ips")).not.toBeNull();
    expect(d.getElementById("successeurs-ecoles")).not.toBeNull();
    expect(t).toContain("IPS non publié pour cette école");
    expect(t).toContain("maternelle → maternelle ou primaire");
  });

  test("méthode : centres de formation d'apprentis", () => {
    const d = doc("methode");
    const perimetre = d.getElementById("perimetre")!.parentElement!.textContent!.replace(/\s+/g, " ");
    const insertion = [...d.querySelectorAll("#insertion ~ *")].map((e) => e.textContent).join(" ").replace(/\s+/g, " ");
    const t = texte("methode").replace(/\s+/g, " ");
    expect(d.querySelector("a[href$='/fr-en-inserjeunes-cfa/information/']")).not.toBeNull();
    expect(t).toContain("fr-en-inserjeunes-cfa");
    expect(perimetre).toContain("centres de formation d'apprentis (CFA)");
    expect(perimetre).toMatch(/viennent d'Inserjeunes/);
    expect(perimetre).toMatch(/département est déduit de l'UAI/);
    expect(perimetre).toMatch(/aucune adresse de CFA n'est publiée sous Licence Ouverte, hors RefEA/);
    expect(perimetre).toMatch(/moyens, voisins, nuage/);
    expect(insertion).toMatch(/taux d'un CFA portent sur les seuls apprentis/);
  });

  test("méthode : périmètre, moyennes, voisinage, absences, pages conservées", () => {
    const d = doc("methode");
    const t = texte("methode");
    for (const id of ["perimetre", "moyennes", "voisinage", "absences", "pages-conservees", "multi-sites"]) {
      expect(d.getElementById(id)).not.toBeNull();
    }
    expect(t).toContain("30 km");
    expect(t).toContain("Σ");
    expect(t).toContain("50 %");
  });

  test("méthode : contributions scolaires des communes", () => {
    const d = doc("methode");
    const ancre = d.getElementById("contributions-scolaires");
    expect(ancre).not.toBeNull();
    // Texte de la section : du titre jusqu'au prochain titre de même niveau ou supérieur.
    let t = ancre!.textContent ?? "";
    for (let n = ancre!.nextElementSibling; n && !/^H[1-3]$/.test(n.tagName); n = n.nextElementSibling) t += ` ${n.textContent}`;
    for (const c of ["6558", "74741", "74748", "020", "284", "8 %", "4,7 M€", "26,5 M€"]) expect(t).toContain(c);
  });

  test("méthode : cartes, moyennes calculées, communes", () => {
    const d = doc("methode");
    const t = texte("methode");
    for (const id of ["cartes", "moyennes-calculees", "communes"]) expect(d.getElementById(id)).not.toBeNull();
    expect(t).toContain("France et des académies portent une carte des départements à deux vues");
    expect(t).toContain("un point par établissement");
    // Vue A : élèves connus seulement, sans zéro.
    expect(t).toContain("Σ élèves privés / Σ élèves (public + privé)");
    expect(t).toContain("établissements sans élèves publiés ne sont pas comptés");
    // Vue B.
    expect(t).toContain("dep_prive − dep_public");
    expect(t).toContain("aca_prive − aca_public");
    // Moyennes calculées et contrôle.
    expect(t).toContain("moyenne calculée par l'observatoire");
    expect(t).toContain("pondérée par les élèves");
    expect(t).toContain("0,2");
    expect(t).toContain("746");
    // Communes.
    expect(t).toContain("3 établissements");
    expect(t).toContain("75056");
    expect(t).toContain("69123");
    expect(t).toContain("13055");
  });

  test("méthode : le périmètre cite Saint-Pierre-et-Miquelon dès l'introduction du paragraphe", () => {
    const t = texte("methode");
    const intro = t.slice(t.indexOf("Périmètre"), t.indexOf("Le privé hors contrat"));
    expect(intro).toContain("Saint-Pierre-et-Miquelon");
    expect(intro).toContain("Saint-Barthélemy");
    expect(intro).toContain("Saint-Martin");
    expect(intro).not.toContain("métropole et dans les départements d'outre-mer, tels");
  });

  test("pages de communes en noindex sauf les villes-centres des métropoles", () => {
    // Le build de test est en INDEXABLE: false (tout en noindex) : la règle se lit dans le gabarit et la liste.
    const territoire = readFileSync(join(import.meta.dir, "..", "site", "src", "components", "Territoire.astro"), "utf8");
    expect(territoire).toContain('indexable={niveau !== "commune" || communeIndexable(d.ref.code)}');
    for (const c of ["75056", "13055", "69123", "44109"]) expect(communeIndexable(c)).toBe(true);
    expect(communeIndexable("44150")).toBe(false);
    expect(COMMUNES_INDEXABLES.size).toBe(22);
  });

  test("404 : redirection des UAI en minuscules", () => {
    const h = page("404.html");
    expect(h).toContain("toUpperCase");
    expect(h).toContain('href="/"');
  });

  test("sitemap : pages indexables, communes des métropoles seulement, date de collecte", () => {
    const s = planDuSite();
    expect(s).toContain("/etablissement/0440001A/");
    expect(s).toContain("/departement/2A/");
    expect(s).toContain("/methode/");
    expect(s).toContain("/france/");
    expect(s).toContain("/academie/17/");
    expect(s).toContain("/commune/44109/"); // Nantes, ville-centre de métropole
    expect(s).not.toContain("/commune/2A004/");
    expect(s).not.toContain("/commune/44150/"); // commune hors métropole : noindex
    expect(s).toContain("<lastmod>2026-11-22</lastmod>");
  });

  test("sitemap : un index qui renvoie vers un fichier par type de page", () => {
    const index = page("sitemap.xml");
    expect(index).toContain("<sitemapindex");
    expect(index).not.toContain("<urlset");
    expect(fichiersDuPlan()).toEqual(["sitemap-pages.xml", "sitemap-communes.xml", "sitemap-etablissements.xml"]);
    expect(page("sitemap-pages.xml")).toContain("/departement/2A/</loc>");
    expect(page("sitemap-pages.xml")).not.toContain("/etablissement/");
    expect(page("sitemap-communes.xml")).toContain("/commune/44109/</loc>");
    expect(page("sitemap-etablissements.xml")).toContain("/etablissement/0440001A/</loc>");
    expect(page("sitemap-etablissements.xml")).not.toContain("/commune/");
  });
});

describe("boutons d'impression de la fiche", () => {
  test("Fiche A4 et Tout imprimer", () => {
    const d = doc("etablissement/0440001A");
    expect(d.getElementById("imprimer")!.textContent).toBe(LIBELLES_ONGLETS.ficheA4);
    expect(d.getElementById("imprimer-tout")).not.toBeNull();
  });
});

describe("corrections de millésime", () => {
  test("bloc Sources : « Millésime 2024-2025 corrigé par le producteur le … », deux liens", () => {
    const d = doc("etablissement/0440001A");
    const li = [...d.querySelectorAll("#sources li div")].find((x) => x.textContent!.includes("Millésime 2024-2025 corrigé"))!;
    expect(li).toBeDefined();
    expect(li.textContent).toContain("corrigé par le producteur le 22/11/2026");
    expect(li.textContent).toContain("version précédente");
    expect(li.textContent).toContain("version corrigée");
    expect(li.querySelectorAll("a[href*='/releases/download/']")).toHaveLength(2);
    expect(texte("etablissement/0440002B")).not.toContain("Millésime 2024-2025 corrigé"); // l'IPS d'une autre fiche
  });

  test("fiche : exercice de budget antérieur corrigé, sur sa propre ligne de source", () => {
    const d = doc("etablissement/0440001A");
    const div = [...d.querySelectorAll("#sources li div")].find((x) => x.textContent!.includes("Millésime 2023 corrigé"))!;
    expect(div).toBeDefined();
    expect(div.querySelectorAll("a[href*='/releases/download/']")).toHaveLength(2);
  });

  test("page département : section Sources, mention du budget corrigé et deux liens", () => {
    const li = [...doc("departement/44").querySelectorAll("section li")].find((x) => x.textContent!.includes("Millésime 2023 corrigé"))!;
    expect(li).toBeDefined();
    expect(li.textContent).toContain("Millésime 2023 corrigé par le producteur le 22/11/2026");
    expect(li.textContent).toContain("version précédente");
    expect(li.textContent).toContain("version corrigée");
    expect(li.querySelectorAll("a[href*='/releases/download/']")).toHaveLength(2);
    expect(texte("departement/75")).not.toContain("corrigé par le producteur");
  });
});

describe("fiche en onglets", () => {
  const propre = (t: string | null | undefined) => (t ?? "").replace(/[ \t\r\n\u00a0\u202f]+/g, " ").trim();
  const FICHES = ["0440001A", "0440003C"];

  test("barre d'onglets : huit onglets dans l'ordre, panneau Synthèse affiché d'emblée ; Bâtiment quand la région publie", () => {
    for (const uai of FICHES) {
      const d = doc(`etablissement/${uai}`);
      // 0440003C figure dans les jeux régionaux de test : onglet Bâtiment et travaux après Moyens
      const batiment = uai === "0440003C" ? ["#o-batiment"] : [];
      expect([...d.querySelectorAll("nav.onglets a")].map((a) => a.getAttribute("href"))).toEqual(
        ["#o-synthese", "#o-eleves", "#o-social", "#o-enseignants", "#o-resultats", "#o-moyens", ...batiment, "#o-alentours", "#o-sources"],
      );
      expect(d.querySelector("nav.toc")).toBeNull();
      expect(d.querySelector("#o-synthese")!.hasAttribute("data-defaut")).toBe(true);
      expect(d.querySelectorAll("[data-defaut]")).toHaveLength(1);
    }
  });

  test("Synthèse : case Résultats, même session, même taux et même valeur ajoutée que l'onglet Résultats", () => {
    for (const uai of FICHES) {
      const d = doc(`etablissement/${uai}`);
      const cases = [...d.querySelectorAll("#o-synthese .kpis > div")];
      const caseRes = cases.find((c) => propre(c.querySelector(".k")?.textContent).startsWith("Résultats"))!;
      expect(caseRes).toBeDefined();
      const lignes = [...caseRes.querySelectorAll(".c")].map((l) => propre(l.textContent));
      const cartes = [...d.querySelectorAll("#resultats .card.wide")];
      if (cartes.length === 0) {
        // sans résultat publié, l'absence est dite dans la case comme dans l'onglet
        expect(propre(caseRes.textContent)).toContain(LIBELLES_RESULTATS.aucun);
        expect(propre(d.querySelector("#resultats")!.textContent)).toContain(LIBELLES_RESULTATS.aucun);
        continue;
      }
      expect(lignes).toHaveLength(cartes.length);
      cartes.forEach((carte, i) => {
        const session = propre(carte.querySelector(".lab .yr")?.textContent);
        const ligne = [...carte.querySelectorAll("tbody tr")].find((tr) => propre(tr.querySelector("td")?.textContent) === LIBELLES_RESULTATS.lignes.taux_reussite)!;
        const cellules = [...ligne.querySelectorAll("td")];
        const taux = propre(cellules[1]!.textContent);
        const va = propre(cellules[2]!.textContent);
        expect(lignes[i]).toContain(session);
        expect(lignes[i]).toContain(taux);
        if (va !== "" && !va.includes(LIBELLES_RESULTATS.nonPublie)) expect(lignes[i]).toContain(va);
      });
      // aucun jugement : ni classe de couleur, ni rang
      expect(caseRes.querySelector(".bon, .mauvais, .rang")).toBeNull();
      expect(propre(caseRes.textContent)).not.toMatch(/rang|classement|meilleur/i);
    }
  });

  test("Synthèse : deux courbes, case Moyens égale à la ligne hors personnel de l'onglet Moyens", () => {
    for (const uai of FICHES) {
      const d = doc(`etablissement/${uai}`);
      expect(d.querySelectorAll("#o-synthese svg[role=img]")).toHaveLength(2);
      const caseMoyens = [...d.querySelectorAll("#o-synthese .kpis > div")].find((c) => propre(c.querySelector(".k")?.textContent).startsWith("Fonctionnement par élève"))!;
      expect(caseMoyens).toBeDefined();
      const ligne = [...d.querySelectorAll("#moyens tbody tr")].find((tr) => propre(tr.querySelector("td")?.textContent) === LIBELLES_BUDGET.postes.horsPersonnel)!;
      const montant = propre(ligne.querySelectorAll("td")[1]!.textContent);
      expect(propre(caseMoyens.querySelector(".v, .na")?.textContent)).toBe(montant);
    }
  });

  test("ancres historiques conservées dans leur onglet", () => {
    const d = doc("etablissement/0440001A");
    expect(d.querySelector("#o-alentours #pial")).not.toBeNull();
    expect(d.querySelector("#o-alentours #voisins")).not.toBeNull();
    expect(d.querySelector("#o-alentours #ecoles-secteur")).not.toBeNull();
    expect(d.querySelector("#o-enseignants #vs")).not.toBeNull();
    expect(d.querySelector("#o-enseignants #ens")).not.toBeNull();
    expect(d.querySelector("#o-eleves #eleves")).not.toBeNull();
    expect(d.querySelector("#o-social #social")).not.toBeNull();
    expect(d.querySelector("#o-resultats #resultats")).not.toBeNull();
    expect(d.querySelector("#o-moyens #moyens")).not.toBeNull();
    expect(d.querySelector("#o-sources #sources")).not.toBeNull();
    expect(d.querySelector("#o-synthese .kpis")).not.toBeNull();
    // la fiche A4 reste hors des panneaux
    expect(d.querySelector("[data-onglet] .a4, [data-onglet] #fiche-a4")).toBeNull();
    expect(d.querySelector("script[src='/js/onglets.js']")).not.toBeNull();
  });
});

describe("cases de la Synthèse cliquables", () => {
  /** Cibles des liens de la Synthèse ; chacune est un onglet de la page. */
  const cibles = (chemin: string) => {
    const d = doc(chemin);
    const panneaux = new Set([...d.querySelectorAll("[data-onglet]")].map((p) => `#${p.id}`));
    const liens = [...d.querySelectorAll("#o-synthese a.vers")].map((a) => a.getAttribute("href")!);
    for (const h of liens) expect(panneaux.has(h)).toBe(true);
    return new Set(liens);
  };

  test("fiche de collège : chaque case mène à son onglet", () => {
    const c = cibles("etablissement/0440001A");
    for (const h of ["#o-eleves", "#o-enseignants", "#o-social", "#o-resultats", "#o-moyens"]) expect(c.has(h)).toBe(true);
  });

  test("fiche d'école : élèves, composition sociale, moyens", () => {
    const c = cibles("etablissement/0440202B");
    for (const h of ["#o-eleves", "#o-social", "#o-moyens"]) expect(c.has(h)).toBe(true);
  });

  test("territoires : familles, IPS et moyens vers leur onglet", () => {
    const dep = cibles("departement/44");
    for (const h of ["#o-colleges", "#o-lycees"]) expect(dep.has(h)).toBe(true);
    expect(cibles("region/52").has("#o-lycees")).toBe(true);
    expect(cibles("france").has("#o-colleges")).toBe(true);
    expect(cibles("commune/44109").size).toBeGreaterThan(0);
  });

  test("le lien couvre toute la case, sans masquer les liens qu'elle contient", () => {
    const css = readFileSync(join(import.meta.dir, "../site/src/styles/obs.css"), "utf8");
    expect(css).toMatch(/a\.vers::after\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/);
    expect(css).toMatch(/:has\(a\.vers\)[^{]*\{[^}]*position:\s*relative/);
  });
});

describe("insertion des sortants (Inserjeunes), lycées agricoles et fiches MFR", () => {
  const NOTE = "Les taux portent sur tous les sortants de l'établissement, du CAP au BTS, cumulés sur deux années. Ils ne se comparent pas d'un établissement à l'autre sans tenir compte des formations proposées.";
  const PHRASE_AGRI = "Les effectifs, l'origine sociale des élèves, les enseignants et les moyens ne sont pas publiés pour l'enseignement agricole.";
  const occurrences = (t: string, x: string) => t.split(x).length - 1;
  const onglets = (p: string) => [...doc(p).querySelectorAll("nav.onglets a")].map((a) => a.textContent!.trim());

  test("0440006F : trois publics, valeur ajoutée signée, colonnes sans valeur masquées, note exacte", () => {
    const p = "etablissement/0440006F";
    const t = texte(p);
    for (const x of ["Insertion des sortants", "Inserjeunes (Éducation nationale), cumul 2023-2024", "Ensemble", "Élèves (voie scolaire)", "Apprentis", "+6", NOTE,
      "Valeur ajoutée : écart entre le taux d'emploi observé et le taux attendu compte tenu du profil des sortants et du territoire.",
      "Poursuite d'études", "Emploi à 6 mois", "Emploi à 12 mois", "Emploi à 18 mois"]) expect(t).toContain(x);
    expect(t).not.toContain("Emploi à 24 mois");
    const bloc = doc(p).querySelector("#insertion")!;
    expect(bloc.textContent).toContain("donnée brute");
    // taux, puis répartition : trois publics dans chaque tableau, plus la ligne des apprentis de la section apprentissage
    expect(bloc.querySelectorAll("tbody tr").length).toBe(8);
  });

  test("0440006F : répartition des sortants, pourcentages publiés par public", () => {
    const bloc = doc("etablissement/0440006F").querySelector("#insertion")!;
    const t = bloc.textContent!.replace(/\s+/g, " ");
    expect(t).toContain("Répartition des sortants");
    for (const x of ["Autres situations", "38 %", "32 %", "30 %", "42 %", "27 %", "31 %", "20 %", "57 %", "23 %"]) expect(t.replace(/[\u202f\u00a0]/g, " ")).toContain(x);
    expect(bloc.querySelectorAll("table").length).toBe(4);
  });

  test("0440103C : parts absentes dites non disponibles, jamais 0", () => {
    const bloc = doc("etablissement/0440103C").querySelector("#insertion")!;
    const lignes = [...bloc.querySelectorAll("table")].pop()!.textContent!;
    expect(lignes).toContain("non disponible");
    expect(lignes).not.toMatch(/\b0\s?%/);
  });

  test("en-tête de la source avec le ministère", () => {
    expect(doc("etablissement/0440006F").querySelector("#insertion .lab")!.textContent).toContain("Inserjeunes (Éducation nationale), cumul 2023-2024");
    expect(doc("etablissement/0440300A").querySelector("#insertion .lab")!.textContent).toContain("Inserjeunes (Agriculture), cumul 2023-2024");
  });

  test("0440103C : emploi à 6 mois secret, dit, jamais 0", () => {
    const bloc = doc("etablissement/0440103C").querySelector("#insertion")!;
    expect(bloc.textContent).toContain("non disponible"); // ligne présente, taux vide
    expect(bloc.textContent).not.toContain("non publiée pour ce cumul"); // réservé à une UAI absente du cumul
    const cellules = [...bloc.querySelectorAll("tbody td")].map((c) => c.textContent!.trim());
    expect(cellules.some((c) => /^45\s?%$/.test(c))).toBe(true);
    expect(cellules).not.toContain("0");
  });

  test("0440401D : UAI absente du dernier cumul, un seul message, aucun tableau", () => {
    const d = doc("etablissement/0440401D");
    expect(occurrences(texte("etablissement/0440401D"), "non publiée pour ce cumul")).toBe(1);
    expect(d.querySelector("#insertion table")).toBeNull();
  });

  test("0440300A : lycée agricole nommé, phrase agricole une seule fois", () => {
    const p = "etablissement/0440300A";
    const d = doc(p);
    expect(d.querySelector(".badges")!.textContent).toContain("Lycée agricole");
    expect(d.querySelector(".badges")!.textContent).not.toContain("Lycée polyvalent");
    expect(occurrences(texte(p), PHRASE_AGRI)).toBe(1);
    expect(d.querySelector("#insertion")).not.toBeNull();
    // un lycée de l'Éducation nationale n'a pas la phrase
    expect(texte("etablissement/0440006F")).not.toContain(PHRASE_AGRI);
  });

  test("0440400C : fiche réduite d'une MFR, sans onglets ni fiche A4", () => {
    const p = "etablissement/0440400C";
    const t = texte(p);
    for (const x of ["Maison familiale rurale", "privé sous contrat (Agriculture)", "Accueille : élèves, apprentis", "Réseau UNMFREO", "Insertion des sortants"]) expect(t).toContain(x);
    const d = doc(p);
    expect(d.querySelector("#insertion")).not.toBeNull();
    expect(d.querySelector("#sources li")).not.toBeNull();
    for (const o of ["Composition sociale", "Enseignants", "Moyens"]) expect(onglets(p)).not.toContain(o);
    expect(d.querySelector("nav.onglets")).toBeNull();
    expect(d.querySelector(".a4")).toBeNull();
    expect(d.querySelector("#imprimer")).toBeNull();
    expect(d.querySelector("#imprimer-tout")).toBeNull();
    expect(t).not.toContain("Fiche A4");
  });

  test("MFR : publics adultes et réseau absent ; pas de donnée d'insertion", () => {
    const t = texte("etablissement/0440401D");
    expect(t).toContain("Accueille : élèves, adultes");
    const t2 = texte("etablissement/0440404G");
    expect(t2).toContain("pas de données d'insertion publiées pour cet établissement");
  });

  test("0440404G : page présente, sans bouton de carte", () => {
    const d = doc("etablissement/0440404G");
    expect(d.querySelector("#afficher-carte")).toBeNull();
    expect(texte("etablissement/0440404G")).not.toContain("Afficher la carte");
  });

  test("0440400C : dans la recherche et dans le plan du site", () => {
    const idx = JSON.parse(page("recherche.json")) as EntreeIndex[];
    expect(idx.some((e) => e.u === "0440400C")).toBe(true);
    expect(planDuSite()).toContain("/etablissement/0440400C/");
  });

  test("description d'une MFR : accord au féminin et tutelle", () => {
    const m = page("etablissement/0440400C").match(/<meta name="description" content="([^"]*)"/)![1]!;
    expect(m).toContain("Maison familiale rurale privée sous contrat (Agriculture) à");
    expect(m).not.toMatch(/rurale privé /);
  });
});

describe("méthode de l'insertion des sortants", () => {
  test("méthode : ancre insertion, trois liens vers les jeux, périmètre des MFR, pas de moyenne", () => {
    const d = doc("methode");
    expect(d.getElementById("insertion")).not.toBeNull();
    // la méthode suit la convention des autres sections : l'ancre est sur le <h2>, la section va jusqu'au <h2> suivant
    const section: Element[] = [];
    for (let e = d.getElementById("insertion")!.nextElementSibling; e && e.tagName !== "H2"; e = e.nextElementSibling) section.push(e);
    const liens = section.flatMap((e) => [...e.querySelectorAll("a")]).map((a) => a.getAttribute("href") ?? "");
    expect(liens.some((h) => h.includes("fr-en-inserjeunes-lycee_pro/"))).toBe(true);
    expect(liens.some((h) => h.includes("fr-en-inserjeunes-lycee_pro_agri"))).toBe(true);
    expect(liens.some((h) => h.includes("enseignement-agricole.opendatasoft.com"))).toBe(true);
    const t = section.map((e) => e.textContent).join(" ").replace(/\s+/g, " ");
    expect(t).toContain("aucune moyenne");
    expect(t).toContain("2022-2023");
    expect(t).toContain("CAP au BTS");
    expect(texte("methode")).toContain("maisons familiales rurales");
  });

  test("fiche : le bloc d'insertion renvoie vers la méthode", () => {
    const a = doc("etablissement/0440103C").querySelector("#insertion a[href='/methode/#insertion']");
    expect(a).not.toBeNull();
  });
});

describe("insertion dans les listes et maisons familiales rurales sur les territoires", () => {
  const entetes = (id: string) => [...doc("departement/44").querySelectorAll(`#${id} thead th`)].map((th) => th.textContent!.trim());
  const COLONNES = ["Poursuite d'études", "Emploi à 6 mois", "VA emploi"];
  const resume = (cumul: string, source: "inserjeunes_pro" | "inserjeunes_agri" | "inserjeunes_cfa") => ({ source, cumul, poursuite: 50, emploi6: 40, vaEmploi6: 1 });

  test("département 44 : colonnes d'insertion là où une ligne en a une, pas dans les collèges", () => {
    for (const id of ["liste-lpo", "liste-legt"]) for (const c of COLONNES) expect(entetes(id)).toContain(c);
    for (const c of COLONNES) expect(entetes("liste-college")).not.toContain(c);
  });

  test("lycée sans résumé : case dite non disponible, tri en dernier (data-v vide)", () => {
    expect(valeurTri(null)).toBe("");
    const d = doc("departement/44");
    const ligne = [...d.querySelectorAll("#liste-lpo tbody tr")].find((tr) => tr.querySelector("a[href='/etablissement/0440006F/']"))!;
    const i = entetes("liste-lpo").indexOf("Poursuite d'études");
    expect(ligne.querySelectorAll("td")[i]!.getAttribute("data-v")).not.toBe("");
    // 0440103C publie la poursuite mais pas l'emploi à 6 mois : la colonne « Emploi à 6 mois » a une case vide
    const e6 = entetes("liste-lpo").indexOf("Emploi à 6 mois");
    const vides = [...d.querySelectorAll("#liste-lpo tbody tr")].filter((tr) => tr.querySelectorAll("td")[e6]!.getAttribute("data-v") === "");
    expect(vides.length).toBeGreaterThan(0);
    for (const tr of vides) expect(tr.querySelectorAll("td")[e6]!.textContent).toContain("non disponible");
  });

  test("département 44 : section des maisons familiales rurales, sans élèves ni IPS", () => {
    const d = doc("departement/44");
    const s = d.querySelector("#mfr")!;
    expect(s.querySelector("h2")!.textContent).toContain("Maisons familiales rurales");
    const uai = [...s.querySelectorAll("tbody a")].map((a) => a.getAttribute("href"));
    expect(uai.sort()).toEqual(["/etablissement/0440400C/", "/etablissement/0440401D/", "/etablissement/0440404G/"]);
    const th = [...s.querySelectorAll("thead th")].map((x) => x.textContent!.trim());
    expect(th).not.toContain("Élèves");
    expect(th).not.toContain("IPS");
    expect(texte("departement/44")).toContain("3 maisons familiales rurales");
  });

  test("région Pays de la Loire : compte seul, sans tableau de MFR", () => {
    expect(texte("region/52")).toContain("3 maisons familiales rurales");
    expect(doc("region/52").querySelector("#mfr table")).toBeNull();
  });

  test("noteCumuls : cumul toujours daté, une seule source ou des sources mêlées", () => {
    expect(noteCumuls([resume("2023-2024", "inserjeunes_pro"), null, resume("2022-2023", "inserjeunes_agri")]))
      .toBe("Cumuls différents selon la source : 2023-2024 (Éducation nationale), 2022-2023 (Agriculture).");
    expect(noteCumuls([resume("2023-2024", "inserjeunes_pro"), resume("2023-2024", "inserjeunes_agri")])).toBe("Inserjeunes, cumul 2023-2024");
    expect(noteCumuls([resume("2023-2024", "inserjeunes_pro"), null])).toBe("Inserjeunes, cumul 2023-2024");
    expect(noteCumuls([null])).toBeNull();
    expect(noteCumuls([])).toBeNull();
    // liste de CFA seuls : le cumul daté ; mêlée à d'autres sources, la note les distingue
    expect(noteCumuls([resume("2023-2024", "inserjeunes_cfa"), null, resume("2023-2024", "inserjeunes_cfa")])).toBe("Inserjeunes, cumul 2023-2024");
    expect(noteCumuls([resume("2023-2024", "inserjeunes_cfa"), resume("2022-2023", "inserjeunes_pro")]))
      .toBe("Cumuls différents selon la source : 2022-2023 (Éducation nationale), 2023-2024 (apprentissage).");
  });

  test("listes de territoire : le cumul est toujours affiché sous la liste", () => {
    const d = doc("departement/44");
    for (const id of ["liste-lpo", "liste-legt", "liste-mfr"]) {
      const notes = [...d.getElementById(id)!.closest("section")!.querySelectorAll(".src")].map((n) => n.textContent!.trim());
      expect(notes.some((n) => /^Inserjeunes, cumul 20\d\d-20\d\d$|^Cumuls différents/.test(n))).toBe(true);
    }
  });

  test("liste des MFR : public absent dit « non renseigné », sans préfixe « Accueille : »", () => {
    const d = doc("departement/44");
    const cellules = [...d.querySelectorAll("#liste-mfr tbody tr")].map((tr) => tr.querySelectorAll("td")[2]!.textContent!.trim());
    expect(cellules.length).toBe(3);
    for (const c of cellules) {
      expect(c).not.toContain("Accueille");
      expect(c.length).toBeGreaterThan(0);
    }
  });

  test("panneau des MFR d'une région : liste par département avec liens", () => {
    const p = doc("region/52").querySelector("#o-mfr")!;
    expect(p.textContent).toContain("Liste par département :");
    expect(p.querySelector("a[href='/departement/44/#o-mfr']")).not.toBeNull();
    expect(doc("france").querySelector("#o-mfr")?.textContent ?? "Liste par académie :").toContain("Liste par académie :");
  });
});

describe("centres de formation d'apprentis sur les territoires", () => {
  test("département 44 : onglet, compte, lignes avec taux, note du cumul, ni moyenne ni médiane", () => {
    const d = doc("departement/44");
    const onglet = [...d.querySelectorAll("a[href='#o-cfa']")].map((a) => a.textContent!.trim());
    expect(onglet).toContain("Centres de formation d'apprentis");
    const s = d.querySelector("#cfa")!;
    expect(s.textContent).toContain("2 centres de formation d'apprentis");
    const hrefs = [...s.querySelectorAll("tbody a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/etablissement/0442000A/");
    expect(hrefs).toContain("/etablissement/0440403F/");
    const th = [...s.querySelectorAll("thead th")].map((x) => x.textContent!.trim());
    expect(th).toEqual(expect.arrayContaining(["Établissement", "Poursuite d'études", "Emploi à 6 mois", "VA emploi"]));
    const ligne = [...s.querySelectorAll("tbody tr")].find((tr) => tr.querySelector("a[href='/etablissement/0442000A/']"))!;
    expect(ligne.textContent).not.toMatch(/\bnull\b|\bundefined\b/);
    expect(s.querySelector(".src")!.textContent!.trim()).toBe("Inserjeunes, cumul 2023-2024");
    expect(s.textContent).not.toMatch(/moyenne|médiane/i);
  });

  test("région Pays de la Loire et France : compte et liens vers les départements / académies", () => {
    const p = doc("region/52").querySelector("#o-cfa")!;
    expect(p.textContent).toMatch(/\d+ centres? de formation d'apprentis/);
    expect(p.textContent).toContain("Liste par département :");
    expect(p.querySelector("a[href='/departement/44/#o-cfa']")).not.toBeNull();
    expect(p.querySelector("table")).toBeNull();
    const f = doc("france").querySelector("#o-cfa")!;
    expect(f.textContent).toContain("Liste par académie :");
    expect(f.querySelector("a[href*='/academie/']")).not.toBeNull();
  });

  test("les liens « Liste par … » ne mènent qu'à des pages qui ont un onglet CFA", () => {
    for (const chemin of ["france", "region/52", "region/94"]) {
      const liens = [...doc(chemin).querySelectorAll("#o-cfa .mfr-enfants a")].map((a) => a.getAttribute("href")!);
      for (const href of liens) {
        const cible = href.replace(/#o-cfa$/, "").replace(/^\/|\/$/g, "");
        expect(doc(cible).querySelector("#o-cfa"), `${chemin} -> ${href}`).not.toBeNull();
      }
    }
    expect(doc("france").querySelector("#o-cfa a[href='/academie/01/#o-cfa']")).toBeNull(); // Paris : aucun CFA
    expect(doc("france").querySelector("#o-cfa a[href='/academie/17/#o-cfa']")).not.toBeNull();
  });

  test("colonne Commune : présente si une ligne a une commune, absente sinon", () => {
    const entetes = (chemin: string) => [...doc(chemin).querySelectorAll("#liste-cfa thead th")].map((th) => th.textContent!.trim());
    expect(entetes("departement/44")).toContain("Commune");
    const d2a = entetes("departement/2A");
    expect(d2a).toContain("Établissement");
    expect(d2a).not.toContain("Commune");
    expect(doc("departement/2A").querySelector("#liste-cfa tbody tr")!.querySelectorAll("td").length).toBe(d2a.length);
  });

  test("aucune page commune pour un CFA, même avec une commune renseignée", () => {
    // 0440403F (RefEA) a une commune (Nantes, 44109) : sa page commune existe pour les autres établissements, mais ne le cite pas.
    expect(page("commune/44109")).not.toContain("0440403F");
    expect(page("commune/44109")).not.toContain("/etablissement/0442000A/");
    // les pages commune générées sont exactement celles des communes d'établissements non CFA
    const communes = readdirSync(join(DIST_TEST, "commune")).sort();
    expect(communes).toEqual(["35238", "35360", "44109", "44150", "44888", "44903", "75056"]);
    for (const c of communes) expect(page(`commune/${c}`)).not.toMatch(/Centre de formation d'apprentis/);
    expect(texte("departement/44")).not.toMatch(/\bnull\b|\bundefined\b/);
  });
});
