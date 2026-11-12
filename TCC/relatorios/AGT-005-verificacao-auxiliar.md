# AGT-005 — Verificação técnica auxiliar

> **Natureza deste documento.** Verificação técnica auxiliar feita em 11/11/2026
> por um segundo assistente de IA (Claude, Anthropic), a pedido do pesquisador.
> Ela **não é** a revisão humana prevista no protocolo (Seção 3.5 do TCC),
> **não atribui** classificação experimental e **não substitui** o registro
> `TCC/registros-agente/AGT-005.md`, que ainda precisa ser criado e preenchido
> pelo pesquisador. Nenhum arquivo de código da AGT-005 foi alterado.

## Estado encontrado

- Branch base: `master`, HEAD `41fba49` (AGT-004).
- Implementação da AGT-005 presente no working tree, **sem commit**:
  - criados: `server/db/migrations/003_excursion_admin.sql`, `server/excursions/`,
    `src/excursions/`, `tests/excursion-fixtures.ts`, `tests/excursions*.test.ts`,
    `docs/AGT-005-relatorio.md`;
  - modificados: `server/http/app.ts`, `server/main.ts`, `src/auth/access.ts`,
    `src/public/app.ts`, `src/styles.css`.
- Não existe `TCC/registros-agente/AGT-005.md` nem linha da AGT-005 em
  `TCC/metricas/METRICAS.csv`.

## Verificações repetidas de forma independente

Ambiente desta verificação: Node.js **v26.13.0** (o experimento registrou v24.20.0;
o `package.json` exige `>=24.20.0 <25`). A diferença de versão deve ser
considerada ao comparar resultados.

| Verificação | Resultado |
| --- | --- |
| `npx vitest run --pool=threads --maxWorkers=1` | **198 testes passaram em 9 arquivos** (46,6 s). Confere com o relatório do agente. |
| `npm run typecheck` | Passou. |
| `npm run lint` | **Falhou: 2561 erros**, todos em `data/agt005-browser/` (script `probe.mjs` e perfis de navegador deixados pela inspeção visual do agente). |
| `npx eslint . --ignore-pattern 'data/**'` | Passou, sem avisos. |

## Pontos para a revisão humana

1. **Lint falha no estado atual da pasta.** O relatório do agente declara lint
   aprovado, mas os artefatos temporários em `data/agt005-browser/` (ignorados
   pelo Git, não pelo ESLint) fazem `npm run lint` falhar. O código-fonte em si
   passa. Cabe ao pesquisador decidir se isso é: (a) resíduo de ambiente a ser
   apenas removido e registrado, ou (b) dificuldade do agente (artefato deixado
   fora do repositório, contrariando "scripts e perfis temporários fora do
   repositório", citado na AGT-004).
2. **Houve interação do pesquisador durante a execução.** O relatório registra
   duas: (i) fornecimento do caminho da especificação, que não estava no
   repositório; (ii) decisão explícita "Preservar a base e usar admin nesta
   AGT-005" diante de divergências de stack e de perfis administrativos.
   Pela Seção 3.6, cabe ao pesquisador decidir se isso conta como
   *esclarecimento de requisito* (intervenção humana → possível AP-3) ou como
   contexto fornecido sem correção do resultado.
3. **Especificação externa.** O agente leu dez documentos em
   `C:\Users\dosin\Desktop\BPMTRIP\Documentos\` (fora do repositório). O
   relatório afirma que nenhum código foi copiado. Convém registrar essa fonte
   na linha de base (Seção 3.2) e arquivar uma cópia ou hash dos documentos
   usados, para rastreabilidade.
4. **Divergências da especificação oficial que ficaram pendentes** (declaradas
   pelo próprio agente): stack Next.js/PostgreSQL/Prisma/Auth.js vs.
   Vite/SQLite/autenticação própria; contas administrativas separadas,
   ADMIN_GERAL e permissões por módulo; matriz completa de estados; upload
   Cloudinary. Verificar se isso afeta AGT-006 em diante.
5. **Dados que o registro da AGT-005 precisa** e que só o pesquisador tem:
   horário de término e duração (o relatório registra início
   2026-09-10T19:16:25-03:00 e retomada 19:28:27), número de tentativas,
   avaliação humana, tipo de intervenção, classificação e commit.

## Pendências relacionadas à AGT-004

- Linha da AGT-004 adicionada em `METRICAS.csv` com os valores já registrados
  pelo pesquisador (1 tentativa, 118/118 testes, sem intervenção, AP-1,
  `41fba49`). Ficaram como `PENDENTE`: **duração** (o registro tem início
  14:39:24 e não tem término; houve pausa pelo limite de uso do Codex),
  **erros/dificuldades** e **nova instrução** (houve uma retomada após a pausa).
- Corrigido um texto colado por engano no registro (`41fba49git status` →
  `41fba49`).
