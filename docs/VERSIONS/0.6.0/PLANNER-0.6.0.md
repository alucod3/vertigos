---
version: 0.6.0
status: COMPLETED   # DRAFT | IN_REVIEW | APPROVED | COMPLETED | REJECTED
prepared_by: orchestrator
reviewed_by: orchestrator
approved_by: alucod3
approved_date: 2026-12-19
tags: [projeto/vertigos]
---
# Planner 0.6.0 — VERTIGOS

> **Status APPROVED** pelo dono em 2026-12-19.
> Itens `AGENT_RECOMMENDATION` são sugestões, não requisitos.
> **Nota de processo:** o projeto adotou o framework no meio desta versão. Parte do código de P-01 a P-04 já foi escrita na branch `v0.6-grade-kick-visual` e não foi commitada. Fica parada até este planner e o [[ADR-001-grade-react-grid-layout]] serem aprovados.

## 1. Contexto da versão anterior
O que saiu antes desta versão:
- **0.5.0:** contrato de widgets e projeto aberto (MIT). Plano histórico em `docs/PLANO-0.5.md`.
- **0.5.1:** correção do instalador, que não levava a `WebView2Loader.dll`.

Antes da adoção do framework, não houve release notes nem retrospectiva no formato dele.

## 2. Features pendentes pedidas pelo usuário
| ID | Item | Origem | Fonte |
|---|---|---|---|
| P-01 | Remover o disco "V:" (unidade virtual criada para o build) | USER_REQUESTED | pedido de 2026-12-19 |
| P-02 | Kick no Media Center | USER_REQUESTED | RF-011 |
| P-03 | Mover e redimensionar widgets como outras plataformas | USER_REQUESTED | RF-012, [[ADR-001-grade-react-grid-layout]] |
| P-04 | Visual mais bonito e intuitivo | USER_REQUESTED | RF-013 |

## 3. Bugs e problemas não resolvidos
| ID | Item | Severidade | Origem | Fonte |
|---|---|---|---|---|
| B-01 | Ao reabrir o app, a playlist do widget Música volta a tocar sozinha | Baixa | QA_FINDING | QA da 0.5.0 |
| B-02 | [[BUG-001-janela-cresce-ao-reiniciar]] (já existia) | Média | QA_FINDING | QA da 0.6.0 |
| B-03 | [[BUG-002-media-center-lista-cortada]] | Baixa | QA_FINDING | QA da 0.6.0 |

## 4. Dívida técnica
| ID | Item | Impacto | Origem | Fonte |
|---|---|---|---|---|
| D-01 | Build com MSVC nunca testado (só llvm-mingw) | Contribuidores podem não conseguir compilar | QA_FINDING | QA da 0.5.0, critério 2 |
| D-02 | Pausar no widget Música não testado no app real | Função sem evidência | QA_FINDING | QA da 0.5.0, critério 9 |
| D-03 | `player_url` no Rust duplica `playerUrl` do front e não é usado fora dos testes | Código morto | AGENT_RECOMMENDATION | revisão da 0.6 |

## 5. Melhorias sugeridas
| ID | Item | Origem | Justificativa |
|---|---|---|---|
| S-01 | Release notes e retrospectiva da 0.6.0 no formato do framework | AGENT_RECOMMENDATION | Fechar a versão pelo workflow de release |

## 6. Propostas de novas features
| ID | Item | Origem | Valor esperado |
|---|---|---|---|
| — | nenhuma | — | — |

## 7. Prioridades
| Prioridade | Itens |
|---|---|
| Must | P-01 (feito), P-02, P-03, P-04 |
| Should | B-01, S-01 |
| Could | D-01, D-02, D-03 |

## 8. Dependências
- P-03 depende da aprovação do [[ADR-001-grade-react-grid-layout]].
- P-04 reaproveita a moldura de widget reescrita em P-03.

## 9. Riscos
| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| Conversão de layouts antigos posiciona mal algum widget | Média | Médio | Conversão na ordem salva, coberta por teste; o usuário reorganiza no modo ajustes |
| Player do Kick bloqueado no WebView2 (proteção do site) | Média | Médio | Verificar no app real antes do release; se bloquear, o link abre a página do Kick no player, como os outros sites |
| Mudança em `ctx.instance` quebra widget de terceiro | Baixa | Baixo | Nenhum widget do repositório usa; documentar em WIDGETS.md e no CHANGELOG |

## 10. Critérios de aceite
| Item | Critério verificável |
|---|---|
| P-01 | `subst` não lista V:; build completo sem V: (feito: build de teste concluído) |
| P-02 | Links `kick.com/<canal>`, `kick.com/<canal>/videos/<id>` e `?clip=` viram o player do Kick (teste unitário) e tocam dentro do app (verificação no app real) |
| P-03 | No app real: arrastar mostra a prévia e afasta os outros; alças nas bordas e no canto redimensionam encaixando na grade; Alt+setas move; o layout persiste após reiniciar; layout da 0.5 é convertido sem perder widgets |
| P-04 | Captura de tela antes/depois aprovada pelo dono; texto continua WCAG AA nos 3 temas |
| Todos | `npm test` e `scripts/smoke.mjs` passam; relatório do QA independente |

## 11. Complexidade estimada
| Item | P/M/G | Nível do projeto continua 2? |
|---|---|---|
| P-01 | P | sim |
| P-02 | P | sim |
| P-03 | G | sim |
| P-04 | M | sim |

## 12. Agentes recomendados
- Orchestrator: integração e documentação.
- Software Architect: ADR-001.
- Frontend Engineer: P-03 e P-04.
- QA Engineer: verificação independente no app real.

O backend não muda nesta versão, exceto a limpeza de D-03, se aprovada.

## 13. Sequência de execução recomendada
1. Aprovar ADR-001 e este planner.
2. P-03: a grade muda a moldura dos widgets, e P-04 depende dela.
3. P-04 (visual), com capturas de tela.
4. P-02: verificar o Kick no app real.
5. QA independente.
6. Instalador 0.6.0, release notes e pedido de aprovação para publicar.

## Revisão e aprovação
- [x] Revisado pelo Orchestrator (origens, prioridades, roadmap) — 2026-12-19
- [x] Aprovado pelo dono — 2026-12-19 · sem alterações
