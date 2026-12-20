---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Roadmap — VERTIGOS

> Direção estratégica. O detalhe de execução da próxima versão vive no planner. **Manter sincronizado** com o planner aprovado.

| Versão | Objetivo | Status | Planner |
|---|---|---|---|
| 0.1.0 – 0.3.0 | App base, mensageiros, Ctrl+K, loja de módulos, ditado (Electron) | RELEASED | — (antes do framework) |
| 0.4.0 | Reescrita em Rust (Tauri 2) | RELEASED (só no main) | — |
| 0.5.0 / 0.5.1 | Contrato de widgets, open source (MIT); correção do instalador | RELEASED | `PLANO-0.5.md` |
| 0.6.0 | Grade de widgets nova, Kick, visual | RELEASED | [[PLANNER-0.6.0]] |
| 0.7.0 | Mídia leve, loja estilo app store, atualização automática, 8 widgets novos | RELEASED | [[PLANNER-0.7.0]] |
| 0.7.1 | Correção: menu dos widgets (BUG-004) e lixeira no modo ajustes | RELEASED | [[BUG-004-menu-do-widget-nao-abre]] |
| 0.8.0 | Abas livres, gravação útil (teleprompter, áudio, marcações, câmera para enquadrar), modelos de aba, opções por widget, credenciais no Cofre do Windows | EM ANDAMENTO (implementado, aguarda QA e release) | [[PLANNER-0.8.0]] |

Status: `BACKLOG` · `PLANNED` · `APPROVED` · `IN_PROGRESS` · `RELEASED` · `CANCELLED`.

## Notas de direção
- Motor aberto: o que for widget entra pelo contrato, sem tocar o núcleo.
- Só Windows por enquanto.
