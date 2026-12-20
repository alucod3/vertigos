---
tags: [projeto/vertigos]
---
# Changelog — VERTIGOS

Formato baseado em Keep a Changelog. Mais recente no topo. Versões anteriores à 0.6.0 estão resumidas; o detalhe está nas notas de release no GitHub.

## [0.7.1] — 2026-12-19
### Corrigido
- Menu de três pontinhos dos widgets volta a abrir junto do botão; antes ficava atrás de outros widgets ou fora da tela e não dava para remover o widget ([[BUG-004-menu-do-widget-nao-abre]]).
### Adicionado
- Modo ajustes: lixeira no cabeçalho de cada widget para removê-lo do layout, com Desfazer.

## [0.7.0] — 2026-12-19
### Corrigido
- Twitch volta a tocar dentro do app: a tela passa a ser servida em `https://tauri.localhost` ([[BUG-003-twitch-bloqueada-no-app]]).
- Focar um widget não reinicia mais o vídeo que está tocando.
### Alterado
- WhatsApp e Telegram escondidos pedem pouca memória ao Windows (920 → 649 MB no teste) e quase não usam CPU. Opção nova no menu do widget: pausar quando escondido (544 MB).
- Widget Música lê o player do Windows direto pelo app, sem abrir o PowerShell (−105 MB).
- Mensageiros seguem o widget por eventos, sem checagem a cada 0,4 s.
- Cenário pesado (música, sistema, relógio, timer, WhatsApp e Telegram com YouTube tocando): 1254–1284 MB → 982 MB.
- Loja de módulos em abas: Descobrir, Categorias e Instalados, busca (inclusive por tipo de dado, ex.: "tarefas"), página de cada módulo com o que ele acessa, tamanho, cópias, opções, custo e uso. Esc volta um passo; setas trocam de aba.
### Adicionado
- Atualização automática: o app confere o GitHub ao abrir e a cada 6 h, baixa em segundo plano, confere a assinatura e mostra "Versão X pronta · Reiniciar agora" na barra de status (ou instala ao fechar). Vale a partir da 0.7.0; a 0.6.0 precisa ser trocada à mão uma última vez.
- 8 widgets novos (P-05 a P-12):
  - **Feeds**: RSS/Atom, canais do YouTube, subreddits, lançamentos do GitHub e Hacker News numa lista, mais recentes primeiro.
  - **Monitor de sites**: no ar ou fora, tempo de resposta e últimas checagens a cada 5 min; aviso quando cai ou volta.
  - **Casa inteligente** (Home Assistant): luzes, tomadas, ventiladores, persianas, cenas e scripts; token guardado só no app.
  - **Controle do OBS** (obs-websocket 5): cenas, gravar e live com tempo; iniciar a live pede um segundo clique.
  - **Cofre do Obsidian**: notas recentes, busca no nome e no texto, leitura no widget e "Abrir no Obsidian"; só leitura, nunca fora da pasta.
  - **Temperatura e uso**: CPU por núcleo, uso, memória e temperatura da GPU (NVIDIA pelo nvidia-smi, outras pelo contador do Windows) e a temperatura que o Windows informar, sem driver.
  - **Quadro branco** (Excalidraw): vários quadros, salvos no app; fontes servidas pelo próprio app.
  - **Chat da live**: chat da Twitch ou da Kick num widget próprio, posicionável em qualquer workspace.
- `scripts/update-manifest.mjs`: gera o `latest.json` do release.
- `scripts/perf.mjs`: teste de desempenho da mídia em 5 cenários, com limites.
- Cópia de teste (`VERTIGOS_USER_DATA`) roda ao lado do app instalado, com perfil próprio do navegador interno.

## [0.6.0] — 2026-12-19
### Adicionado
- Kick no Media Center: canal ao vivo, vídeo e clipe (`?clip=` e `/clips/<id>`) (P-02).
- Grade de 4 colunas com react-grid-layout: arrastar com prévia e reflow, alças nas bordas e no canto, Alt+setas e Alt+Shift+setas (P-03, [[ADR-001-grade-react-grid-layout]]).
### Alterado
- Visual: cabeçalho com logo e busca, abas em pílula, widgets com cantos maiores, sombra e ícone em selo, menus e avisos refinados (P-04).
- Layouts antigos (tamanho + largura) são convertidos para a grade na primeira leitura.
- Contrato de widgets: `ctx.instance` expõe `w`/`h` (colunas e linhas) no lugar de `size`/`span`.
### Corrigido
- Um widget com posição inválida não reorganiza mais o workspace inteiro; só ele vai para o primeiro espaço livre.
- Alças de redimensionar só aparecem no modo ajustes.
### Removido
- Disco virtual V: usado no build (P-01).
- `bento.ts` (layout antigo).

## [0.5.1] — 2026-12-19
### Corrigido
- Instalador passa a levar a `WebView2Loader.dll`; na 0.5.0 o app não abria.

## [0.5.0] — 2026-12-19
### Adicionado
- Contrato de widgets (`manifest.ts` + `Widget.tsx`), coleção própria por widget, licença MIT, CONTRIBUTING.
### Alterado
- Desfazer só reverte o que a ação mudou; Bloco temporário vira nota.

## [0.4.0] — 2026-12-18
### Alterado
- App reescrito em Rust com Tauri 2 (antes Electron).
