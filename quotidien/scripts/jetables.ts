// Copie dans le dépôt la liste des messageries jetables (CC0) : quotidien/src/comptes/domaines-jetables.ts.
// À lancer depuis la racine : `bun run quotidien:jetables`. Jamais téléchargée à l'exécution du site.
import { writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf";
const SORTIE = "quotidien/src/comptes/domaines-jetables.ts";
const MINIMUM = 1000;

const reponse = await fetch(SOURCE);
if (!reponse.ok) throw new Error(`Téléchargement impossible : ${reponse.status}`);
const domaines = [
  ...new Set(
    (await reponse.text())
      .split("\n")
      .map((ligne) => ligne.trim().toLowerCase())
      .filter((ligne) => ligne !== "" && !ligne.startsWith("#")),
  ),
].sort();
if (domaines.length < MINIMUM) throw new Error(`Seulement ${domaines.length} domaines (minimum ${MINIMUM}) : liste partielle ?`);

const date = new Date().toISOString().slice(0, 10);
const corps = [
  "// Fichier généré par quotidien/scripts/jetables.ts : ne pas modifier à la main.",
  `// Source : ${SOURCE}`,
  "// Dépôt : disposable-email-domains/disposable-email-domains, licence CC0 (domaine public).",
  `// Copiée le ${date} ; ${domaines.length} domaines.`,
  "export const DOMAINES_JETABLES: ReadonlySet<string> = new Set([",
  ...domaines.map((d) => `  ${JSON.stringify(d)},`),
  "]);",
  "",
].join("\n");
await writeFile(SORTIE, corps);
console.log(`${domaines.length} domaines écrits dans ${SORTIE}`);
