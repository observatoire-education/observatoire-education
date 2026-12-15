// Base de test : bun:sqlite en mémoire, schéma du socle appliqué, mêmes formes de retour que D1.
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Base, Requete } from "@obs/quotidien/serveur/base";

export interface BaseDeTest extends Base {
  brut: Database;
}

const SCHEMA = join(import.meta.dir, "../../quotidien/migrations/0001_socle.sql");

function requete(db: Database, sql: string, valeurs: unknown[] = []): Requete {
  return {
    bind: (...v) => requete(db, sql, v),
    all: async <T>() => ({ results: db.query(sql).all(...(valeurs as never[])) as T[] }),
    first: async <T>() => (db.query(sql).get(...(valeurs as never[])) as T | null) ?? null,
    run: async () => db.query(sql).run(...(valeurs as never[])),
  };
}

export function baseDeTest(): BaseDeTest {
  const db = new Database(":memory:");
  db.exec("pragma foreign_keys = on");
  db.exec(readFileSync(SCHEMA, "utf8"));
  return { brut: db, prepare: (sql) => requete(db, sql) };
}

// Exécute un script multi-instructions (ex. la sortie de sqlReferentiel).
export function executerScript(base: BaseDeTest, sql: string): void {
  base.brut.exec(sql);
}
