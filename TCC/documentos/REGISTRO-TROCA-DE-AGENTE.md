# Registro da troca de agente de programação

Data da decisão: 11/11/2026 (decisão do pesquisador).

## O que mudou

| Atividades | Agente | Observação |
| --- | --- | --- |
| AGT-001 a AGT-005 | OpenAI Codex (extensão do VS Code) | Execução original do experimento. |
| AGT-006 em diante | Claude Code (Anthropic) | Modelos Claude Opus 5.5 e Claude Sonnet 5.5; o modelo de cada atividade deve constar no registro AGT. |

Estado do repositório no momento da troca: branch `docs/registro-agt-004-005`,
commit `f896366` (encerramento da AGT-005, classificada como AP-3).

## Tratamento metodológico

- A troca é uma mudança de ambiente experimental e não é ocultada (TCC, Seções 3.2, 3.3 e 3.9).
- Cada registro AGT identifica o agente (campo "Agente"), e `METRICAS.csv` possui a coluna `Agente`.
- Os resultados dos dois agentes são analisados separadamente. Não se atribui a
  diferenças de desempenho a superioridade de um agente, pois as atividades têm
  complexidades diferentes e o pesquisador também aprende a instruir o agente ao longo do tempo.
- O protocolo permanece o mesmo: instrução preservada, execução, testes, relatório do agente
  separado da avaliação humana, classificação exclusiva do pesquisador, commit.
- Os registros AGT-001 a AGT-004 não foram alterados; o agente delas consta apenas em `METRICAS.csv`.

## Pendências

- Registrar em cada AGT a partir da AGT-006 o modelo efetivamente usado e o horário
  de início e fim (idealmente por log independente do relato do agente).
- Rever o resumo e o abstract do TCC, que ainda citam apenas o Codex.
