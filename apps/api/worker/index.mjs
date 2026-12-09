/**
 * Entrada do Cloudflare Worker. A API Nest/Express roda inteira dentro do Worker
 * (servidor node:http do nodejs_compat); só os drivers mudam: D1 no lugar do
 * SQLite e KV no lugar do cache em memória. Importa o JS compilado em dist/
 * porque o esbuild do wrangler não gera os metadados de decorator que o Nest usa:
 * rode npm run build antes do wrangler.
 */
import { handleAsNodeRequest } from "cloudflare:node";
import { createApp } from "../dist/bootstrap.js";
import { D1Database } from "../dist/database.d1.js";
import { KvCache } from "../dist/cache.kv.js";

// Porta interna do isolate: não abre nada para fora.
const PORT = 8787;
let ready;

export default {
  async fetch(request, env) {
    // A aplicação é montada na primeira requisição: fora dela o Worker não
    // tem acesso aos bindings, e montar no escopo global atrasaria o deploy.
    ready ??= createApp({
      database: new D1Database(env.DB),
      cache: new KvCache(env.CACHE),
    })
      .then((app) => app.listen(PORT))
      .catch((error) => {
        ready = undefined;
        throw error;
      });
    await ready;
    return handleAsNodeRequest(PORT, request);
  },
};
