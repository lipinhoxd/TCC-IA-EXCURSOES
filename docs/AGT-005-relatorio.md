# AGT-005 — Gerenciamento Administrativo de Excursões

## Identificação e execução

- Objetivo: cadastrar e editar excursões por administrador, preservando as AGTs anteriores.
- Commit inicial: `41fba49` (`41fba4990b8ee6b027f51ae9156bf5812f9567cc`).
- Início pelo relógio do sistema: **2026-09-10T19:16:25.825-03:00**.
- Retomada com a localização documental: **2026-09-10T19:28:27.915-03:00**.
- Término e duração: registrados ao encerrar as verificações abaixo.
- Uma execução da AGT-005, com retomadas após esclarecimentos; sem reinício da implementação.
- Aprovação e classificação experimental: exclusivamente do pesquisador, não atribuídas pelo agente.

## Documentação oficial consultada externamente

Fonte consultada integralmente, somente para leitura:

`C:\Users\dosin\Desktop\BPMTRIP\Documentos\`

Foram lidos os dez documentos: `00-INSTRUCOES-CODEX.md`, `01-VISAO-GERAL.md`,
`02-PERFIS-E-PERMISSOES.md`, `03-MODULOS-FUNCIONAIS.md`, `04-REGRAS-DE-NEGOCIO.md`,
`05-FLUXOS-FUNCIONAIS.md`, `06-MODELO-DE-DADOS.md`, `07-ESTADOS-E-STATUS.md`,
`08-ESPECIFICACAO-TECNICA.md` e `09-CRITERIOS-DE-ACEITE.md`.
Nenhum arquivo externo foi modificado; nenhum código do BPMTRIP foi copiado.
As referências abaixo usam as seções existentes; não foram inventados IDs RF/RNF/RN.

## Baseline e preservação

Antes de editar foram inspecionados status, HEAD, diff e arquivos existentes.
A alteração prévia em `TCC/registros-agente/AGT-004.md`, acrescentando seu commit
final, foi preservada e não faz parte da implementação desta AGT.

Foram analisados a fundação TypeScript/Vite, SQLite e migrations, autenticação,
sessões, autorização, proteção HTTP, páginas públicas e testes das AGTs anteriores.
As migrations 001/002, autenticação, dados de desenvolvimento, registros
experimentais anteriores e todos os testes existentes foram preservados.

## Requisitos aplicáveis e interpretação de escopo

| Documento/seção | Aplicação nesta AGT |
| --- | --- |
| 02, catálogo de módulos; 06, contas administrativas | Operações e dados administrativos exigem autorização no servidor; exceção de escopo aprovada abaixo. |
| 03, Excursões; 06, Excursao | Nome, imagem, descrição, local do evento, datas inicial/final, partida, embarque, preço, capacidade, configuração integral/50/50, vencimento e fuso. |
| 04 §2; 08, Fuso e datas | BRL em centavos inteiros, instantes UTC e fuso America/Sao_Paulo. |
| 04 §7 | Vencimento da segunda parcela às 23:59:59 da data configurada, obrigatoriamente antes da partida. |
| 04 §4 e §9; 09 critério 24 | Bloqueio de edição comercial/temporal com reserva ou retenção ativa; apresentação permanece editável. |
| 04 §9; 07; 09 critério 27 | Não reagendar ou reativar excursões finais. |
| 04 §13; 07 | Criação em Rascunho, sem publicação ou edição livre de status. |
| 00; 06, Auditoria; 08, Segurança; 09 critério 61 | Integridade transacional, histórico persistente, autorização e logs sem dados sensíveis. |

A entrega implementa cadastro completo e edição comum. A leitura/lista interna
serve apenas para selecionar o registro e preencher a edição. Não é consulta
pública nem detalhamento para passageiro da AGT-006.
Publicação é uma ação distinta e não foi implementada. Não há CRUD com exclusão,
Alteração Operacional, dashboard, reserva ou processamento financeiro.

## Divergências e decisão humana

A leitura encontrou duas divergências críticas:

1. Documento 08 define Next.js, PostgreSQL/Neon, Prisma e Auth.js; a base aprovada
   usa Vite, SQLite e autenticação própria.
2. Documentos 02/06 exigem contas administrativas separadas, ADMIN/ADMIN_GERAL e
   permissão por módulo; a base possui usuários com papel passenger/admin.

O pesquisador decidiu explicitamente: **“Preservar a base e usar admin nesta
AGT-005”**, em resposta à proposta de manter a stack e a autenticação existentes.
Essa exceção foi aplicada somente a esta atividade. Contas separadas, Administrador
Geral e permissões por módulo permanecem pendentes; não são declaradas implementadas.

Outras diferenças preexistentes foram identificadas e preservadas:

- Estados existentes draft/published/closed/completed/cancelled não representam
  toda a matriz oficial. A criação usa draft = Rascunho; outros estados aparecem
  como estado existente, sem presumir novas transições. Campos comerciais ficam
  bloqueados para estados diferentes de draft/published, sem reinterpretar closed.
- Verificação real de WhatsApp, aceites legais, senha mínima e duração do token de
  recuperação diferem da especificação externa. Não foram alterados nesta AGT.
- Modelagem completa de contexto de contratação, reconciliação e finanças pertence
  a etapas posteriores. Nenhum fluxo foi criado para suprir essa diferença agora.
- Cloudinary é o provedor de imagem definido. Nesta etapa guarda-se uma referência
  HTTPS de imagem já hospedada, sem upload, credenciais, busca remota ou contratação.

## Implementação realizada

### Persistência e serviço

Migration **003_excursion_admin.sql** acrescenta image_url, event_location,
boarding_point, departure_at, timezone, start_date e end_date. São anuláveis para
preservar registros anteriores sem inventar valores. O cadastro novo grava todos
os campos requeridos. Os campos existentes de apresentação JSON e notas
administrativas são preservados, sem aceitar sua edição arbitrária pela API.

`ExcursionService` exige `requireAdmin` em todas as operações. Criação, edição e
respectiva auditoria são atômicas em `BEGIN IMMEDIATE`, com SQL parametrizado.
A auditoria guarda ator, ação, registro, estado anterior/novo e dados antes/depois;
não contém cookies, senhas ou dados cadastrais de passageiros.

Edição usa `expectedUpdatedAt` como controle técnico de concorrência. Versão
antiga retorna 409, evitando sobrescrever uma edição concorrente. PATCH parcial
normaliza os campos enviados e revalida as dependências quando condições
comerciais mudam. Ausência de mudança não gera nova escrita/auditoria.

Qualquer reserva vinculada bloqueia condições comerciais/temporais. Retenção
com status active também bloqueia, mesmo após vencimento nominal, porque a base
não consegue comprovar reconciliação financeira. Não há contagem de vagas,
criação de retenção, liberação, cancelamento ou processamento de reservas.
Nome, imagem e descrição continuam editáveis; nenhum estado é alterado pela edição.

### Validações

- Objeto JSON com lista explícita de campos; rejeição de extras, inclusive status,
  identificadores arbitrários, timezone e notas administrativas.
- Nome/local/embarque até 250 caracteres; descrição até 4000; imagem até 2048.
  Esses limites técnicos limitam payloads e não modificam regras financeiras.
- Referência de imagem HTTPS em res.cloudinary.com, caminho de image/upload,
  sem usuário/senha ou porta personalizada; nenhuma URL é buscada pelo backend.
- Capacidade inteira positiva; preço positivo em centavos inteiros seguros.
- Datas civis válidas, a partir de 1970 para respeitar timestamps não negativos
  do banco; final >= inicial. Partida válida não pode ultrapassar o fim do evento.
- Conversão pelo fuso IANA America/Sao_Paulo, sem depender do fuso da máquina.
  Horário civil inexistente é rejeitado. Novos cadastros preservam o fuso.
- Duas parcelas exigem vencimento às 23:59:59 estritamente anterior à partida;
  modalidade sem parcelamento exige prazo nulo. Nenhum valor de parcela é cobrado
  ou calculado nesta etapa. Centavos ímpares permanecem intactos no preço integral.
- Cadastro cria um rascunho completo válido; editor de rascunho incompleto e
  publicação não fazem parte desta entrega.

### API e segurança

| Método | Rota | Uso |
| --- | --- | --- |
| GET | /api/admin/excursions | Seleção administrativa mínima (id, nome e estado). |
| GET | /api/admin/excursions/{id} | Dados para edição, incluindo versão e bloqueio comercial. |
| POST | /api/admin/excursions | Cadastro em Rascunho. |
| PATCH | /api/admin/excursions/{id} | Edição parcial com expectedUpdatedAt. |

As rotas reaproveitam cookies/sessões e revalidam autorização no servidor. Mutações
mantêm Origin exato, X-Requested-With, application/json e limite de 16 KiB.
No-store, rate limit, proteção cross-site e tratamento de erros continuam ativos.
401/403 não expõem registros; inexistentes retornam 404, inválidos 400 e conflitos 409.
Não existe endpoint público de excursões, exclusão, publicação, reserva ou pagamento.

### Interface

Acesso pelo link **Gerenciar excursões** no perfil admin, em `#/admin/excursoes`.
Não há dashboard. A interface oferece lista, cadastro e edição, status somente
informativo, mensagens de carregamento/erro/sucesso e bloqueio de envio duplicado.

