# Persistência local

Esta página descreve a base introduzida na AGT-002. A AGT-003 acrescenta API de
acesso, sessões e recuperação por migration incremental; veja
[Autenticação](./autenticacao.md) para essas garantias e decisões atuais.

A camada `server/db` usa SQLite através de `node:sqlite` e SQL parametrizado,
sem ORM, servidor HTTP ou integração do banco com a interface. Node 24.20.0
é o ambiente verificado, com SQLite 3.53.4 incorporado. A escolha elimina
instalação de serviço ou dependências nativas adicionais nesta etapa e oferece
chaves estrangeiras, tabelas STRICT e transações. Nenhuma dependência npm foi adicionada.

## Criar e atualizar o banco

Na raiz do repositório, após `npm ci`:

```powershell
npm run db:migrate
npm run check
```

O primeiro comando cria `data/excursoes.sqlite`, vazio de dados de negócio, e
aplica `server/db/migrations/001_initial.sql`. Pode ser repetido: migrations
aplicadas não são reaplicadas. Sem `.env.local`, o Node informa sua ausência e
continua com o caminho padrão; isso não é falha.

Opcionalmente copie `.env.example` para `.env.local` e configure `DATABASE_PATH`.
O script lê apenas esse arquivo opcional; variáveis já definidas no ambiente têm
precedência. A resolução do caminho é relativa ao diretório de execução. O banco
deve usar `.sqlite` ou `.db`, fora de `public`, `dist`, `src` e `TCC`. A configuração
é exclusiva do Node; não a prefixe com `VITE_`. O frontend não necessita do banco
para executar ou compilar. Não existe comando de reset destrutivo ou seed.

`openDatabase(path)` abre uma conexão e ativa FKs, WAL, sincronização FULL e
espera por lock de até cinco segundos. Feche a conexão em `finally`. Para valores
externos, utilize `db.prepare(sql).run(...)`, `.get(...)` ou `.all(...)` com
parâmetros; nunca monte SQL por concatenação de dados. A API é síncrona.

`transaction(db, callback)` usa `BEGIN IMMEDIATE`, commit no sucesso e rollback na
falha. O callback deve ser síncrono, sem `await`, requisições externas ou transações
aninhadas. Existe rejeição de retorno Promise no tipo e em runtime, mas não é
possível desfazer efeitos externos de um callback assíncrono incorreto.

## Modelo e unidades

IDs são strings não vazias, geradas pela futura aplicação (por exemplo, UUID).
Cada reserva e cada retenção representam **uma vaga**; não existe quantidade de
passageiros por reserva. Instantes são inteiros Unix em milissegundos UTC; nascimento
é uma data civil `YYYY-MM-DD`. Valores monetários são centavos inteiros não negativos
até `Number.MAX_SAFE_INTEGER`, sem ponto flutuante ou conversão cambial. Percentuais
de reembolso são pontos-base: 5000 = 50%, 10000 = 100%. Isso não determina a política
de reembolso ou de arredondamento.

| Tabela | Campos e finalidade |
| --- | --- |
| `users` | Nome, CPF, nascimento, telefone, e-mail, `password_hash`, papel, estado e timestamps |
| `excursions` | Nome, descrição, apresentação em objeto JSON, início/fim, capacidade, preço, parcelamento/prazo, estado, notas administrativas e timestamps |
| `reservations` | Usuário e excursão obrigatórios, modalidade, estados operacional/financeiro/de ocupação, valor, prazo da segunda parcela como snapshot, cancelamento e timestamps |
| `payments` | Reserva, integral/primeira/segunda parcela, valor, estado, provedor/ID externo, referência de reconciliação, criação e confirmação |
| `seat_holds` | Excursão obrigatória, reserva e referência de checkout opcionais, criação, expiração e estado |
| `refunds` | Reserva obrigatória, pagamento opcional, motivo, percentual, valor, estado, referência externa, solicitação e processamento |
| `audit_events` | Entidade/ID, operação, ator opcional, estados anterior/posterior, correlação, objeto JSON de detalhes e instante |
| `schema_migrations` | Histórico técnico com nome, checksum SHA-256 e instante de aplicação |

`presentation_json` acomoda metadados de apresentação ainda não especificados,
como referências de imagens; não é lugar para dados privados ou binários. Notas
administrativas têm coluna separada. Novos campos estáveis devem receber migrations,
em vez de transferir relacionamentos centrais para JSON.

### Vocabulário de armazenamento

Os estados abaixo suportam representação de situações; nenhuma transição automática
ou regra de autorização foi implementada. Ampliações devem usar migrations.

| Campo | Valores |
| --- | --- |
| Papel do usuário | `passenger`, `admin` |
| Conta | `pending`, `active`, `suspended`, `disabled` |
| Excursão | `draft`, `published`, `closed`, `completed`, `cancelled` |
| Modalidade | `full`, `two_installments` |
| Reserva | `pending`, `confirmed`, `cancelled`, `expired`, `completed` |
| Financeiro da reserva | `unpaid`, `partially_paid`, `paid`, `overdue`, `partially_refunded`, `refunded` |
| Ocupação da reserva | `unoccupied`, `occupied`, `released` |
| Parcela do pagamento | `full`, `first`, `second` |
| Pagamento | `pending`, `confirmed`, `failed`, `cancelled`, `partially_refunded`, `refunded` |
| Retenção | `active`, `converted`, `expired`, `cancelled` |
| Reembolso | `requested`, `processing`, `processed`, `failed`, `cancelled` |

## Integridade no banco

- CPF único, canônico com 11 dígitos. Não valida dígitos verificadores.
- E-mail único com `COLLATE NOCASE`, que ignora diferenças de caixa ASCII; não
  implementa normalização Unicode. Espaços externos são rejeitados.
