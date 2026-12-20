---
version: 0.8.0
date: 2026-12-19
qa: qa-engineer
recommendation: REPROVAR (QA); bloqueantes corrigidos e retestados pelo desenvolvedor, ver Reteste
tags: [projeto/vertigos]
---
# QA Report — 0.8.0

## Escopo testado
- Branch `v0.8-gravacao-abas`, mudanças ainda não commitadas.
- Exe testado: `src-tauri\target\x86_64-pc-windows-gnullvm\release\vertigos.exe` de 23:20. Nenhum fonte é mais novo que ele.
- Itens do [[PLANNER-0.8.0]] verificados contra os critérios de aceite:
  - P-01 abas livres;
  - P-02 botão de segurar;
  - P-03 gravação: teleprompter, janela própria, OBS, câmera, medidor, marcações, mensageiros;
  - P-04 modelos de aba;
  - P-05 e P-07: formas por tamanho e `choices`;
  - P-06 skeleton;
  - [[BUG-005-widget-novo-entra-largo]];
  - credenciais no Cofre ([[ADR-002-opcoes-de-widget]] para o contrato).
- Revisão de código de todos os arquivos listados no `git status`.
- Testes no app real, sempre com `VERTIGOS_USER_DATA` temporário e o OBS falso (`mockobs.mjs`).

## Testes executados
| Tipo | Comando / procedimento | Resultado |
|---|---|---|
| Unitários | `npm test` (node:test) | 51/51 |
| Unitários | `cargo test` com as variáveis do llvm-mingw | 24/24 (inclui `secrets::round_trip_and_delete` e `migrate_moves_old_secrets_out_of_the_database`) |
| Integração | `node scripts/smoke.mjs <exe>` | 21/21 |
| App real | `qa08a.mjs` (abas, segurar, modelos) | 13 verificações, 4 achados |
| App real | `qa08b.mjs` (gravação com OBS falso na porta 4477, janela do teleprompter por CDP) | 10 verificações, 7 achados (1 inconclusivo) |
| App real | `qa08c.mjs` (espião de IPC, modelo Mídia numa aba vazia) | espião bloqueado: `invoke` não é gravável |
| Desempenho | não repetido; o exe é o mesmo do perf 5/5 do desenvolvedor | — |

Scripts e logs no scratchpad: `C:\Users\DOOM\AppData\Local\Temp\claude\s\435796688816\scratchpad\qa08a.mjs`, `qa08b.mjs`, `qa08c.mjs`, `qa08-npmtest.log`, `qa08-smoke.log`.

