// Étape DuckDB des données figées : tables fg_* lues dans donnees-figees/ (dernier relevé de la carte), plus la
// table amiante tirée de la source collectée marseille_dta. Un dossier absent donne des tables vides typées.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "../db.ts";
import { litteral } from "../duck.ts";
import { dernierReleve, lireProvenance } from "./provenance.ts";

type Colonnes = [nom: string, type: string][];

const T = {
  fg_carte_ecoles: [["id_ville", "varchar"], ["type", "varchar"], ["nom", "varchar"], ["cp", "varchar"], ["uai", "varchar"], ["methode", "varchar"], ["verifie", "boolean"]],
  fg_carte_plan: [["id_ville", "varchar"], ["type", "varchar"], ["nom", "varchar"], ["cp", "varchar"], ["lat", "double"], ["lon", "double"],
    ["vague", "integer"], ["spem", "boolean"], ["type_gros_travaux", "varchar"], ["livraison", "integer"], ["montant_spem", "double"], ["lien_ville", "varchar"]],
  fg_carte_travaux: [["id_ville", "varchar"], ["annee", "integer"], ["categories", "varchar"], ["montant", "double"]],
  fg_audit_sites: [["equipement", "varchar"], ["site", "varchar"], ["type", "varchar"], ["nom", "varchar"], ["arrondissement", "varchar"], ["adresse", "varchar"],
    ["lat", "double"], ["lon", "double"], ["prestataire", "varchar"], ["date_visite", "varchar"], ["categorie_erp", "integer"], ["effectif", "integer"],
    ["uai", "varchar"], ["methode", "varchar"], ["verifie", "boolean"], ["statut", "varchar"], ["url_synthese", "varchar"], ["archive_synthese", "varchar"]],
  fg_audit_postes: [["equipement", "varchar"], ["code", "varchar"], ["famille", "varchar"], ["note", "double"]],
} satisfies Record<string, Colonnes>;

function table(nom: keyof typeof T, chemin: string | null): string {
  const cols: Colonnes = T[nom];
  if (chemin === null || !existsSync(chemin)) {
    return `create or replace table ${nom} (${cols.map(([c, t]) => `${c} ${t}`).join(", ")});`;
  }
  const select = cols.map(([c, t]) => `try_cast(nullif(trim(${c}), '') as ${t}) as ${c}`).join(", ");
  return `create or replace table ${nom} as select ${select} from read_csv(${litteral(chemin)}, all_varchar = true, header = true);`;
}

export function etapeFigees(dossier: string): (db: Db) => Promise<string> {
  return async (db) => {
    const carte = join(dossier, "marseille-carte-ecoles");
    const audit = join(dossier, "marseille-audit-2019");
    const releve = existsSync(join(carte, "provenance.json")) ? join(carte, "releves", dernierReleve(lireProvenance(carte)).date) : null;
    const [{ n } = { n: 0 }] = await db.sql<{ n: number }>(
      "select count(*)::integer as n from information_schema.tables where table_name = 'src_marseille_dta'");
    const amiante = n > 0
      ? `create or replace table amiante as
         select upper(trim(ETAB_CODE_UAI::varchar)) as uai, nullif(trim(ETAB_BATIMENT::varchar), '') as batiment,
           try_cast(trim(DTA_ANNEE::varchar) as integer) as annee, trim(DTA_URL::varchar) as fiche_url
         from src_marseille_dta
         where nullif(trim(ETAB_CODE_UAI::varchar), '') is not null and regexp_matches(trim(DTA_URL::varchar), '^https?://');`
      : "create or replace table amiante (uai varchar, batiment varchar, annee integer, fiche_url varchar);";
    const provenances = [["figee_marseille_carte_ecoles", carte], ["figee_marseille_audit_2019", audit]]
      .filter(([, d]) => existsSync(join(d!, "provenance.json")))
      .map(([id, d]) => {
        const p = lireProvenance(d!);
        const r = dernierReleve(p);
        const archive = r.fichiers.find((f) => f.archive)?.archive ?? null;
        return `(${[id!, p.titre, p.producteur, p.licence, p.pageUrl, p.commune, r.date, archive].map((v) => (v === null ? "null" : litteral(v))).join(", ")})`;
      });
    const provenance = provenances.length
      ? `create or replace table fg_provenance as select * from (values ${provenances.join(", ")}) t(id, titre, producteur, licence, page_url, commune, releve, archive);`
      : "create or replace table fg_provenance (id varchar, titre varchar, producteur varchar, licence varchar, page_url varchar, commune varchar, releve varchar, archive varchar);";
    return [
      table("fg_carte_ecoles", join(carte, "ecoles.csv")),
      table("fg_carte_plan", releve && join(releve, "plan.csv")),
      table("fg_carte_travaux", releve && join(releve, "travaux.csv")),
      table("fg_audit_sites", join(audit, "sites.csv")),
      table("fg_audit_postes", join(audit, "postes.csv")),
      amiante,
      provenance,
    ].join("\n");
  };
}
