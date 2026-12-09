import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { PostalAddress } from "@haru/contracts";
import { Cache } from "./cache";

const FOUND_SECONDS = 30 * 86400;
const MISSING_SECONDS = 86400;

@Injectable()
export class PostalService {
  constructor(private readonly cache: Cache) {}
  /** Consulta endereço, não frete. Host fixo e validação impedem URLs arbitrárias. */
  async lookup(cep: string): Promise<PostalAddress> {
    if (!/^\d{8}$/.test(cep))
      throw new BadRequestException("CEP deve conter oito números");
    // CEP quase nunca muda de cidade: guarda 30 dias. Inexistente, só um dia.
    const key = `cep:${cep}`;
    const hit = await this.cache.get<PostalAddress | { missing: true }>(key);
    if (hit && "missing" in hit) throw new NotFoundException("CEP não encontrado");
    if (hit) return hit;
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error("upstream");
      const data = await response.json();
      if (data.erro) {
        await this.cache.put(key, { missing: true }, MISSING_SECONDS);
        throw new NotFoundException("CEP não encontrado");
      }
      if (typeof data.localidade !== "string" || !/^[A-Z]{2}$/.test(data.uf))
        throw new Error("invalid response");
      const address: PostalAddress = {
        cep,
        city: data.localidade,
        state: data.uf,
        shippingAvailable: false,
      };
      await this.cache.put(key, address, FOUND_SECONDS);
      return address;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException(
        "Consulta de CEP indisponível. Tente novamente.",
      );
    }
  }
}
