---
version: 0.8.0
status: COMPLETED   # DRAFT | IN_REVIEW | APPROVED | COMPLETED | REJECTED
prepared_by: orchestrator
reviewed_by: orchestrator
approved_by: alucod3
approved_date: 2026-12-19
tags: [projeto/vertigos]
---
# Planner 0.8.0 — VERTIGOS

> **Status APPROVED** pelo dono em 2026-12-19, com as decisões da seção 7.
> Itens `AGENT_RECOMMENDATION` são sugestões, não requisitos.

## 1. Contexto
- 0.7.1 publicada em 2026-12-19: corrige o menu dos widgets ([[BUG-004-menu-do-widget-nao-abre]]) e traz a lixeira no modo ajustes.
- Pedidos do dono em 2026-12-19, resumidos:
  1. Liberdade nas abas: arrastar, reordenar e remover qualquer uma. Botão de segurar para confirmar.
  2. Gravação de vídeo útil de verdade. Ver a câmera ficou em aberto: "repense comigo".
  3. Toda aba útil, não só confortável.
  4. Cada widget com o estilo que melhor serve ao tamanho e à posição que ocupa, e com variações (ex.: relógio analógico, digital, centralizado).
  5. Skeleton enquanto layouts e widgets carregam.
  6. Personalização essencial em cada widget, pensando em Pareto. Exemplo do dono: uma Nota mais o Controle do OBS já fazem uma aba de gravação, mas falta controlar o tamanho da letra para ler com conforto.
- Estado atual no código:
  - As abas não reordenam. As cinco de fábrica (`builtin`) são bloqueadas em `model.ts`.
  - A confirmação hoje é "clique de novo" ou uma página no Ctrl+K.
  - O contrato de widgets só tem opções liga/desliga (`toggles`); não há escolha de estilo nem de tamanho de letra.
  - Os widgets têm um layout só, que estica ou encolhe; não mudam conforme o tamanho.
  - O carregamento mostra o texto "Carregando…".

## 2. Itens pedidos pelo dono
| ID | Item | Origem |
|---|---|---|
| P-01 | Abas livres: arrastar para reordenar, remover qualquer uma | USER_REQUESTED |
| P-02 | Botão de segurar para confirmar | USER_REQUESTED |
| P-03 | Seção de gravação útil (inclui decidir sobre ver a câmera) | USER_REQUESTED |
| P-04 | Cada aba útil | USER_REQUESTED |
| P-05 | Widgets que se adaptam ao tamanho e à posição, com estilos | USER_REQUESTED |
| P-06 | Skeleton ao carregar | USER_REQUESTED |
| P-07 | Opções essenciais por widget (Pareto), como o tamanho da letra | USER_REQUESTED |

## 3. Proposta

### P-01 Abas livres
- Arrastar a aba com o mouse para reordenar. Pelo teclado: `Alt+Shift+←/→` na aba focada. `Ctrl+1…9` segue a ordem nova.
- Qualquer aba pode ser removida, inclusive as de fábrica. Fica sempre ao menos uma.
  - A remoção usa o botão de segurar (P-02) e oferece Desfazer.
  - Os dados (tarefas, notas, roteiros) ficam; sai só a composição da aba.
- Botão direito na aba abre um menu: Renomear, Ícone, Duplicar, Mover e Remover.
- Sistema > Workspaces ganha arrastar e a lixeira em todas as abas.

### P-02 Botão de segurar para confirmar
- Componente único `HoldButton`:
  - segurar por cerca de 0,8 s enche uma barra dentro do botão; soltar antes cancela;
  - teclado: segurar Enter ou Espaço;
  - leitor de tela: "segure para confirmar".
- Usado onde a ação apaga sem volta fácil:
  - remover aba;
  - excluir layout;
  - restaurar backup;
  - sair do WhatsApp/Telegram;
  - excluir tarefa, nota, projeto, rotina ou item do Creative Hub.
- Substitui o `ConfirmButton` e a página de confirmação do Ctrl+K. Onde há Desfazer, como remover widget, continua um clique.

### P-03 Gravação útil de verdade (repensado com o dono)
- **Decisão proposta sobre a câmera.** Ver a própria imagem enquanto fala tira o olhar da lente. Por isso:
  - a câmera serve para **conferir o enquadramento antes de gravar** e se esconde sozinha ao começar a gravação;
  - um botão mostra a câmera de novo, se o dono quiser;
  - imagem pela câmera virtual do OBS (getUserMedia, 30 quadros/s, a mesma imagem que será gravada); o app liga a câmera virtual pelo WebSocket.
  - Reserva: fotos da cena pelo WebSocket, cerca de 4 por segundo.
