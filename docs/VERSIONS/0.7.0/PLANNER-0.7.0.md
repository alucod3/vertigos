---
version: 0.7.0
status: APPROVED   # DRAFT | IN_REVIEW | APPROVED | COMPLETED | REJECTED
prepared_by: orchestrator
reviewed_by: orchestrator
approved_by: alucod3
approved_date: 2026-12-19
tags: [projeto/vertigos]
---
# Planner 0.7.0 — VERTIGOS

> **Status APPROVED** pelo dono em 2026-12-19.
> Itens `AGENT_RECOMMENDATION` são sugestões, não requisitos.

## 1. Contexto da versão anterior
A 0.6.0 foi publicada em 2026-12-19 e trouxe a grade nova, o Kick e o visual novo. Notas em [[RELEASE-NOTES-0.6.0]].

Medição de desempenho feita em 2026-12-19 para este planner:
- App 0.6.0 de release, dados em pasta temporária, rodando ao lado do app instalado do dono, sem tocar nele.
- Cada vídeo foi medido por 30 s, com o widget com cerca de 1075 px de largura.

| Cenário | Vídeo | Quadros perdidos | CPU (máquina toda) | Memória do app |
|---|---|---|---|---|
| YouTube, só o Media Center | 720p60 | 0 de 1823 | 1,0% | 656 MB |
| YouTube + Música, Sistema, Relógio, Timer, WhatsApp e Telegram abertos | 720p60 | 0 de 1823 | 0,8% | 1284 MB |
| Live do Kick | 720p | 0 de 1824 | 0,4% | 819 MB |
| Live da Twitch | — | **não toca** ([[BUG-003-twitch-bloqueada-no-app]]) | — | — |

O que a medição mostra:
- A decodificação por vídeo usa hardware, e o app em si quase não gasta CPU com um vídeo tocando.
- **O travamento que o dono vê não foi reproduzido** nesses cenários.
- O maior gasto é memória. WhatsApp, Telegram e a ponte de música (um PowerShell que fica aberto) quase dobram o uso de memória.

## 2. Features pendentes pedidas pelo usuário
| ID | Item | Origem | Fonte |
|---|---|---|---|
| P-01 | Mídia sem travar, gastando o mínimo de recurso | USER_REQUESTED | pedido de 2026-12-19 |
| P-02 | Loja de módulos parecida com lojas de aplicativos, com abas | USER_REQUESTED | pedido de 2026-12-19 |
| P-03 | Sugestões de widgets a partir de projetos populares do GitHub | USER_REQUESTED | pedido de 2026-12-19; entregue em [[IDEIAS-WIDGETS-0.7]] |

### P-01 em detalhe
| Sub | O que fazer | Origem |
|---|---|---|
| P-01a | Reproduzir o travamento no cenário do dono: qual serviço, qual resolução, janela solta ou widget, o que mais estava aberto. Sem isso, otimizar é chute | USER_REQUESTED |
| P-01b | Twitch tocando dentro do app (BUG-003) | QA_FINDING |
| P-01c | WhatsApp/Telegram fora da tela: suspender o WebView depois de alguns minutos escondido, para liberar memória e CPU. Volta na hora ao mostrar. Opção para manter ativo, por causa das notificações | AGENT_RECOMMENDATION |
| P-01d | Ponte de música: ler o player do Windows direto pelo Rust (API do Windows de mídia), sem o PowerShell aberto o tempo todo | AGENT_RECOMMENDATION |
| P-01e | Tirar a checagem a cada 400 ms dos mensageiros; passar a seguir só eventos de redimensionar, rolar e mudar | AGENT_RECOMMENDATION |
| P-01f | Teste de desempenho no repositório (`scripts/perf.mjs`) com limites: quadros perdidos, CPU e memória. Falha se a versão piorar | AGENT_RECOMMENDATION |