A edição envia somente os campos alterados, inclusive em registros legados.
O preço em reais é convertido com BigInt, sem multiplicação monetária fracionária.
O vencimento é desabilitado quando 50/50 está desligado. Rejeições preservam os
valores digitados; perda de autorização remove dados administrativos da interface.
Ao revalidar uma sessão revogada no foco da janela, o conteúdo protegido é removido.

Formulários têm labels, fieldset/legend, foco e mensagens de status. O layout usa
uma coluna em telas pequenas e duas em telas maiores. Textos são inseridos por
textContent/value, sem interpretar HTML recebido.

## Arquivos

Criados:

- docs/AGT-005-relatorio.md
- server/db/migrations/003_excursion_admin.sql
- server/excursions/validation.ts
- server/excursions/service.ts
- src/excursions/types.ts
- src/excursions/api.ts
- src/excursions/admin.ts
- tests/excursion-fixtures.ts
- tests/excursions.test.ts
- tests/excursions-http.test.ts
- tests/excursions-ui.test.ts

Modificados: server/main.ts, server/http/app.ts, src/auth/access.ts,
src/public/app.ts e src/styles.css. Nenhum arquivo removido e nenhuma dependência
adicionada. Artefatos de build e inspeção local ficam em dist/data, ignorados pelo
Git. Não foi alterado o banco de desenvolvimento; testes usam bancos isolados.

