# Ficha AGT-005 — Gerenciamento administrativo de excursões (estudo piloto, Codex)

Fonte: registros do piloto (`TCC-IA-EXCURSOES/TCC/registros-agente/AGT-00X.md`, `TCC/metricas/METRICAS.csv` e `git log`, apenas leitura de documentos, sem leitura de código) e texto do TCC. Consulta feita em 13/11/2026 com autorização do pesquisador; ver ameaça à validade no diário (Entrada 34). Campo sem dado verificável: **[DADO NÃO REGISTRADO]**.

| Campo | Valor |
| --- | --- |
| ID e título | AGT-005 — Gerenciamento administrativo de excursões |
| Estudo | Piloto (OpenAI Codex, VS Code) |
| Objetivo | Cadastro e edição de excursões por administradores: migração, serviço com autorização verificada no servidor, auditoria, controle de concorrência por versão do registro, rotas de API e interface administrativa. |
| Comando inicial | Instrução original na Seção 5 do registro do piloto (não reproduzida aqui) |
| Critérios de aceitação | **[DADO NÃO REGISTRADO]** (o registro da atividade não tem a Seção 4) |
| Testes executados e resultado | 198 testes aprovados em 9 arquivos (80 novos), relatório do agente; verificação auxiliar independente em 11/11/2026 (Node v26.13.0, outro assistente de IA): 198 testes e typecheck aprovados |
| Lint, tipos e build | Lint e build aprovados segundo o agente; na verificação auxiliar, o lint falhou por artefatos temporários em `data/agt005-browser/` (fora do controle de versão) e passou sem a pasta |
| Número de tentativas | Uma execução, com retomadas após esclarecimentos do pesquisador e sem reinício; número de tentativas: PENDENTE no registro do piloto |
| Duração | Início 2026-09-10T19:16:25-03:00; retomada às 19:28:27; fim e duração: PENDENTE no registro do piloto, **[DADO NÃO REGISTRADO]** |
| Pausas ou interrupções | Retomadas após esclarecimentos do pesquisador |
| Intervenção humana | Sim: esclarecimento de requisito e decisão de arquitetura (a especificação detalhada estava em pasta externa e divergia da base aprovada; o pesquisador decidiu preservar a base e usar o papel de administrador existente) |
| Versão do agente | OpenAI Codex (VS Code); modelo e versão do Codex: **[DADO NÃO REGISTRADO]** |
| Ambiente | **[DADO NÃO REGISTRADO]** (execução); Node v26.13.0 na verificação auxiliar de 11/11/2026 |
| Commit | `c66cd36` |
| Evidências | Registro do piloto (`TCC/registros-agente/AGT-005.md`), `TCC/metricas/METRICAS.csv` do piloto e `git log` |
| Classificação final | AP-3 (decisão do pesquisador, informada no TCC e na planilha do piloto) |
