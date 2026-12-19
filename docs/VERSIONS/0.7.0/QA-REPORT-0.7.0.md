---
version: 0.7.0
date: 2026-12-19
qa: qa-engineer
recommendation: APROVAR COM RISCOS
tags: [projeto/vertigos]
---
# QA Report — 0.7.0

## Escopo testado
- 8 widgets novos (P-05 a P-12): Feeds, Monitor de sites, Casa inteligente, Controle do OBS, Cofre do Obsidian, Temperatura e uso, Quadro branco e Chat da live.
- Backend: `web.rs`, `home.rs`, `obs.rs`, `vault.rs`, `sensors.rs`.
- Regressão do app: smoke e perf.
- Atualização automática: só até a recusa na cópia de teste.

## Testes executados
| Tipo | Comando / procedimento | Resultado |
|---|---|---|
| Unitários | `npm test` | 42 + 20 (cargo) passaram |
| Integração | `node scripts/smoke.mjs <exe>` | 20/20 |
| Desempenho | `node scripts/perf.mjs <exe>` | 5/5 (pesado 974 MB) |
| App real | `widgets07.mjs` (scratchpad, CDP) | 15/15, com capturas |
| App real | `vault07.mjs` (cofre de teste) | lista, busca e leitura ok; saídas da pasta recusadas |
| QA independente | `qa07*.mjs`: bordas, HA falso, OBS desligado, diálogos, perda no quadro | 11 achados |

## Falhas encontradas
| Achado | Severidade | Status |
|---|---|---|
| Quadro perdia o último traço ao trocar de workspace em menos de 1,5 s | Alta | Corrigido: salva ao desmontar e ao fechar; salvamentos em fila |
| `vault_pick` travava todo o IPC com o diálogo aberto | Média | Corrigido: comando async |
| 1ª leitura da CPU mostrava 100% | Média | Corrigido: segunda amostra na 1ª leitura |
| Temperatura ACPI implausível (17 °C) mostrada como da CPU | Média/baixa | Corrigido: só aceita 20–110 °C e rótulo "sensor da placa" |
| OBS com porta acima de 65535 dava erro técnico | Baixa | Corrigido: validação na tela |
| Não havia como tirar a senha do OBS | Baixa | Corrigido: "Conectar sem senha" |
| Busca do cofre podia mostrar resultado antigo; erro não sumia | Baixa | Corrigido |
| Frontmatter com CRLF; lista cortada em 200 sem aviso | Baixa | Corrigido |
| Feed grande lido inteiro antes do limite | Baixa | Parcial: recusa pelo Content-Length; sem ele, ainda lê antes de checar |
| Casa: um único botão "em andamento" | Baixa | Corrigido |
| Status dos sites invisível ao leitor de tela | Baixa | Corrigido (`role="img"`) |

## Correções verificadas
- Quadro: `qa07c.mjs`, 2º desenho e troca em 300 ms: antes 1 elemento, agora 2.
- Diálogo: `qa07b.mjs`, IPC com o seletor do cofre aberto: antes TIMEOUT 4 s, agora 2 ms.
- CPU: 1ª leitura 4,8% (antes 100%).
- Temperatura: a tela agora diz que o Windows não informa neste PC.
- Testes, smoke e widgets07 repetidos após as correções: tudo passou.

## Riscos remanescentes
- Token do Home Assistant e senha do OBS ficam em texto no SQLite local; a tela não os recebe. Com HA por `http://`, o token vai sem TLS.
- `npm audit`: avisos em katex, lodash-es e nanoid, vindos do Excalidraw, sem correção compatível.
- A busca do cofre lê todos os arquivos a cada busca; num cofre grande (cerca de 5000 notas) pode ficar lenta.

## Não testado (e por quê)
- OBS e Home Assistant reais: não há servidor neste PC.
- Escolher a pasta pelo diálogo até o fim (exige mouse).
- Popups do Excalidraw e da Twitch.
- Temperatura em outro hardware.
- Instalação real da atualização: sobrescreveria o app do dono.
- Perf não repetido após as correções, que não tocam a mídia.

## Recomendação
Aprovar com riscos: os achados alto e médios foram corrigidos e retestados; os riscos acima ficam para o dono aceitar.
