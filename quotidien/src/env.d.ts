/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Compte de la session en cours, placé par `src/middleware.ts` ; `null` sans session valide. */
    compte: import("./comptes/depot-comptes").Compte | null;
  }
}
