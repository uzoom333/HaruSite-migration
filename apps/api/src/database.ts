/**
 * Acesso ao banco. A forma dos métodos (all/first/run) é a do Cloudflare D1.
 * Duas implementações: D1 em produção (database.d1.ts) e SQLite local em
 * desenvolvimento e testes (database.sqlite.ts). As consultas são as mesmas.
 */
export type SqlParam = string | number | null;

export abstract class Database {
  /** Várias linhas. Equivale a env.DB.prepare(sql).bind(...).all(). */
  abstract all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  /** Uma linha ou undefined. Equivale a .first(). */
  abstract first<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  /** Escrita. changes diz quantas linhas mudaram: é assim que se verifica se a regra passou. */
  abstract run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
}
