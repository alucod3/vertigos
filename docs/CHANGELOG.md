---
tags: [projeto/vertigos]
---
# Changelog — VERTIGOS

Formato baseado em Keep a Changelog. Mais recente no topo. Versões anteriores à 0.6.0 estão resumidas; o detalhe está nas notas de release no GitHub.

## [0.8.0] — 2026-12-20
### Adicionado
- **Abas livres**: arrastar para reordenar, Alt+Shift+←/→, F2 ou duplo clique renomeia, menu do botão direito (renomear, duplicar, mover, remover). Qualquer aba pode ser removida, inclusive as de fábrica, com Desfazer; só a última fica.
- **Botão de segurar** para confirmar o que apaga (aba, layout): segurar 0,8 s, também com Enter/Espaço. Substitui o "clique de novo para confirmar".
- **Teleprompter e roteiros** (widget novo): roteiros com tempo estimado, importar de Notas e do Creative Hub, leitura com contagem 3-2-1, velocidade, tamanho, espelhar, saltar blocos, marcações Boa/Refazer (M/X), janela própria para outro monitor e "Gravar junto no OBS" (Espaço pausa a gravação, Esc para). Cada gravação fica salva no roteiro com o arquivo e as marcações, e vira uma lista de cortes copiável.
- **Controle do OBS**: confere cena, pasta, espaço livre e microfones antes de gravar (avisa microfone mudo ou ausente e pouco espaço); medidor de áudio com aviso de mudo, estouro e silêncio; pausar/continuar; marcações Boa/Refazer com o arquivo gravado; WhatsApp e Telegram ficam mudos durante a gravação.
- **Câmera (enquadramento)** (widget novo): imagem do OBS (câmera virtual a 30 quadros/s ou fotos da cena) com guia de terços ou área segura, só para enquadrar: some sozinha ao começar a gravação.
- **Modelos de aba**: Início, Trabalho, Criação, Gravação, Live, Pesquisa, Mídia, Casa e sistema. Em "Nova aba" (Sistema e Ctrl+K); uma aba vazia sugere o modelo pelo nome e três widgets. Instalações novas começam com Início, Trabalho, Criação, Gravação e Mídia; quem já usa não muda.
- **Opções essenciais por widget** ([[ADR-002-opcoes-de-widget]]): tamanho da letra em Notas, Tarefas, Feeds, Obsidian, Creative Hub, Caixa de entrada, Revisão, Projetos, Rotinas, Agenda e Chat da live; relógio digital, analógico ou data em destaque, alinhado à esquerda ou centralizado; clima em °C ou °F.
- Widgets se adaptam ao tamanho que ocupam (relógio cresce com o espaço; clima e sensores mostram detalhes quando cabe).
- Esqueleto animado enquanto abas e widgets carregam, com "Tentar de novo" se demorar mais que 10 s.
### Alterado
- Senha do OBS e token do Home Assistant passam para o Cofre de Credenciais do Windows: saem do banco e dos backups novos (são movidos sozinhos na primeira abertura). Ao restaurar um backup em outro PC é preciso conectar de novo.
- OBS mantém uma conexão aberta em vez de uma por pedido.
### Corrigido
- Widget novo numa aba vazia entrava mais largo e só se ajustava ao trocar de aba ([[BUG-005-widget-novo-entra-largo]]).
- Achados do QA ([[QA-REPORT-0.8.0]]): a janela própria do teleprompter e o editor não desfazem mais o texto nem as marcações um do outro; sair da aba no meio da leitura salva as marcações e para a gravação; "Usar o modelo" mantém os widgets da aba e tem Desfazer; a câmera desliga a câmera virtual que ligou; Música aparece na aba Mídia da instalação nova.

### Problemas conhecidos
- WhatsApp e Telegram só ficam mudos enquanto o widget Controle do OBS está na tela; gravando pela janela própria do teleprompter eles não são silenciados.
- A conferência antes de gravar não olha a cena nem se o microfone tem sinal; "Gravar junto" do teleprompter não faz a conferência.
- Testado com um OBS de teste, não com OBS e câmera virtual reais.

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
