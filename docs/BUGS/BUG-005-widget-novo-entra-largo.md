---
id: BUG-005
status: FIXED
severity: média
origin: USER_REQUESTED
version_found: 0.6.0
related: ADR-001-grade-react-grid-layout
tags: [projeto/vertigos]
---
# BUG-005: Widget novo entra mais largo e só se ajusta ao reabrir a aba

## Ambiente
Windows 11, janela de 1080 px de largura, aba vazia.

## Passos para reproduzir
1. Abrir uma aba vazia.
2. Adicionar um widget de meia largura.

## Esperado
O widget ocupa metade da janela (borda direita perto de 535 px).

## Observado
- O widget entra com a borda direita em 635 px.
- Saindo da aba e voltando, fica em 535 px.

## Causa raiz
- O medidor de largura da grade (`useContainerWidth`, react-grid-layout) mede e observa a caixa da grade só quando o componente monta.
- Numa aba vazia a caixa não era montada (o aviso de "vazio" ficava no lugar dela). A grade ficava com a largura padrão da biblioteca, 1280 px, maior que a janela.
- Ao reabrir a aba, ela remonta com a caixa presente e mede direito.

## Correção
`src/components/WorkspaceView.tsx`: a caixa da grade fica sempre montada; o aviso de aba vazia é desenhado dentro dela.

## Teste de regressão
Scratchpad `bug005.mjs`: largura ao adicionar = largura depois de reabrir a aba.
Resultado na 0.8.0: antes da correção 635 → 535 px (FALHA); depois 535 / 535 px (PASSA), no app real.
