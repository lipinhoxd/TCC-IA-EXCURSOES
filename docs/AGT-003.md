# Ficha AGT-003 — Cadastro, autenticação e controle de acesso (estudo piloto, Codex)

Fonte: registros do piloto (`TCC-IA-EXCURSOES/TCC/registros-agente/AGT-00X.md`, `TCC/metricas/METRICAS.csv` e `git log`, apenas leitura de documentos, sem leitura de código) e texto do TCC. Consulta feita em 13/11/2026 com autorização do pesquisador; ver ameaça à validade no diário (Entrada 34). Campo sem dado verificável: **[DADO NÃO REGISTRADO]**.

| Campo | Valor |
| --- | --- |
| ID e título | AGT-003 — Cadastro, autenticação e controle de acesso |
| Estudo | Piloto (OpenAI Codex, VS Code) |
| Objetivo | Cadastro, autenticação e controle de acesso (maioridade, unicidade dos dados, autenticação); credenciais e áreas protegidas. |
| Comando inicial | Instrução original na Seção 5 do registro do piloto (não reproduzida aqui) |
| Critérios de aceitação | Lista de 29 critérios na Seção 4 do registro do piloto (`TCC/registros-agente/AGT-003.md`, repositório `TCC-IA-EXCURSOES`, tag `piloto-codex`), sem marcação individual de atendimento. |
| Testes executados e resultado | 103 testes aprovados em 5 arquivos (validação humana independente, iniciada em 10/09/2026 às 14:30:19) |
| Lint, tipos e build | Lint, typecheck e build aprovados na validação humana independente; `npm run db:migrate` sem pendências |
| Número de tentativas | 1 (o agente corrigiu uma incompatibilidade de typecheck dentro da mesma tentativa) |
| Duração | 18,58 min (18 min 35 s de tempo de trabalho informado pelo Codex); início 10/09/2026 13:57:02; fim exato não registrado |
| Pausas ou interrupções | Não informado |
| Intervenção humana | Não |
| Versão do agente | OpenAI Codex (VS Code); modelo e versão do Codex: **[DADO NÃO REGISTRADO]** |
| Ambiente | **[DADO NÃO REGISTRADO]** (versão do Node.js da execução) |
| Commit | `9f5c038` (registro: `5bbb731`) |
| Evidências | Registro do piloto (`TCC/registros-agente/AGT-003.md`), `TCC/metricas/METRICAS.csv` do piloto e `git log` |
| Classificação final | AP-1 (decisão do pesquisador, informada no TCC e na planilha do piloto) |