## Verificação dos critérios de aceite
| Item | Critério | Evidência | Resultado |
|---|---|---|---|
| P-01 | Arrastar e `Alt+Shift+←/→` reordenam; `Ctrl+1…9` segue a ordem | `tabs08.mjs` do desenvolvedor; código revisado | OK |
| P-01 | Remover qualquer aba, ao menos uma fica, com Desfazer | `qa08a`: segurar Enter 1 s remove Criação; Desfazer volta | OK |
| P-01 | F2 e duplo clique renomeiam; Esc cancela | `qa08a`: Esc cancelou "XYZ" | OK |
| P-01 | Menu: Renomear, Ícone, Duplicar, Mover e Remover | `qa08a`: o menu não tem "Ícone" | Parcial (B3) |
| P-01 | A remoção usa o botão de segurar | Menu e Ctrl+K removem com um clique | Parcial (B3) |
| P-02 | Segurar cerca de 0,8 s; soltar antes cancela; teclado Enter/Espaço | `qa08a`: Enter 250 ms não remove, 1 s remove | OK |
| P-02 | Leitor de tela: "segure para confirmar" | Um click sintético não age: o leitor de tela não tem como confirmar | Falha (B2) |
| P-02 | Usado em backup, mensageiros, tarefas e outros | Backup e mensageiros usam diálogo do sistema; o resto tem Desfazer | Desvio aceitável (B6) |
| P-03 | Teleprompter: letra, coluna, rolagem, linha de leitura, espelho, 3-2-1, teclas | Código revisado; `rec08` do desenvolvedor | OK |
| P-03 | Janela própria | Abre (`qa08b`), mas sobrescreve dados | Falha (A1, A2) |
| P-03 | Medidor de áudio com avisos | Funciona; mostra um falso "Nenhum microfone" ao montar | OK com B1 |
| P-03 | Marcações salvas com o roteiro e o arquivo | Perdidas ao trocar de aba no meio da leitura | Falha (A3) |
| P-03 | Gravar junto: iniciar, pausar e parar o OBS | `qa08b`: iniciou o OBS | OK, mas pula o checklist (M5) |
| P-03 | Checklist: OBS, cena, microfone com sinal, disco; silencia mensageiros | Não confere cena nem sinal; deixa de silenciar fora da aba do OBS | Parcial (M2, M5) |
| P-03 | Câmera só para enquadrar, some ao gravar | `rec08` do desenvolvedor OK; a câmera virtual fica ligada | OK com M3 |
| P-03 | Roteiros: 150/min ajustável, blocos, importar do Creative Hub | Ritmo fixo em 150 | Parcial (B5) |
| P-04 | Instalação nova com Início, Trabalho, Criação, Gravação e Mídia | `qa08a`: abas certas, mas a Música da aba Mídia fica oculta | Falha (M4) |
| P-04 | Para quem já usa, nada muda | `qa08a`: estado com 5 abas antigas mantido | OK |
| P-04 | Aba vazia sugere modelo e 3 widgets | Funciona; apaga widgets ocultos sem Desfazer | Falha (M1) |
| P-05 | Formas compacta, normal e ampla por widget | Só Relógio, Clima e Sensores escondem partes; não há forma "ampla" | Parcial (M6) |
| P-06 | Skeleton no lugar de "Carregando…", com Tentar de novo após 10 s | Feito; "Tentar de novo" só onde há `onRetry`; o diálogo Importar ainda diz "Carregando…" | OK com ressalva |
| P-07 | `choices` no menu; letra P/M/G/XG nos widgets de leitura | Feito (zoom no `.wf-body`) | OK |
| P-07 | Opções da tabela do planner | Faltam várias (lista em M6) | Parcial (M6) |
| BUG-005 | Largura ao adicionar igual à largura ao reabrir | `bug005.mjs` do desenvolvedor 535/535; código revisado | OK |
| Credenciais | Cofre do Windows, migração e apagar do banco | `cargo test` passou; a migração roda antes do backup diário | OK com B7 |

## Falhas encontradas

### A1 — Alta — A janela própria do teleprompter desfaz o texto corrigido na janela principal
- **Arquivo:** `src/components/PrompterWindow.tsx:242-251`. A janela lê o roteiro uma vez (`latest.current`) e cada mudança de velocidade, letra ou espelho grava o registro inteiro a partir dessa cópia.
- **Passos:**
  1. Abrir o roteiro na janela própria.
  2. Corrigir o texto na janela principal (ou ele mudar por outro caminho).
  3. Na janela própria, apertar ↑.
- **Esperado:** o texto corrigido fica.
- **Observado:** o texto volta ao que era quando a janela abriu. `qa08b` 4a: "Bloco 1. Frase de teste…" no lugar de "TEXTO CORRIGIDO…".

### A2 — Alta — Editar o roteiro na janela principal apaga as marcações gravadas na janela própria
- **Arquivos:**
  - `src/widgets/teleprompter/Widget.tsx:85-87`: o rascunho do editor guarda `data` inteiro, de quando abriu, e `patch` grava esse `data`.
  - `src/widgets/teleprompter/Widget.tsx:40`: depois de "Abrir em janela própria", o widget volta ao editor do mesmo roteiro. É exatamente o cenário do achado.
