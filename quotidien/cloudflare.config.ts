// Worker de Quotidien. Base D1 « quotidien » (migrations dans ./migrations), créée et migrée par le porteur.
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "quotidien",
    compatibilityDate: "2026-12-08",
    entrypoint: "@astrojs/cloudflare/entrypoints/server",
    env: {
      DB: bindings.d1({ name: "quotidien" }),
    },
    domains: ["quotidien.observatoireeducation.fr"],
    observability: { enabled: true },
  },
});
