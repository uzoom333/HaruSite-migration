import { createHash } from "node:crypto";
import { Cache } from "./cache";

/** Só o que a API usa do binding KV. */
export interface KvBinding {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

/**
 * Workers KV. É eventualmente consistente (uma escrita leva até ~60 s para
 * aparecer em outras regiões), por isso guarda só cache, nunca estado da loja:
 * sacola, pedidos, tokens e envios ficam no D1.
 */
export class KvCache extends Cache {
  constructor(private readonly kv: KvBinding) {
    super();
  }
  // A chave do KV tem limite de 512 bytes; a da cotação inclui a lista de itens.
  private key(key: string) {
    const [prefix] = key.split(":", 1);
    return `${prefix}:${createHash("sha256").update(key).digest("hex")}`;
  }
  async get<T>(key: string): Promise<T | undefined> {
    try {
      return ((await this.kv.get(this.key(key), "json")) ?? undefined) as T | undefined;
    } catch {
      return undefined;
    }
  }
  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      // O KV não aceita expiração menor que 60 s.
      await this.kv.put(this.key(key), JSON.stringify(value), {
        expirationTtl: Math.max(60, ttlSeconds),
      });
    } catch {
      // Limite de uma escrita por segundo na mesma chave: falhar aqui não afeta a resposta.
    }
  }
}