- **Passos:**
  1. Ler um roteiro e clicar em "Abrir em janela própria". A principal fica no editor.
  2. Na janela própria: Espaço, M e Esc.
  3. Na principal, digitar uma palavra no texto.
- **Observado:** takes 1 depois de gravar, 0 depois de editar (`qa08b` 4b). As preferências também são desfeitas.

### A3 — Alta — Trocar de aba durante a leitura perde as marcações e deixa o OBS gravando sem aviso
- **Arquivos:**
  - `src/App.tsx:180`: só a aba ativa fica montada (`key={ws.id}`).
  - `src/widgets/teleprompter/Prompter.tsx`: não salva o take nem para o OBS ao desmontar.
- **Passos:**
  1. Ler com "Gravar junto": Espaço, M e X.
  2. Clicar em outra aba, ou usar Ctrl+2 ou Ctrl+Tab.
  3. Voltar.
- **Observado:**
  - takes salvos: 0, com o OBS ainda gravando;
  - ao voltar, a lista de roteiros aparece sem nenhuma indicação de que a gravação continua (`qa08b` 3).
- Atinge a função 3 do P-03 (marcações) e a regra de negócio "nenhuma perda de dados".

### M1 — Média — "Usar o modelo" numa aba vazia apaga widgets ocultos, sem Desfazer
- **Arquivos:**
  - `src/components/WorkspaceView.tsx:169`: `dispatch` direto, não `undoable`.
  - `src/state/model.ts:350`: substitui `widgets` inteiro.
- **Passos:**
  1. Ter uma aba cujos widgets estão todos ocultos, ou de um módulo removido. Ela aparece como "está vazia".
  2. Clicar em "Usar o modelo …".
- **Observado:** a nota oculta (com suas opções) some do estado; não há Desfazer (`qa08a` 4).

### M2 — Média — Os mensageiros voltam a tocar no meio da gravação
- **Arquivo:** `src/widgets/obs/Widget.tsx:33-39`. O silêncio depende do widget do OBS montado e visível: o efeito de limpeza chama `quiet(false)` ao desmontar.
- **Casos:**
  - Gravar pelo OBS e trocar de aba: devolve o som com o OBS ainda gravando.
  - Gravar pela janela própria do teleprompter, ou numa aba sem o widget do OBS: nunca silencia.
- **Evidência:** leitura de código. Em tempo de execução não foi possível espionar o IPC (`__TAURI_INTERNALS__.invoke` não é gravável), e não há mensageiro logado neste PC.

### M3 — Média — A câmera liga a câmera virtual do OBS e não desliga
- **Arquivo:** `src/widgets/camera/Widget.tsx:36`: `StartVirtualCam` sem `StopVirtualCam` correspondente.
- **Passos:** Mostrar câmera, depois Esconder e sair da aba.
- **Observado:** a câmera virtual continua ligada no OBS (`qa08b` 5). Muda o estado do OBS do usuário em silêncio e gasta recursos durante a gravação.

### M4 — Média — Instalação nova: a aba Mídia mostra só o Media Center
- **Arquivo:** `src/state/model.ts:133-135`. O modelo Mídia inclui `music`, mas a instalação nova põe `music` em `removed` sem passar por `withInstalled`.
- **Observado:** a aba Mídia mostra 1 widget de 2 (`qa08a` 1). A Música fica guardada e oculta.
- Por contraste, "Usar o modelo Mídia" numa aba vazia reinstala a Música (`qa08c`).

### M5 — Média — O checklist não cobre o que o planner pede, e "Gravar junto" o pula
- **Arquivos:**
  - `src/widgets/shared/recording.ts:61-67`: só confere microfone ausente ou mudo e disco. Não confere a cena (ela só aparece quando já há outro problema) nem se o microfone tem sinal.
  - `src/widgets/teleprompter/Prompter.tsx:86`: chama `StartRecord` direto, sem `obs_check`. É o caminho principal da aba Gravação.