- Datas de nascimento válidas, término não anterior ao início, capacidade inteira
  positiva, valores e percentuais dentro dos limites definidos.
- FKs obrigatórias: usuário/excursão → reservas; reserva → pagamentos/reembolsos;
  excursão → retenções. Exclusão de pais referenciados é restringida.
- FKs compostas: uma retenção vinculada a reserva usa a mesma excursão; um reembolso
  vinculado a pagamento usa a mesma reserva. FKs opcionais não exigem inventar um
  pagamento ou uma reserva antes de existirem.
- Pagamento em duas parcelas exige prazo na excursão habilitada e na reserva
  parcelada; modalidade integral não armazena prazo de segunda parcela.
- Expiração da retenção é obrigatória e posterior à criação. Conversão exige
  referência à reserva. Apenas uma retenção com estado `active` por reserva ou
  referência de checkout não nula; registros históricos são preservados.
- IDs externos de pagamentos/reembolsos são únicos dentro do provedor. Referência
  externa exige provedor; não se presume que provedores distintos compartilhem IDs.
- Confirmação de pagamento e processamento de reembolso exigem timestamp coerente;
  cancelamento da reserva exige instante não anterior à criação.
- JSON deve ser objeto válido. Tabelas STRICT e checks rejeitam valores fracionários
  em capacidade e dinheiro. Triggers atualizam `updated_at` de usuários, excursões
  e reservas; triggers recursivas são desativadas na conexão.

Índices atendem aos relacionamentos, ocupação por excursão, retenções ativas por
expiração, vencimento de parcelas e histórico por entidade/ator.

## Garantias que dependem da aplicação futura

**O banco ainda permite que escritas diretas marquem mais reservas como ocupadas
que a capacidade.** Não existe algoritmo de reserva/checkout nesta atividade.
A futura aplicação deverá iniciar `BEGIN IMMEDIATE` antes de ler disponibilidade,
contar reservas `occupied` e retenções `active` com `expires_at > agora`, validar a
capacidade e escrever a alteração na mesma transação. Conversão deve retirar a
retenção da contagem e ocupar a reserva atomicamente. Todas as rotas de ocupação
e redução da capacidade devem seguir esse protocolo. O lock serializa escritores,
mas sozinho não valida a capacidade. Falhas `SQLITE_BUSY` exigirão tratamento/retry
limitado pela futura camada de aplicação.

Retenções vencidas não se transformam sozinhas em `expired`; a consulta de
disponibilidade deve ignorá-las por timestamp. Antes de criar outra retenção para
a mesma referência, o serviço deverá expirar/cancelar a anterior dentro da transação.

Também ficam para a aplicação: maioridade, validação/canonicalização de contatos e
CPF, política de normalização internacional de e-mail, hash seguro de senha,
permissões, transições válidas, vínculo entre modalidade e parcelas, cálculo e
congelamento dos valores/prazos, soma de pagamentos, liberação por inadimplência,
cancelamento, política de reembolso, limite cumulativo reembolsável e idempotência
de eventos externos. Nenhuma porcentagem comercial ou prazo foi presumido.

`password_hash` reserva espaço para um hash produzido por implementação futura;
o banco valida apenas presença, não a segurança do algoritmo. Auditoria deverá ser
gravada na mesma transação da mudança relevante. `entity_id` é referência histórica
polimórfica sem FK ao objeto, para manter rastreabilidade; `actor_user_id` tem FK e
pode ser nulo para operações do sistema. Não há captura automática de eventos,
proteção contra administrador do banco, nem política de retenção/anonimização definida.
Nunca registrar senhas, hashes, tokens ou cópias indiscriminadas de dados pessoais
no JSON de auditoria. O vocabulário de operações permanece aberto.

## Evolução e implantação

Crie migrations com nomes sequenciais `002_descricao.sql`, etc. Não altere uma
migration aplicada. O executor verifica sequência histórica e checksum (normaliza
CRLF para LF), aplicando as pendentes e seu histórico na mesma transação. Falha
reverte o lote. SQL de migrations é código confiável de repositório e não deve
conter `BEGIN`, `COMMIT`, `ROLLBACK` ou desativação de integridade. Correções são
novas migrations; rollback destrutivo automático não foi criado.

SQLite exige arquivo em disco persistente local, permissões restritas e backups
consistentes. WAL não se destina a compartilhamento do arquivo via rede. Não houve
definição de hospedagem; implantação com múltiplas instâncias, volume efêmero ou
alta concorrência deve reavaliar SQLite versus um serviço como PostgreSQL sob
supervisão humana. O acesso síncrono também exige avaliar duração das consultas
antes de servir tráfego. A escolha atual não implica contratação ou implantação.

Os arquivos de banco e auxiliares são ignorados pelo Git. Vite bloqueia acesso aos
diretórios `server`/`data` e extensões de banco; não copie dados para `public/`, que
é servido e copiado ao build sem essa filtragem. Caminhos, links de filesystem e
permissões de produção são configuração confiável do operador, não entrada de usuário.

## Testes

`npm test` inclui testes de persistência em ambiente Node, bancos em memória e
arquivos temporários exclusivos. Eles verificam migrations, histórico, rollback,
persistência após reabertura, unicidade, FKs, limites, timestamps e disputa de lock
entre duas conexões. Não usam o banco de desenvolvimento nem dados pessoais reais.
O teste de lock não é uma validação do algoritmo futuro de capacidade.

Referências: [API SQLite do Node](https://nodejs.org/api/sqlite.html),
[transações SQLite](https://www.sqlite.org/lang_transaction.html),
[chaves estrangeiras](https://www.sqlite.org/foreignkeys.html),
[restrições de arquivos do Vite](https://vite.dev/config/server-options#server-fs-deny).
