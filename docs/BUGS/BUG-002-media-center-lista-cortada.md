---
id: BUG-002
status: OPEN
severity: baixa
origin: QA_IDENTIFIED
version_found: 0.6.0
related: P-03
tags: [projeto/vertigos]
---
# BUG-002: Lista do Media Center cortada com "Ajustar à tela" desligado

## Passos para reproduzir
1. Desligar "Ajustar à tela".
2. Tocar algo no Media Center (altura padrão: 16 linhas).

## Esperado
Player e lista visíveis, ou a lista rola dentro do widget.

## Observado
A lista fica cortada embaixo do player. Contorno: aumentar a altura do widget no modo ajustes.

## Causa raiz
16 linhas (~774 px) cabem o player e pouco mais. Não analisado a fundo.
