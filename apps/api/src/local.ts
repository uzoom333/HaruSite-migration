import { createApp } from "./bootstrap";
import { MemoryCache } from "./cache";
import { SqliteDatabase } from "./database.sqlite";

/** API com SQLite e cache em memória: npm run dev e testes. */
export async function createLocalApp() {
  const database = new SqliteDatabase();
  const app = await createApp({ database, cache: new MemoryCache() });
  // O Nest não fecha o que não criou.
  const close = app.close.bind(app);
  app.close = async () => {
    await close();
    database.close();
  };
  return app;
}
