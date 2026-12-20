---
id: BUG-004
status: FIXED
severity: alta
origin: USER_REQUESTED
version_found: 0.6.0
related: ADR-001-grade-react-grid-layout
tags: [projeto/vertigos]
---
# BUG-004: Menu de três pontinhos do widget não abre (não dá para remover)

## Ambiente
Windows 11, app instalado (0.6.0/0.7.0); qualquer workspace com widgets abaixo da primeira linha.

## Passos para reproduzir
1. Abrir um workspace com vários widgets.
2. Clicar nos três pontinhos de um widget que não esteja no topo.

## Esperado
O menu abre logo abaixo do botão, com Remover, Ocultar etc.

## Observado
Só o widget do topo parecia funcionar, e mesmo nele o menu abria cerca de 100 px abaixo do botão. Nos outros, o menu era desenhado no dobro da altura do botão (botão em y=494, menu em y=986; botão em y=881, menu em y=1760): atrás de outros widgets ou fora da tela. Sem o menu, não havia como remover o widget.

## Causa raiz
A grade (react-grid-layout, desde a 0.6.0) posiciona cada widget com `transform: translate(...)`. Um elemento `position: fixed` dentro de um ancestral com `transform` passa a ser posicionado em relação a esse ancestral, não à janela. O menu calculava a posição pela janela, e o deslocamento do widget era somado de novo.

## Correção
- `src/components/ui.tsx`: o `Menu` é desenhado num portal em `document.body`. O clique fora e o teclado continuam funcionando.
- `src/components/WidgetFrame.tsx`: no modo ajustes, cada widget mostra uma lixeira "Remover" no cabeçalho, com "Desfazer" (pedido do dono).

## Teste de regressão
- `scripts/smoke.mjs` M1: o menu de cada widget abre a no máximo 8 px do botão e dentro da janela. Smoke 21/21.
- No app real (scratchpad `menuall.mjs`): 4/4 menus a 16 px do botão, com "Remover" clicável; lixeira do modo ajustes remove (4 → 3) e oferece Desfazer.