### P-02 em detalhe
| Sub | O que fazer | Origem |
|---|---|---|
| P-02a | Loja em tela grande, com abas **Descobrir**, **Categorias** e **Instalados**, mais a busca | USER_REQUESTED |
| P-02b | Página de cada módulo: descrição, o que acessa (recursos nativos e coleções de dados), custo medido (memória e processos), tamanho inicial, se aceita várias cópias, e botões instalar/adicionar/remover | AGENT_RECOMMENDATION |
| P-02c | Descobrir: destaques e "comece por aqui", montados a partir dos módulos que existem (sem avaliações nem números inventados) | AGENT_RECOMMENDATION |

**Fica fora:**
- Aba de atualizações e instalação de widgets de terceiros pela internet. Não existe servidor de módulos, e uma aba sem função seria um botão decorativo.

### P-04 Atualização automática (USER_REQUESTED, aprovada em 2026-12-19, Must)
Pedido do dono: "Update e upgrade automático … em vez de ficar baixando releases novos", como o Discord. Decisões do dono:
- comportamento "Baixa e avisa": confere ao abrir e a cada 6 h, baixa em segundo plano e mostra "Versão X pronta · Reiniciar agora"; se o dono não clicar, instala ao fechar;
- chave de assinatura num arquivo neste PC (`%USERPROFILE%\.tauri\vertigos.key`, fora do repositório), assinando no build local.
Implementação: `tauri-plugin-updater` acionado só pelo Rust (`update.rs`), sem permissão para a tela. Endpoint: `latest.json` do release mais recente.
Aceite: atualização com assinatura válida aparece na barra; adulterada é recusada; a cópia de teste nunca instala.
Limite: a 0.6.0 instalada não tem o atualizador, então a 0.7.0 ainda é instalada à mão.

### P-05 a P-12 Widgets novos (USER_REQUESTED em 2026-12-19, a partir de [[IDEIAS-WIDGETS-0.7]])
Pedido do dono: "Faça as ideias de Widgets: Recomendados primeiro (não vamos adicionar IA local ainda)", mais Monitor de sites, Casa inteligente, Temperatura e uso de CPU/GPU e Chat da Twitch/Kick "podendo posicionar". Decisões do dono:
- Casa inteligente = Home Assistant (token guardado no Rust, nunca volta para a tela).
- Sensores sem driver de kernel: uso de CPU/GPU, temperatura da GPU e da CPU só quando o Windows informar.
- Handy embutido: adiado pelo dono ("Não faremos o Handy ainda, deixe para depois").

| Item | Widget | Base |
|---|---|---|
| P-05 | Cofre do Obsidian | leitura de `.md` de uma pasta escolhida, no Rust |
| P-06 | Controle do OBS | obs-websocket v5, conexão no Rust |
| P-07 | Quadro branco | @excalidraw/excalidraw, carregado só quando aberto |
| P-08 | Feeds | RSS/Atom lidos no Rust |
| P-09 | Monitor de sites | checagem http(s) no Rust |
| P-10 | Casa inteligente | API REST do Home Assistant |
| P-11 | Sensores | contadores do Windows + nvidia-smi |
| P-12 | Chat da live | chat embutido da Twitch/Kick |

## 3. Bugs e problemas não resolvidos
| ID | Item | Severidade | Origem | Fonte |
|---|---|---|---|---|
| B-01 | Ao reabrir, a playlist do widget Música volta a tocar sozinha | Baixa | QA_FINDING | QA da 0.5.0 |
| B-02 | [[BUG-001-janela-cresce-ao-reiniciar]] | Média | QA_FINDING | QA da 0.6.0 |
| B-03 | [[BUG-002-media-center-lista-cortada]] | Baixa | QA_FINDING | QA da 0.6.0 |
| B-04 | [[BUG-003-twitch-bloqueada-no-app]] (é a P-01b) | Alta | QA_FINDING | medição da 0.7.0 |