- **Funções que importam para quem grava, em ordem de valor:**

| # | Função | Por quê |
|---|---|---|
| 1 | **Teleprompter / leitura confortável**: letra de P a XXL, largura da coluna, rolagem automática com velocidade (ou manual), linha de leitura, espelhar, contagem 3-2-1. `Espaço` pausa, `↑/↓` velocidade, `←/→` bloco. Janela própria que pode ir para outro monitor, perto da lente. | Ler sem perder o olhar da lente é o que mais muda o resultado. |
| 2 | **Medidor de áudio** do microfone no OBS, com aviso de som estourado ou microfone mudo. | Erro de áudio estraga a gravação e só aparece na edição. |
| 3 | **Marcações**: `M` (ou botão) marca take bom, erro ou refazer com o tempo da gravação; a lista fica salva com o roteiro e o nome do arquivo. | Vira lista de cortes; a edição fica bem mais rápida. |
| 4 | **Gravar junto**: iniciar o teleprompter inicia a gravação no OBS, e pausar pausa. | Uma tecla em vez de duas, sem olhar para outro lugar. |
| 5 | **Checklist antes de gravar**: OBS conectado, cena, microfone com sinal, espaço em disco; durante a gravação, silencia mensageiros e avisos do app. | Evita gravar 20 min com a cena ou o microfone errado, ou com notificação no áudio. |
| 6 | **Roteiros**: tempo estimado por palavras (150/min, ajustável), blocos, importar do Creative Hub. | O roteiro vive onde se grava. |

- **Aba modelo "Gravação":** Teleprompter (grande), Controle do OBS com medidor de áudio e marcações, câmera para enquadrar e Timer.

### P-04 Cada aba útil: modelos de aba
- Ao criar uma aba, escolher um modelo ou "vazia". Também no Ctrl+K: "Nova aba a partir de modelo…".

| Modelo | Widgets |
|---|---|
| Início | Revisão do dia, Captura, Hoje, Agenda, Clima |
| Trabalho | Tarefas, Projetos, Foco, Agenda, Notas |
| Criação | Captura, Creative Hub, Quadro branco, Feeds de referência |
| Gravação | Teleprompter, Controle do OBS, Câmera, Timer |
| Live | Câmera, Chat da live, Controle do OBS, Monitor de sites |
| Pesquisa | Feeds, Cofre do Obsidian, Notas, Acesso rápido |
| Mídia | Media Center, Música |
| Casa e sistema | Casa inteligente, Temperatura e uso, Sistema, Monitor de sites |

- Instalação nova começa com Início, Trabalho, Criação, Gravação e Mídia. Para quem já usa, nada muda sozinho.
- Uma aba vazia sugere os 3 widgets mais úteis para o nome dela, com aplicar em um clique.

### P-05 Widgets que se adaptam ao espaço (estilo por tamanho)
- Cada widget mede o próprio espaço (container queries do CSS, sem custo de JavaScript) e escolhe entre três formas:
  - **compacta:** só o essencial, em uma linha ou um número grande;
  - **normal:** a forma de hoje;
  - **ampla:** colunas e detalhes.
- Exemplos:
  - **Relógio:** em espaço baixo e largo, uma linha só; em espaço alto, os números crescem até preencher.
  - **Clima:** compacto mostra temperatura e ícone; amplo mostra as próximas horas.
  - **Tarefas:** compacto esconde projeto e etiquetas; amplo mostra os detalhes ao lado.
  - **Sistema e Temperatura:** compacto mostra números; amplo mostra barras e núcleos.
- A posição conta: largura inteira favorece faixas horizontais; meia largura alta favorece listas.

### P-06 Skeleton ao carregar
- Um esqueleto com o formato do conteúdo (blocos cinza com brilho suave) no lugar de "Carregando…": widgets em lazy load, listas vindas do banco, feeds, agenda, clima e a primeira montagem da aba.
- Respeita "reduzir movimento" (sem brilho).
- Some assim que o dado chega. Se o carregamento passar de 10 s, vira a mensagem de erro com "Tentar de novo".

### P-07 Opções essenciais por widget (Pareto)
- **Contrato** ([[ADR-002-opcoes-de-widget]]): além dos `toggles` (liga/desliga), um widget pode declarar `choices` (escolha entre poucos valores, ex.: estilo, tamanho da letra, alinhamento). Elas aparecem no menu do widget, sem tela de configurações. No máximo cerca de 3 opções por widget.
- **Tamanho da letra** (P, M, G, XG) em todo widget de leitura: Notas, Teleprompter, Tarefas, Feeds, Cofre do Obsidian e Creative Hub.

