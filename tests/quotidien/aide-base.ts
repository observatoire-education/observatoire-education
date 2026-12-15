// Base de test : bun:sqlite en mémoire, toutes les migrations appliquées, mêmes formes de retour que D1.
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Base, Requete } from "@obs/quotidien/serveur/base";

export interface BaseDeTest extends Base {
  brut: Database;
}

const MIGRATIONS = join(import.meta.dir, "../../quotidien/migrations");

function requete(db: Database, sql: string, valeurs: unknown[] = []): Requete {
  return {
    bind: (...v) => requete(db, sql, v),
    all: async <T>() => ({ results: db.query(sql).all(...(valeurs as never[])) as T[] }),
    first: async <T>() => (db.query(sql).get(...(valeurs as never[])) as T | null) ?? null,
    run: async () => ({ meta: { changes: db.query(sql).run(...(valeurs as never[])).changes } }),
  };
}

export function baseDeTest(): BaseDeTest {
  const db = new Database(":memory:");
  db.exec("pragma foreign_keys = on");
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort()) db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
  return { brut: db, prepare: (sql) => requete(db, sql) };
}

// Exécute un script multi-instructions (ex. la sortie de sqlReferentiel).
export function executerScript(base: BaseDeTest, sql: string): void {
  base.brut.exec(sql);
}
