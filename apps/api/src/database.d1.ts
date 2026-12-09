import { Database, type SqlParam } from "./database";

/** Só o que a API usa do binding D1; evita depender dos tipos do Workers. */
export interface D1Binding {
  prepare(sql: string): {
    bind(...values: SqlParam[]): {
      all<T>(): Promise<{ results: T[] }>;
      first<T>(): Promise<T | null>;
      run(): Promise<{ meta: { changes: number } }>;
    };
  };
}

/** Cloudflare D1. Chave estrangeira já vem ligada; não há transação interativa. */
export class D1Database extends Database {
  constructor(private readonly db: D1Binding) {
    super();
  }
  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return (await this.db.prepare(sql).bind(...params).all<T>()).results;
  }
  async first<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    return (await this.db.prepare(sql).bind(...params).first<T>()) ?? undefined;
  }
  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const result = await this.db.prepare(sql).bind(...params).run();
    return { changes: result.meta.changes };
  }
}
