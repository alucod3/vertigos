---
version: 0.6.0
date: 2026-12-19
tags: [projeto/vertigos]
---
# VertigOS 0.6.0

## Novidades
- **Grade de widgets nova.** Arraste um widget e veja onde ele vai cair; os outros abrem espaço. Puxe as bordas ou o canto para mudar o tamanho, encaixando na grade de 4 colunas. Pelo teclado: Alt+setas move, Alt+Shift+setas redimensiona. As alças só aparecem no modo ajustes (Ctrl+Shift+L).
- **Kick no Media Center:** cole o link de um canal, vídeo ou clipe.
- **Visual renovado:** cabeçalho com busca, abas em pílula, widgets com cantos maiores e sombra, menus e avisos refinados.

## Atualizando da 0.5
Seus layouts são convertidos sozinhos na primeira abertura, na mesma ordem. Ajuste o que quiser no modo ajustes.

## Para quem cria widgets
`ctx.instance` agora traz `w` (colunas) e `h` (linhas) no lugar de `size` e `span`. No manifesto, `size` e `span` continuam como tamanho inicial.

## Problemas conhecidos
- A janela cresce alguns pixels a cada reabertura (já acontecia antes).
- Com "Ajustar à tela" desligado, a lista do Media Center fica cortada embaixo do player; aumente o widget no modo ajustes.
