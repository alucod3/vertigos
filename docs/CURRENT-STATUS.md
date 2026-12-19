---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Status Atual

> Atualizado ao fim de **toda** sessão de trabalho. É o que o próximo agente lê para continuar.

- **Versão atual:** 0.6.0, publicada em 2026-12-19 (tag v0.6.0, main)
- **Planner ativo:** VERSIONS/0.7.0/PLANNER-0.7.0.md (APPROVED em 2026-12-19)
- **Fase:** desenvolvimento da 0.7.0

## Feito na última sessão
- 0.7.0 em desenvolvimento no branch `v0.7-midia-loja` (sem commit). Versão já em 0.7.0 nos 4 arquivos.
  - Antes: Twitch (BUG-003), mensageiros leves, música nativa, loja em abas, atualização automática (P-04).
  - Agora: 8 widgets novos (P-05 a P-12): Feeds, Monitor de sites, Casa inteligente (Home Assistant), Controle do OBS, Cofre do Obsidian, Temperatura e uso, Quadro branco (Excalidraw), Chat da live (Twitch/Kick). Backend em `web.rs`, `home.rs`, `obs.rs`, `vault.rs`, `sensors.rs`. Handy adiado pelo dono.
- Evidência: `npm test` 42 + 20 cargo; smoke 20/20; perf 5/5 (pesado 974 MB); widgets novos 15/15 no app real (scratchpad `widgets07.mjs`, capturas); cofre com pasta de teste e tentativas de sair dela recusadas.

## Em andamento
- QA independente feito: APROVAR COM RISCOS, 11 achados, 10 corrigidos e 1 parcial, retestados ([[QA-REPORT-0.7.0]]).
- Instalador assinado pronto: `VertigOS_0.7.0_x64-setup.exe` (6,1 MB) + `.sig` + `latest.json` em `src-tauri/target/.../bundle/nsis/`.
- Instalação real da atualização não testada neste PC (sobrescreveria o app do dono); só na primeira atualização publicada (0.7.0 → 0.7.1).

## Próximo passo
1. Commit no branch (com OK do dono).
2. Publicar a 0.7.0 só com OK do dono: release com o instalador, o `.sig` e o `latest.json`.

## Bloqueios / aguardando o dono
- Aprovar o visual da loja (capturas enviadas) e descrever o caso do travamento de vídeo (P-01a).
- Decidir se `CLAUDE.md` e `.claude/settings.json` (caminhos locais do PC) entram no repositório público. Ficaram fora do commit.
- Guardar cópia da chave de assinatura `%USERPROFILE%\.tauri\vertigos.key` (sem ela não há atualização automática).

## Riscos conhecidos
- D2 corrigido sem captura de tela de conferência.
- Kick VOD e clipe não testados tocando no app (só a conversão do link).
- Home Assistant e OBS testados só até a conexão (sem servidor real neste PC); temperatura da CPU depende do que o Windows expõe.
- Dependência do Excalidraw traz avisos do `npm audit` (katex, lodash-es, nanoid) sem correção compatível (a correção sugerida rebaixa o Excalidraw); impacto ainda não avaliado.
- [[BUG-001-janela-cresce-ao-reiniciar]], [[BUG-002-media-center-lista-cortada]] abertos.
