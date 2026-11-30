# Ficha AGT-002 — Modelo de dados e persistência (estudo piloto, Codex)

Fonte: registros do piloto (`TCC-IA-EXCURSOES/TCC/registros-agente/AGT-00X.md`, `TCC/metricas/METRICAS.csv` e `git log`, apenas leitura de documentos, sem leitura de código) e texto do TCC. Consulta feita em 13/11/2026 com autorização do pesquisador; ver ameaça à validade no diário (Entrada 34). Campo sem dado verificável: **[DADO NÃO REGISTRADO]**.

| Campo | Valor |
| --- | --- |
| ID e título | AGT-002 — Modelo de dados e persistência |
| Estudo | Piloto (OpenAI Codex, VS Code) |
| Objetivo | Modelo de dados e persistência das entidades principais. Banco escolhido: SQLite 3.53.4, incorporado ao Node.js, no lugar do PostgreSQL planejado (ver `docs/decisoes/ADR-postgres-para-sqlite.md`). |
| Comando inicial | Instrução original na Seção 5 do registro do piloto (não reproduzida aqui) |
| Critérios de aceitação | Lista de 27 critérios na Seção 4 do registro do piloto (`TCC/registros-agente/AGT-002.md`, repositório `TCC-IA-EXCURSOES`, tag `piloto-codex`), sem marcação individual de atendimento. |
| Testes executados e resultado | 47 testes na primeira execução e 48 na execução final (42 de persistência e 6 preexistentes), todos aprovados, 0 reprovados; as duas execuções ocorreram na mesma implementação e não são novas tentativas |
| Lint, tipos e build | **[DADO NÃO REGISTRADO]** |
| Número de tentativas | 1 |
| Duração | 4,47 min (planilha do piloto); início 10/09/2026 13:25:35; fim e duração cronológica não registrados no registro |
| Pausas ou interrupções | Não informado |
| Intervenção humana | Não |
| Versão do agente | OpenAI Codex (VS Code); modelo e versão do Codex: **[DADO NÃO REGISTRADO]** |
| Ambiente | SQLite 3.53.4 (registro do piloto); **[DADO NÃO REGISTRADO]** (versão do Node.js) |
| Commit | `08075d2` (registro: `62649c2`) |
| Evidências | Registro do piloto (`TCC/registros-agente/AGT-002.md`), `TCC/metricas/METRICAS.csv` do piloto e `git log` |
| Classificação final | AP-1 (decisão do pesquisador, informada no TCC e na planilha do piloto) |
