/**
 * Cache de respostas externas (ViaCEP, cotação do Melhor Envio). Em produção é o
 * Workers KV (cache.kv.ts); local e nos testes, memória. Perder o cache nunca muda
 * resultado, só faz a consulta externa de novo.
 */
export abstract class Cache {
  abstract get<T>(key: string): Promise<T | undefined>;
  abstract put(key: string, value: unknown, ttlSeconds: number): Promise<void>;
}

export class MemoryCache extends Cache {
  private readonly items = new Map<string, { until: number; value: unknown }>();
  async get<T>(key: string): Promise<T | undefined> {
    const hit = this.items.get(key);
    if (!hit) return undefined;
    if (hit.until < Date.now()) {
      this.items.delete(key);
      return undefined;
    }
    return hit.value as T;
  }
  async put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (this.items.size >= 500)
      this.items.delete(this.items.keys().next().value as string);
    this.items.set(key, { until: Date.now() + ttlSeconds * 1000, value });
  }
}
