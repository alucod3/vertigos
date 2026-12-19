---
tags: [projeto/vertigos]
---
# Changelog — VERTIGOS

Formato baseado em Keep a Changelog. Mais recente no topo. Versões anteriores à 0.6.0 estão resumidas; o detalhe está nas notas de release no GitHub.

## [Não lançado] — 0.6.0 ([[PLANNER-0.6.0]] aprovado)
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
