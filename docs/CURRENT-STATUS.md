---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Status Atual

> Atualizado ao fim de **toda** sessão de trabalho. É o que o próximo agente lê para continuar.

- **Versão atual:** 0.7.1, publicada em 2026-12-19 (tag v0.7.1, main; release Latest com instalador, `.sig` e `latest.json`)
- **Planner ativo:** nenhum. Próximo: planner DRAFT da 0.8.0 (release-planner).
- **Fase:** 0.7.0 publicada.

## Feito na última sessão
- 0.7.0 fechada: 8 widgets novos (P-05 a P-12), atualização automática (P-04), loja em abas, mensageiros e música mais leves, Twitch corrigida. Handy adiado pelo dono.
- QA independente: APROVAR COM RISCOS, 11 achados, 10 corrigidos e 1 parcial, retestados ([[QA-REPORT-0.7.0]]).
- Evidência: `npm test` 42 + 20 cargo; smoke 20/20; perf 5/5 (pesado 974 MB); widgets novos 15/15 no app real.
- Publicado: commit b89d4b2 na main, tag v0.7.0, release https://github.com/alucod3/vertigos/releases/tag/v0.7.0. O `latest.json` do release responde com a 0.7.0.

## Em andamento
- Nada. 0.7.1 publicada com [[BUG-004-menu-do-widget-nao-abre]] corrigido (smoke 21/21, npm test 42 + 20).

## Próximo passo
1. Gerar o planner DRAFT da 0.8.0 (release-planner) com o que ficou pendente: Handy, P-01a, BUG-001, BUG-002 e os riscos do QA.
2. Confirmar a atualização automática real: quem está na 0.7.0 deve ver "Versão 0.7.1 pronta" (o dono está na 0.6.0 e instala à mão).

## Bloqueios / aguardando o dono
- A loja foi publicada sem aprovação explícita do visual. Descrever o caso do travamento de vídeo (P-01a).
- Decidir se `CLAUDE.md` e `.claude/settings.json` (caminhos locais do PC) entram no repositório público. Ficaram fora do commit.
- Guardar cópia da chave de assinatura `%USERPROFILE%\.tauri\vertigos.key` (sem ela não há atualização automática).

## Riscos conhecidos
- D2 corrigido sem captura de tela de conferência.
- Kick VOD e clipe não testados tocando no app (só a conversão do link).
- Home Assistant e OBS testados só até a conexão (sem servidor real neste PC); temperatura da CPU depende do que o Windows expõe.
- Dependência do Excalidraw traz avisos do `npm audit` (katex, lodash-es, nanoid) sem correção compatível (a correção sugerida rebaixa o Excalidraw); impacto ainda não avaliado.
- [[BUG-001-janela-cresce-ao-reiniciar]], [[BUG-002-media-center-lista-cortada]] abertos.
