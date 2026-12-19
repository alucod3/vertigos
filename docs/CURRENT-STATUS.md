---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Status Atual

> Atualizado ao fim de **toda** sessão de trabalho. É o que o próximo agente lê para continuar.

- **Versão atual:** 0.6.0, publicada em 2026-12-19 (tag v0.6.0, main)
- **Planner ativo:** nenhum (0.6.0 COMPLETED; planner 0.7.0 ainda não feito)
- **Fase:** entre versões

## Feito na última sessão
- Planner 0.6.0, ADR-001, visual (P-04) e publicação aprovados pelo dono; 0.6.0 publicada.
- P-01 a P-04 verificados no app real por CDP: arrastar com prévia, alças só no modo ajustes, Alt+setas, persistência após reiniciar, conversão de layout da 0.5, live do Kick tocando no Media Center.
- QA independente: sem falha crítica. Corrigidos D1 (um widget inválido reorganizava tudo), D2 (recolhido esticado no modo ajustar à tela), D3 (contraste do selo de tamanho), D4 (links de páginas do Kick e clipes `/clips/<id>`), D5 (texto de "Restaurar").
- Evidência: `npm test` (40 + 15 cargo), smoke 20/20 no debug e no release, instalador `VertigOS_0.6.0_x64-setup.exe` (3,2 MB) com a WebView2Loader.dll.

## Em andamento
- Nada.

## Próximo passo
1. Fechar a versão pelo workflow de release: retrospectiva e planner 0.7.0 (DRAFT) com BUG-001, BUG-002, B-01 e D-01 a D-03.

## Bloqueios / aguardando o dono
- Decidir se `CLAUDE.md` e `.claude/settings.json` (caminhos locais do PC) entram no repositório público. Ficaram fora do commit.

## Riscos conhecidos
- D2 corrigido sem captura de tela de conferência.
- Kick VOD e clipe não testados tocando no app (só a conversão do link).
- [[BUG-001-janela-cresce-ao-reiniciar]], [[BUG-002-media-center-lista-cortada]] abertos.
