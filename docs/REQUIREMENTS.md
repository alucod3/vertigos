---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Requisitos — VERTIGOS

> Levantados do app existente ao adotar o framework (0.6.0). Versão = primeira versão que entregou.

## Funcionais
| ID | Requisito (comportamento observável) | Prioridade | Origem | Versão |
|---|---|---|---|---|
| RF-001 | O usuário organiza widgets em workspaces e troca entre eles (Ctrl+1…9) | Must | USER_REQUESTED | 0.1.0 |
| RF-002 | Ctrl+K abre a paleta para buscar, criar e organizar (widgets, workspaces, registros, calculadora) | Must | USER_REQUESTED | 0.2.0 |
| RF-003 | Widgets são instalados e removidos numa loja de módulos | Must | USER_REQUESTED | 0.3.0 |
| RF-004 | O usuário move e redimensiona widgets num modo ajustes; o layout fica bloqueado fora dele | Must | USER_REQUESTED | 0.3.0 |
| RF-005 | Media Center toca YouTube, Twitch, Spotify, podcasts e arquivos locais dentro do app | Must | USER_REQUESTED | 0.1.0 |
| RF-006 | Playlist do YouTube/Spotify continua tocando enquanto o usuário trabalha e troca de workspace | Must | USER_REQUESTED | 0.3.0 |
| RF-007 | WhatsApp e Telegram dentro do app | Must | USER_REQUESTED | 0.2.0 |
| RF-008 | Ditado no sistema todo (Handy, Ctrl+Espaço), como função e não widget | Must | USER_REQUESTED | 0.3.0 |
| RF-009 | Integração com Google Agenda (iCal) | Must | USER_REQUESTED | ≤ 0.2.0 |
| RF-010 | Terceiros criam widgets novos só adicionando uma pasta (contrato documentado) | Must | USER_REQUESTED | 0.5.0 |
| RF-011 | Media Center aceita links do Kick (canal ao vivo, vídeo, clipe) | Must | USER_REQUESTED | 0.6.0 |
| RF-012 | Mover e redimensionar widgets funciona como em plataformas de painéis consolidadas: arrastar com os outros abrindo espaço, encaixe em grade, alças nas bordas | Must | USER_REQUESTED | 0.6.0 |
| RF-013 | Visual mais bonito e intuitivo | Must | USER_REQUESTED | 0.6.0 |

## Não funcionais
| ID | Requisito (com valor concreto) | Origem |
|---|---|---|
| RNF-001 | Toda gravação confirma persistência antes de mostrar "salvo"; backup diário com recuperação automática | USER_REQUESTED |
| RNF-002 | Texto passa WCAG AA (4,5:1) em todos os temas | AGENT_RECOMMENDATION (adotado na 0.3.0) |
| RNF-003 | Instalador pequeno (0.5.0: 3,2 MB) | AGENT_RECOMMENDATION |
| RNF-004 | Widgets cabem na tela sem rolar no modo "ajustar à tela" | USER_REQUESTED |

## Restrições técnicas
- Windows 10/11 x64 com WebView2.
- IPC validado no Rust; webviews de terceiros sem acesso aos comandos; caminhos locais validados; nada de comandos vindos de conteúdo externo.

## Critérios de aceite gerais
- `npm test` passa (tsc, node:test, cargo test) e `scripts/smoke.mjs` passa no app compilado.
- Nada publicado (push no main, tag, release) sem aprovação do dono.

## Glossário
| Termo | Significado |
|---|---|
| Workspace | Aba com um conjunto de widgets |
| Modo ajustes | Estado em que o layout pode ser alterado (Ctrl+Shift+L) |
| Manifesto | `src/widgets/<id>/manifest.ts`: o que o widget declara usar |