### M6 — Média — P-05 e P-07 entregues em parte
- **P-05:**
  - Só Relógio (formas reais), Clima e Sensores (escondem partes com `wf-if-roomy`) se adaptam.
  - Não há forma "ampla" em nenhum widget. Tarefas não muda.
- **P-07, opções da tabela que faltam:**
  - Notas: modo leitura;
  - Tarefas: mostrar concluídas;
  - Clima: próximas horas;
  - Agenda: dias à frente (recebeu tamanho da letra);
  - Timer: duração padrão;
  - Sistema/Temperatura: números/barras;
  - Feeds, Cofre e Creative Hub: densidade;
  - OBS: mostrar marcações.
- Registrar com o dono o que fica para a 0.8.x, para não parecer entregue.

### B1 — Baixa — Medidor: falso "Nenhum microfone no OBS" ao abrir
- **Arquivo:** `src-tauri/src/obs.rs:289`: `inputs.clear()` devolve lista vazia antes de a thread conectar. `src/widgets/obs/Widget.tsx:176` trata vazio como "sem microfone".
- **Observado:** o aviso apareceu 1 vez com o microfone presente (`qa08b` 1).
- Com o OBS fechado no meio da sessão, o mesmo ciclo alterna erro e esse aviso, e tenta reconectar a cada leitura.

### B2 — Baixa — O botão de segurar não funciona com leitor de tela
- **Arquivo:** `src/components/ui.tsx:145-170`. Não há `onClick`. O modo de navegação do NVDA e do Narrador envia click, não keydown, então nada acontece (`qa08a` 3).
- Em Sistema > Abas e em Layouts não há outro caminho.

### B3 — Baixa — Menu da aba sem "Ícone"; Remover do menu e do Ctrl+K sem segurar
- **Arquivo:** `src/components/WorkspaceTabs.tsx:127-133`.
- O menu não tem "Ícone" (`qa08a` 6). "Remover aba" age com um clique; o Ctrl+K também (`palette-pages.tsx`).
- Há Desfazer, mas é diferente do P-01 ("a remoção usa o botão de segurar").

### B4 — Baixa — Câmera abre primeiro a câmera padrão do Windows
- **Arquivo:** `src/widgets/camera/Widget.tsx:37`: `getUserMedia({ video: true })` antes de escolher a câmera do OBS.
- Acende a webcam física. Se o OBS estiver usando a webcam, pode falhar e cair para as fotos da cena.
- Não testado com webcam real.

### B5 — Baixa — Roteiros e marcações menores que o planner
- Ritmo fixo em 150 palavras/min, sem ajuste (`recording.ts:24`).
- Marcações só de 2 tipos (Boa e Refazer). O planner cita bom, erro e refazer.

### B6 — Baixa — Desvio do P-02
- "Restaurar backup" e "Sair do WhatsApp/Telegram" seguem com o diálogo do sistema, não com o botão de segurar.
- Tarefas, notas, projetos, rotinas e Creative Hub seguem com um clique e Desfazer. Está coerente com "onde há Desfazer continua um clique".

### B7 — Baixa (risco) — Segredos antigos ainda no disco
- A migração apaga do banco, mas os backups diários de até 7 dias feitos na 0.7 seguem com a senha do OBS e o token do HA em texto.
- As páginas livres do SQLite também podem guardar o valor até serem reaproveitadas (não há `secure_delete`).

### Notas sem severidade
- Clima em °F mostra o vento em km/h.
- O diálogo "Importar roteiro" ainda diz "Carregando…" (`teleprompter/Widget.tsx:165`).

## Correções verificadas
- Nenhuma correção desta rodada (achados novos). BUG-005 conferido só por código e pela evidência do desenvolvedor.

## Riscos remanescentes
- Os da 0.7.0 continuam: `npm audit` do Excalidraw, Kick VOD não testado, HA e OBS reais não testados.
- Fechar a janela do teleprompter pelo X do Windows durante a gravação tem o mesmo efeito do A3. Não testado, deduzido do código.
- Abrir outra janela própria fecha a anterior, inclusive no meio da gravação (`lib.rs`, `prompter_open`).
- Uma só conexão ao OBS (`CONN`) atende status, prévia a 4/s e checklist em fila. Um OBS que não responde segura cada chamada por até 4 s.

