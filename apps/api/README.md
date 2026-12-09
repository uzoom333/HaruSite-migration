# API Haru: frete (Melhor Envio)

NestJS. Em produção roda num Cloudflare Worker, com D1 como banco e Workers KV
como cache; localmente, com SQLite e cache em memória. As consultas são as mesmas
nos dois. Independente do site: o `package.json` da raiz não a conhece.

| Onde | Banco | Cache | Comando |
| --- | --- | --- | --- |
| Local, Node | SQLite (`DATABASE_FILE`) | memória | `npm run dev`, `npm test` |
| Local, Worker | D1 local (`.wrangler/`) | KV local | `npm run worker:dev` |
| Produção | D1 `haru` | KV `CACHE` | `npm run worker:deploy` |

O que fica em cada um: sacola, pedidos, estoque, tokens do Melhor Envio e
etiquetas no D1. No KV, só cache: CEP do ViaCEP (30 dias; inexistente, 1 dia) e
cotação de frete (10 min). O KV demora até um minuto para propagar uma escrita,
por isso não guarda nada de que a loja dependa.

```bash
cd apps/api
npm install
cp .env.example .env            # preencher
npm run db:migrate
npm run package:set -- escova <peso_g> <largura_cm> <altura_cm> <comprimento_cm>
npm test
npm run dev
```

No site, `NEXT_PUBLIC_API_URL=http://127.0.0.1:3001` no build ou no `npm run dev`
liga a cotação real. Sem a variável, o site usa a estimativa por zona.

## Cloudflare (primeira vez)

```bash
cd apps/api
npx wrangler login
npx wrangler d1 create haru                # copie o database_id para wrangler.jsonc
npx wrangler kv namespace create CACHE     # copie o id para wrangler.jsonc
npm run d1:migrate -- --remote
npm run package:set -- escova <peso_g> <largura_cm> <altura_cm> <comprimento_cm> --remote
npx wrangler secret put ADMIN_KEY          # repita para cada segredo abaixo
npm run worker:deploy
```

Segredos (`wrangler secret put`): `ADMIN_KEY`, `MELHOR_ENVIO_CLIENT_ID`,
`MELHOR_ENVIO_CLIENT_SECRET`, `MELHOR_ENVIO_USER_AGENT`,
`MELHOR_ENVIO_REDIRECT_URI` e os `SHIP_FROM_*`. Os não secretos ficam em `vars`
no `wrangler.jsonc`: troque `WEB_ORIGIN` pelo endereço do site. Para o
`worker:dev`, os segredos vão em `.dev.vars` (mesmo formato do `.env`, fora do git)
e o banco local se cria com `npm run d1:migrate -- --local`.

Migração nova: arquivo em `migrations/` com o próximo número. `npm run db:migrate`
aplica no SQLite local; `npm run d1:migrate -- --remote`, no D1.

Limites no Worker: o limite por IP vale por instância (é aproximado), e o
`CLIENT_IP_HEADER=cf-connecting-ip` é o que separa os visitantes. Fora do
Cloudflare deixe essa variável vazia, porque o header pode ser forjado.

## Conectar a conta

`POST /api/melhor-envio/connect` devolve a URL de autorização. Abra no navegador;
o Melhor Envio volta para `/api/melhor-envio/callback`. Os tokens ficam no banco
e são renovados sozinhos enquanto houver uso.

## Rotas

| Método | Rota | Acesso |
| --- | --- | --- |
| POST | `/api/shipping/quote` | público, 30/min por IP |
| POST | `/api/melhor-envio/connect` | administrativo |
| POST | `/api/melhor-envio/webhook` | assinatura HMAC |
| POST | `/api/shipments` | administrativo: põe no carrinho |
| POST | `/api/shipments/:ref/buy` | administrativo: **gasta saldo** |
| POST | `/api/shipments/:ref/generate`, `/print`, `/sync` | administrativo |
| GET | `/api/shipments/:ref` | administrativo |

Todo POST exige `X-Haru-Request: 1` (menos o webhook); os administrativos, também
`Authorization: Bearer $ADMIN_KEY`. Status `unknown` ou `buying` parado significa
resposta perdida: use `/sync` ou confira no painel antes de repetir.
