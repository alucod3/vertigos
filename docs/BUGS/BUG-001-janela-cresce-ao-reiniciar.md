---
id: BUG-001
status: OPEN
severity: média
origin: QA_IDENTIFIED
version_found: 0.6.0 (já existia antes)
related: QA da 0.6.0
tags: [projeto/vertigos]
---
# BUG-001: A janela cresce a cada reinício

## Ambiente
Windows 11, app de teste 0.6.0 (debug), dados em pasta temporária.

## Passos para reproduzir
1. Abrir e fechar o app várias vezes sem mexer na janela.

## Esperado
Mesmo tamanho a cada abertura.

## Observado
Ganha 16×9 px por reinício: 1080×1920 → 1096×1929 → 1112×1938 → 1128×1947. No monitor vertical acaba passando da tela.

## Causa raiz
Provável: `src-tauri/src/lib.rs:171-172` salva `outer_size` e o valor volta como tamanho interno. Não confirmado.

## Correção
—

## Teste de regressão
—
