// Quotidien : rendu serveur sur un Worker Cloudflare, pages qui marchent sans JavaScript.
import cloudflare from "@astrojs/cloudflare";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  adapter: cloudflare({ imageService: "passthrough" }),
  // Pas de sessions : sinon l'adaptateur ajoute un binding KV « SESSION » créé au déploiement.
  session: false,
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
