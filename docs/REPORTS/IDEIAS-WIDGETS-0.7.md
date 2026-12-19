---
date: 2026-12-19
origin: AGENT_RECOMMENDATION
tags: [projeto/vertigos, relatorio]
---
# Ideias de widgets a partir de projetos populares do GitHub

> Pedido do dono (0.7.0): sugestões para implementações futuras. **Nada aqui é escopo aprovado.**
> Estrelas, licença e última atividade lidas pela API do GitHub em 2026-12-19.
> Licença GPL/AGPL: o VertigOS é MIT, então desses projetos só usamos a **ideia** ou o **protocolo**, nunca o código.

## Recomendados primeiro
| # | Widget | Base no GitHub | ★ | Licença | Por que combina | Esforço |
|---|---|---|---|---|---|---|
| 1 | **Cofre do Obsidian**: buscar, ler e abrir notas `.md` de uma pasta escolhida | — (leitura de arquivos no Rust, com permissão da pasta) | — | — | O dono já trabalha no Obsidian; fica tudo na tela vertical | M |
| 2 | **Controle do OBS**: trocar cena, iniciar/parar gravação e live, ver status e tempo | obsproject/obs-websocket (protocolo) + obs-websocket-js | 4,4 mil / 775 | GPL-2.0 (protocolo) / MIT | Criação de conteúdo sem trocar de janela | M |
| 3 | **Quadro branco** para rascunhos, roteiros e diagramas | excalidraw/excalidraw | 137,7 mil | MIT | Componente React pronto; carregado só quando o widget abre | M |
| 4 | **Feeds**: RSS, Hacker News, Reddit, novos vídeos de canais do YouTube, lançamentos do GitHub | ideia do glanceapp/glance | 38,7 mil | AGPL-3.0 (só ideia) | Glance é o painel de widgets mais popular do GitHub; tudo leitura | M |
| 5 | **IA local**: resumir, reescrever e perguntar, sem nuvem | ollama/ollama (API em localhost) | 190,8 mil | MIT | Privado e gratuito; liga com Notas e Captura | M |

## Outras boas opções
| Widget | Base no GitHub | ★ | Licença | Observação | Esforço |
|---|---|---|---|---|---|
| Monitor de sites e serviços (no ar / fora do ar) | louislam/uptime-kuma (API) ou ping próprio | 95,7 mil | MIT | Ping próprio no Rust dispensa instalar algo | P |
| Casa inteligente (luzes, tomadas, cenas) | home-assistant/core (API REST) | 93 mil | Apache-2.0 | Token guardado no Rust, nunca na tela | M |
| Diagramas e fórmulas dentro de Notas | mermaid-js/mermaid | 91,6 mil | MIT | Carregar só quando a nota tiver diagrama | P |
| Notas com formatação rica | ueberdosis/tiptap · meta/lexical | 39,3 mil · 24,1 mil | MIT | Troca o editor atual; precisa migrar o texto salvo | M |
| Agenda em mês/semana | fullcalendar/fullcalendar | 20,8 mil | MIT | Complementa a Agenda atual (lista) | M |
| Tempo de uso e foco por programa | ActivityWatch/activitywatch (API local) | 20,1 mil | MPL-2.0 | Exige o ActivityWatch instalado | P |
| Histórico da área de transferência | ideia do hluk/CopyQ + 1Password/arboard no Rust | 12,8 mil / 1 mil | GPL-3.0 (ideia) / Apache-2.0 | Dado sensível: liga/desliga explícito e lista de exclusões | M |
| Temperatura e uso de CPU/GPU | LibreHardwareMonitor | 9,7 mil | MPL-2.0 | Alguns sensores pedem administrador | M |
| GitHub: PRs, issues e notificações | octokit/octokit.js | 7,9 mil | MIT | Token no Rust | P |
| Chat da Twitch/Kick ao lado da live | tmijs/tmi.js ou IRC direto | 1,6 mil | MIT | tmi.js parado desde 2025-11; IRC direto é simples | P |

## Descartados por ora
- **tldraw** (51,9 mil): licença própria com marca d'água; Excalidraw cobre o caso.
- **Open WebUI** (161,5 mil): é um app inteiro; o widget de IA local fala direto com o Ollama.
- **LibreTranslate** (18 mil, AGPL): precisa de servidor próprio.
- **LibreSpeed** (15,4 mil): precisa de servidor de teste.