| Widget | Opções essenciais propostas |
|---|---|
| Relógio | Estilo: digital / analógico / data grande. Alinhamento: centro / esquerda. Segundos. |
| Notas | Tamanho da letra. Modo leitura (sem distrações, rola sozinho). |
| Teleprompter | Tamanho da letra, velocidade, espelhar. |
| Tarefas | Tamanho da letra. Mostrar concluídas. |
| Clima | Unidade °C/°F. Mostrar próximas horas. |
| Agenda | Dias à frente: hoje / 3 / 7. |
| Timer/Foco | Duração padrão do foco. |
| Sistema / Temperatura | Mostrar: números / barras. |
| Feeds / Cofre / Creative Hub | Tamanho da letra. Densidade: compacta / confortável. |
| Controle do OBS | Mostrar medidor de áudio. Mostrar marcações. |
| Media Center | (mantém) Não iniciar sozinho. |

## 4. Pendências que entram (de versões anteriores)
| Item | Origem |
|---|---|
| Handy integrado ao instalador (adiado pelo dono na 0.7.0) | USER_REQUESTED, decidir |
| P-01a travamento de vídeo: depende do dono descrever o caso | USER_REQUESTED |
| [[BUG-001-janela-cresce-ao-reiniciar]], [[BUG-002-media-center-lista-cortada]] | abertos |
| Token do Home Assistant e senha do OBS no Cofre de Credenciais do Windows | QA 0.7.0, `AGENT_RECOMMENDATION` |

## 5. Fora desta versão (proposta)
- IA local (o dono pediu para não ter ainda).
- Edição de vídeo dentro do app.

## 6. Ordem de entrega proposta
1. **Base:** P-02, P-01, P-06 e o contrato de opções (P-07, ADR-002).
2. **Gravação:** Teleprompter, medidor de áudio, marcações, gravar junto, câmera de enquadramento, checklist (P-03).
3. **Widgets:** formas por tamanho (P-05) e opções de cada widget (P-07).
4. **Modelos de aba** (P-04), QA independente e release.

## 7. Decisões do dono (2026-12-19)
1. P-01 a P-07 aprovados.
2. Câmera: **só para enquadrar**, escondendo ao começar a gravar.
3. **As 6 funções de gravação entram.**
4. Handy: **continua adiado**.
5. Credenciais: **Cofre de Credenciais do Windows**, escolhido pensando no dono e em quem baixar do GitHub:
   - API oficial, cifrada com a conta do Windows, sem senha extra;
   - fora dos backups do app;
   - migração automática do valor antigo, que é apagado do banco;
   - ao restaurar um backup em outro PC, é preciso reconectar.
6. Entra também [[BUG-005-widget-novo-entra-largo]], relatado pelo dono.

## 8. Verificação planejada
- Testes de unidade: reordenar e remover abas (inclusive a última), modelos, tempo do roteiro, opções do contrato.
- Smoke: arrastar aba, segurar para remover, Desfazer, teleprompter rola e pausa, letra muda e persiste.
- App real (CDP + capturas): cada widget nas 3 formas (compacta, normal, ampla), skeleton visível ao carregar, câmera virtual se o OBS estiver instalado neste PC.
- Desempenho: `scripts/perf.mjs` sem piora.
- QA independente (qa-engineer) antes do release.

## 9. Andamento (2026-12-19)
Todos os itens P-01 a P-07 e o BUG-005 implementados na branch `v0.8-gravacao-abas` (não commitado).
- Testes: `npm test` 51 + cargo 24; smoke 21/21; perf 5/5 (pesado 976 MB, antes 974).
- App real com OBS falso local (sem o OBS real do dono): gravação (checklist, mudo, pausar, marcações com arquivo, câmera escondida ao gravar, teleprompter com "Gravar junto", janela própria), modelos de aba, abas livres e BUG-005.
- Não testado com OBS de verdade nem com a câmera virtual real (a câmera caiu nas fotos da cena porque a pergunta de permissão do Windows não foi respondida no teste automático).
- QA independente: REPROVAR (A1–A3, M1); corrigidos e retestados. Pendentes para o dono: M2, M5, M6, B3–B7.
- 2026-12-20: o dono pediu o release com os achados M2, M5, M6 e B3–B7 do QA pendentes; ficam como riscos conhecidos e entram no planner da 0.8.1/0.9.0.
