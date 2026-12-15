// Worker de Quotidien. Base D1 « quotidien » (migrations dans ./migrations), créée et migrée par le porteur.
// Secrets (TURNSTILE_SECRET, CLE_CHIFFREMENT, CLE_EMPREINTE) posés hors de ce fichier par le porteur.
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "quotidien",
    compatibilityDate: "2026-12-08",
    entrypoint: "@astrojs/cloudflare/entrypoints/server",
    env: {
      DB: bindings.d1({ name: "quotidien" }),
      EMAIL: bindings.sendEmail({ allowedSenderAddresses: ["connexion@envoi.observatoireeducation.fr"] }),
      SITE_URL: bindings.text("https://quotidien.observatoireeducation.fr"),
      // Vide : connexion fermée (« La connexion ouvrira bientôt »).
      TURNSTILE_SITEKEY: bindings.text(""),
      TURNSTILE_SECRET: bindings.secret(),
      CLE_CHIFFREMENT: bindings.secret(),
      CLE_EMPREINTE: bindings.secret(),
    },
    domains: ["quotidien.observatoireeducation.fr"],
  },
});