## Testes e resultados

Foram acrescentados **80 testes**: 53 de serviço/persistência/validação e 27 de
HTTP/interface. Incluem autorização, sessão expirada/revogada, CSRF, campos
inválidos, criação, edição, registros inexistentes, conflito de versão, bloqueios,
rollback da auditoria, migration de banco anterior, reabertura do banco, segurança
de texto, precisão de centavos, comportamento dos formulários e ausência de
operações fora do escopo. As fixtures são simuladas, sem contato externo.

| Verificação final | Resultado |
| --- | --- |
| npm test -- --pool=threads --maxWorkers=1 | **198 testes passaram, 9 arquivos**, em 58,59 s; inclui todos os 118 testes anteriores. |
| npm run lint | Passou, sem avisos. |
| npm run build | Passou; incluiu npm run typecheck / tsc --noEmit, também aprovado. Build Vite em 2,64 s. |

Antes da implementação, a verificação da base executou 103 testes e teve timeout
na inicialização do worker de public.test.ts. Sua repetição isolada passou os 15
casos. A execução final única de 198 testes passou, superando essa limitação.
O uso de threads/maxWorkers=1 foi apenas parâmetro de execução; a configuração de
testes não foi modificada. Também foram executados testes focados de serviço e
HTTP/interface, todos aprovados.

## Erros, correções, tentativas e dificuldades

- A especificação não estava no repositório. O pesquisador forneceu o caminho,
  resolvendo a localização; a leitura então revelou as divergências acima.
- O pesquisador autorizou a preservação da base e o uso de admin nesta AGT.
- Primeira passagem de lint: duas variáveis desnecessárias foram apontadas e
  corrigidas, sem desabilitar regras; a passagem final aprovou.
- Revisão do agente: formulário passou a enviar somente diferenças para preservar
  campos legados; dados administrativos são removidos na revalidação sem acesso.
- Primeira inspeção Edge/Vite interrompida por EBUSY ao monitorar arquivo temporário
  de perfil do navegador. A inspeção foi refeita no build via preview, sem watcher.
- Não houve falha de asserção nos testes novos executados. Não houve remoção de
  testes, redução de segurança criptográfica ou mudança de regra para passar testes.

## Limitações e pendências

- Contas administrativas separadas, Administrador Geral e permissões por módulo
  estão pendentes conforme decisão humana explícita para esta etapa.
- Upload Cloudinary não implementado; o administrador informa a URL de imagem já
  hospedada. Existência/conteúdo da imagem não são verificados remotamente.
- Registros antigos não recebem local, partida, fuso ou imagem inventados. Edição
  comercial exige completar os campos oficiais quando ainda ausentes.
- Matriz completa de estados, publicação, Alteração Operacional e reconciliação
  continuam fora desta entrega. Não há migração automática de estados legados.
- Lista administrativa simples, sem filtros/paginação; adequada à seleção de
  registros do experimento. A consulta pública permanece para a AGT-006.
- Nenhuma conta administrativa real foi criada ou promovida. Provisionamento
  confiável continua conforme a limitação já documentada da AGT-003.
- Revisão humana funcional, visual, de acessibilidade e classificação experimental
  permanecem necessárias; esta entrega não declara aprovação do experimento.

**Nenhuma funcionalidade das AGTs-006 a AGT-018 foi antecipada.**
**Nenhum commit foi criado.**