## 4. Dívida técnica
| ID | Item | Impacto | Origem | Fonte |
|---|---|---|---|---|
| D-01 | Build com MSVC nunca testado | Contribuidores podem não compilar | QA_FINDING | QA da 0.5.0 |
| D-02 | Pausar no widget Música não testado no app real | Função sem evidência | QA_FINDING | QA da 0.5.0 |
| D-03 | `player_url` no Rust duplica o do front e não é usado | Código morto | AGENT_RECOMMENDATION | revisão da 0.6 |
| D-04 | Cópia de teste (`VERTIGOS_USER_DATA`) passa a rodar ao lado do app instalado (sem a trava de instância única). Já escrito para a medição, sem commit | Permite testar sem fechar o app do dono | AGENT_RECOMMENDATION | medição da 0.7.0 |

## 5. Melhorias sugeridas
| ID | Item | Origem | Justificativa |
|---|---|---|---|
| S-01 | Retrospectiva da 0.6.0 | AGENT_RECOMMENDATION | Fechar a versão pelo workflow |

## 6. Propostas de novas features
As ideias estão em [[IDEIAS-WIDGETS-0.7]]: Cofre do Obsidian, Controle do OBS, Quadro branco, Feeds e IA local. **Nenhuma entra na 0.7.0** sem o dono escolher.

## 7. Prioridades
| Prioridade | Itens |
|---|---|
| Must | P-01a, P-01b, P-02a, P-02b |
| Should | P-01c, P-01d, P-01e, P-01f, P-02c, B-02 |
| Could | B-01, B-03, D-01 a D-04, S-01 |

## 8. Dependências
- P-01c, P-01d e P-01e só entram se a medição mostrar ganho real. Cada uma tem números de antes e depois.
- P-01b muda a origem da tela (`http` → `https://tauri.localhost`). Verificar se algo salvo no navegador interno depende da origem; os dados do app ficam no SQLite.

## 9. Riscos
| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| O travamento não se reproduz e as otimizações não resolvem o que o dono vê | Média | Alto | P-01a primeiro, com o dono descrevendo ou gravando o caso |
| Suspender o WhatsApp atrasa notificações | Alta | Médio | Desligado por padrão ou com tempo configurável; o dono decide |
| A troca para HTTPS desloga sites dentro dos players | Baixa | Médio | Testar YouTube, Spotify, Kick e Twitch logados antes do release |
| A API de mídia do Windows exige crate novo no Rust (`windows`) | Média | Baixo | Já é dependência indireta do Tauri; confirmar antes |

## 10. Critérios de aceite
| Item | Critério verificável |
|---|---|
| P-01a | Caso do dono reproduzido e medido (quadros perdidos antes e depois), ou registrado que não se reproduz, com os cenários testados |
| P-01b | Live da Twitch toca no Media Center (verificação no app real) |
| P-01c/d/e | Memória/CPU de antes e depois na mesma medição; nenhuma função perdida (smoke passa) |
| P-01f | `node scripts/perf.mjs <exe>` falha se passar dos limites combinados |
| P-02 | Abas, busca e página de detalhes funcionam por mouse e teclado; instalar/remover persiste; nenhum dado inventado na loja; capturas aprovadas pelo dono |
| Todos | `npm test`, smoke e QA independente passam |

## 11. Complexidade estimada
| Item | P/M/G | Nível do projeto continua 2? |
|---|---|---|
| P-01 | M | sim |
| P-02 | M | sim |

## 12. Agentes recomendados
- Frontend Engineer: P-02 e P-01e.
- Backend Engineer (Rust): P-01b, P-01c, P-01d.
- UX/UI Designer: proposta da loja antes de codar.
- QA Engineer: verificação independente.

## 13. Sequência de execução recomendada
1. P-01a, com o dono.
2. P-01b (bug alto).
3. P-01f: medir antes de otimizar.
4. P-01c, P-01d e P-01e, medindo cada uma.
5. P-02: proposta visual primeiro, depois implementação.
6. QA, instalador e pedido de publicação.

## Revisão e aprovação
- [x] Revisado pelo Orchestrator (origens, prioridades, roadmap) — 2026-12-19
- [x] Aprovado pelo dono — 2026-12-19 · sem alterações
