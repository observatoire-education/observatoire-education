// Sous-ensemble de D1Database utilisé par l'appli : un D1Database satisfait Base sans adaptateur.
export interface Requete {
  bind(...valeurs: unknown[]): Requete;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface Base {
  prepare(sql: string): Requete;
}
