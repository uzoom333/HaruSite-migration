import { DatabaseSync } from "node:sqlite";
import * as path from "node:path";
import { Database, type SqlParam } from "./database";

/**
 * SQLite local, para desenvolvimento e testes. Em produção a API usa o D1
 * (database.d1.ts); este arquivo não entra no bundle do Worker.
 * node:sqlite é síncrono: os métodos só embrulham o resultado em Promise.
 */

// DATABASE_FILE é relativo à raiz do repositório. A API executa com o diretório
// de trabalho em apps/api, então abrir o caminho direto criaria um banco vazio
// paralelo em apps/api/.local/ — e a migração pareceria não ter rodado.
// Este arquivo compila para apps/api/dist/, à mesma profundidade de apps/api/scripts/.
const ROOT = path.resolve(__dirname, "../../..");

export class SqliteDatabase extends Database {
  private readonly db: DatabaseSync;

  constructor(file = process.env.DATABASE_FILE) {
    super();
    if (!file) throw new Error("DATABASE_FILE não configurada");
    this.db = new DatabaseSync(path.resolve(ROOT, file));
    // O SQLite ignora chave estrangeira por padrão; o D1 já valida. Ligar aqui
    // mantém o mesmo comportamento nos dois ambientes.
    this.db.exec("PRAGMA foreign_keys = ON");
    // WAL permite ler enquanto se escreve, em vez de a escrita bloquear as leituras.
    this.db.exec("PRAGMA journal_mode = WAL");
    // Com WAL ainda existe um único escritor: esperar é melhor do que
    // devolver erro ao primeiro conflito de escrita simultânea.
    this.db.exec("PRAGMA busy_timeout = 5000");
  }

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }
  async first<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }
  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    // Em execução o driver já devolve number, mas o tipo declarado é number|bigint.
    return { changes: Number(this.db.prepare(sql).run(...params).changes) };
  }
  close() {
    this.db.close();
  }
}
