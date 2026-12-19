---
status: ACCEPTED   # PROPOSED | ACCEPTED | REJECTED | SUPERSEDED | DEPRECATED
date: 2026-12-19
deciders: alucod3 (dono) + Orchestrator
superseded_by:
tags: [adr]
---
# ADR-001: Grade de widgets com react-grid-layout

## Contexto
RF-012: o dono pediu que mover e redimensionar widgets funcione como em outras plataformas, porque o método atual "não está bom ainda".

Até a 0.5.0 a tela era uma lista ordenada:
- cada widget tinha só um tamanho de altura (P/M/G/XG/máximo) e meia largura ou largura inteira;
- para mudar de lugar, era preciso soltar o widget sobre outro, sem ver onde ele ia cair;
- só o canto redimensionava, e a altura pulava entre os tamanhos fixos.

## Opções consideradas
1. **Melhorar a lista atual.** Prós: nenhuma dependência nova. Contras: não chega ao comportamento pedido (outros widgets se afastando ao vivo, prévia de onde cai, alças nas bordas, posição livre na grade). Seria preciso reescrever na mão colisão, compactação e arraste, o mesmo que a opção 2 já faz e testa.
2. **react-grid-layout 3.x (MIT).** É a grade usada por painéis como Grafana. Prós:
   - arraste com reflow ao vivo e prévia de onde o widget cai;
   - alças em qualquer borda e encaixe em células;
   - compactação vertical e funções puras (`moveElement`, `verticalCompactor`), reaproveitadas no movimento pelo teclado;
   - TypeScript e React 19.

   Contras: ~25 kB gzip a mais e uma dependência a acompanhar.
3. **Gridstack.js.** Prós: maduro. Contras: não é React; manipula o DOM por fora do React, o que conflita com o estado em `store.tsx`.

## Decisão
Opção 2 (react-grid-layout).

O layout de cada widget passa a ser `x, y, w, h`:
- a grade tem 4 colunas, e um widget ocupa ¼, ½, ¾ ou a largura inteira;
- cada linha tem 2,75 rem;
- no modo "ajustar à tela", as linhas esticam até a grade preencher a altura.

Saves antigos são convertidos na leitura (`normalizeState`), na ordem em que estavam.

## Justificativa
É o único caminho que atende o RF-012 por inteiro sem escrever um motor de grade próprio. A ferramenta é consolidada e de licença compatível (MIT), alinhada a "o que já existe antes de código novo".

## Consequências
- **Positivas:**
  - drag and drop com prévia e reflow;
  - redimensionar pelas bordas;
  - movimento e tamanho pelo teclado (Alt+setas, Alt+Shift+setas);
  - o código do layout antigo (`bento.ts`) foi apagado.
- **Negativas / custos:**
  - nova dependência;
  - o contrato de widgets muda: `ctx.instance` passa a expor `w`/`h` em vez de `size`/`span` (nenhum widget do repositório usava esses campos);
  - o manifesto mantém `size`/`span` só como tamanho inicial.
- **Reversibilidade:** difícil. Saves gravados na 0.6 já têm `x, y, w, h`; voltar exigiria uma conversão inversa.

## Aprovação
- [x] Aprovado pelo dono em 2026-12-19
