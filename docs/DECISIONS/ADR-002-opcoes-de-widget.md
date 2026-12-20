---
status: ACCEPTED
date: 2026-12-19
deciders: alucod3 (dono) + orchestrator
superseded_by:
tags: [adr]
---
# ADR-002: Opções de escolha no contrato de widgets

## Contexto
- O contrato de widgets (0.5.0) só tem `toggles`: opções liga/desliga no menu do widget.
- O dono pediu personalização essencial (Pareto) em cada widget: tamanho da letra, estilo (relógio analógico/digital), alinhamento ([[PLANNER-0.8.0]] P-07).
- Essas opções têm poucos valores fixos.

## Opções consideradas
1. **`choices` no manifesto, mostradas no menu do widget.**
   - Prós: declarativo, igual aos `toggles`; sem tela de configurações; quem cria widgets ganha o mesmo recurso de graça.
   - Contras: só cobre escolhas de poucos valores.
2. **Cada widget desenha sua própria tela de configurações.**
   - Prós: liberdade total.
   - Contras: cada widget com uma cara diferente; tende a acumular opções demais.

## Decisão
Opção 1. O manifesto ganha:

```ts
choices?: { key: string; label: string; options: { value: string; label: string }[]; default: string }[]
```

- O valor fica em `settings[key]`, como nos `toggles`.
- O menu do widget mostra cada escolha como um grupo com marca na opção atual.
- `fontScale` (tamanho da letra P/M/G/XG) é uma escolha comum, aplicada pelo próprio quadro do widget em widgets de leitura que a declararem.

## Justificativa
- Atende ao pedido (poucas opções, essenciais, sem telas novas).
- Não quebra widgets existentes: o campo é opcional.

## Consequências
- Positivas: personalização uniforme; documentada em `docs/WIDGETS.md`.
- Negativas / custos: escolhas que não cabem em poucos valores (ex.: um texto livre) continuam dentro do próprio widget.
- Reversibilidade: fácil (campo opcional).

## Aprovação
- [x] Aprovado pelo dono em 2026-12-19, junto com o [[PLANNER-0.8.0]].