## Não testado (e por quê)
- OBS real e câmera virtual real: regra de não tocar no OBS do dono. Só o OBS falso, que não tem senha, não manda vídeo e não testa a webcam física.
- Silenciar mensageiros em tempo de execução: não há WhatsApp/Telegram logado, e o IPC não pôde ser espionado.
- Cofre de Credenciais no app real com senha: os testes usaram senha vazia, que não grava. Ficou coberto pelo `cargo test`.
- Migração de um banco 0.7 real com senha em texto: só pelo teste de unidade.
- Arrastar pelo mouse e o desempenho: não repetidos; o exe é o mesmo da evidência do desenvolvedor (`tabs08` 12/12, perf 5/5).
- Teleprompter em outro monitor e tela cheia: um monitor só.

## Limpeza
- Processos: só os `vertigos.exe` que os scripts iniciaram foram encerrados. O do dono (PID 7000, `%LOCALAPPDATA%\VertigOS`) não foi tocado.
- Cofre: `cmdkey /list` não mostra nenhuma credencial VertigOS antes nem depois dos testes.
- Pastas de dados temporárias destes testes apagadas.

## Recomendação
**REPROVAR** até corrigir A1, A2 e A3: os três perdem dados do usuário (texto do roteiro e marcações) justamente na função nova principal (gravação).

São correções pequenas:
- A1: reler o registro antes de gravar.
- A2: o editor mesclar só `body` sobre o `data` atual.
- A3: salvar o take e avisar, ou parar o OBS, ao desmontar.

Corrigir também o M1 (Desfazer em "Usar o modelo"). Depois, retestar com `qa08b.mjs` e `qa08a.mjs`. M2 a M6 e os achados baixos podem ir para o dono aceitar como risco ou para a 0.8.x.

## Reteste após correções (2026-12-19, desenvolvedor)
Novo exe, `qa08a`, `qa08b` e `qa08c` de novo, `npm test` 52, smoke 21/21, nenhuma credencial de teste no Cofre.

| Achado | Correção | Reteste |
|---|---|---|
| A1 | A janela própria relê o registro antes de cada gravação e acompanha as mudanças da principal (`PrompterWindow.tsx`). | PASSA: o texto corrigido na principal se mantém |
| A2 | O editor grava só título e texto, mesclados sobre o registro guardado (`teleprompter/Widget.tsx`, Editor). | PASSA: 1 take depois de gravar, 1 depois de editar |
| A3 | Sair no meio da leitura encerra o take como o Esc: para a gravação que o teleprompter iniciou e salva as marcações com o arquivo (`Prompter.tsx`). | PASSA: take salvo, OBS parado |
| M1 | "Usar o modelo" mantém os widgets que a aba já tinha (ocultos também) e oferece Desfazer. Teste de unidade novo. | PASSA |
| M3 | A câmera desliga a câmera virtual que ela mesma ligou. | PASSA |
| M4 | Música sai da lista de removidos da instalação nova. Teste: nada mostrado numa instalação nova começa oculto. | PASSA |
| B1 | O aviso "Nenhum microfone" espera 2,5 s pela lista do medidor. | PASSA: 0 vezes |
| B2 | Clique sem ponteiro e sem tecla (leitor de tela) confirma. Mouse e teclado continuam precisando segurar. | PASSA |

Pendentes para o dono decidir (aceitar como risco ou deixar para a 0.8.x): M2 (mensageiros mudos só enquanto o widget do OBS está na tela), M5 (checklist sem cena nem sinal do microfone; "Gravar junto" sem checklist), M6 (P-05/P-07 parciais), B3 (sem "Ícone" no menu da aba), B4, B5, B6, B7.
