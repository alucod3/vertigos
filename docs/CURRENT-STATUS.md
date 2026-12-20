---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Status Atual

> Atualizado ao fim de **toda** sessão de trabalho. É o que o próximo agente lê para continuar.

- **Versão atual:** 0.8.0, publicada em 2026-12-20 (tag v0.8.0, main 332a71a; release Latest com instalador, `.sig` e `latest.json`)
- **Planner ativo:** nenhum. PLANNER-0.8.0 COMPLETED; o da próxima versão ainda não foi gerado.
- **Fase:** 0.8.0 publicada. QA independente reprovou (A1–A3); corrigidos e retestados. O dono pediu o release com M2, M5, M6 e B3–B7 pendentes ([[QA-REPORT-0.8.0]]).

## Feito na última sessão
- P-01 abas livres (arrastar, teclado, menu, remover qualquer uma com Desfazer), P-02 botão de segurar.
- P-03 gravação: Teleprompter e roteiros (widget novo, janela própria, "Gravar junto no OBS"), Controle do OBS com checklist, medidor, marcações e mensageiros mudos, Câmera (enquadramento) que some ao gravar.
- P-04 modelos de aba; instalações novas com aba Gravação.
- P-05/P-07 opções por widget (`choices`, tamanho da letra, relógio, clima °C/°F) e widgets que se adaptam ao tamanho; P-06 skeleton.
- Senha do OBS e token do Home Assistant no Cofre de Credenciais do Windows, com migração automática do banco.
- [[BUG-005-widget-novo-entra-largo]] corrigido.
- Evidência: `npm test` 52 + cargo 24; smoke 21/21; perf 5/5 (pesado 976 MB); testes no app real com OBS falso local (scripts no scratchpad da sessão: rec08, tpl08, tabs08, bug005, opts08).

## Em andamento
- Nada.

## Próximo passo
1. Gerar o planner DRAFT da próxima versão (release-planner) com M2, M5, M6, B3–B7 do QA, Handy, P-01a, BUG-001 e BUG-002.
2. Testar com o OBS real do dono (só com ele presente): câmera virtual, medidor, gravação e mensageiros mudos.
3. Confirmar a atualização automática real: quem está na 0.7.x deve ver "Versão 0.8.0 pronta".

## Bloqueios / aguardando o dono
- A loja foi publicada sem aprovação explícita do visual. Descrever o caso do travamento de vídeo (P-01a).
- Decidir se `CLAUDE.md` e `.claude/settings.json` (caminhos locais do PC) entram no repositório público. Ficaram fora do commit.
- Guardar cópia da chave de assinatura `%USERPROFILE%\.tauri\vertigos.key` (sem ela não há atualização automática).
- `qa-wb.png` solto na raiz do repositório: apagar (não entra no commit).

## Riscos conhecidos
- Gravação, medidor e câmera testados só com um OBS falso; a câmera virtual real e a pergunta de permissão da câmera do Windows não foram testadas.
- Backups antigos (até a 0.7.1) ainda têm a senha do OBS e o token do Home Assistant em texto no banco.
- WhatsApp/Telegram mudos durante a gravação: testado só o comando, não com som real tocando.
- D2 corrigido sem captura de tela de conferência.
- Kick VOD e clipe não testados tocando no app (só a conversão do link).
- Home Assistant e OBS sem servidor real neste PC; temperatura da CPU depende do que o Windows expõe.
- Avisos do `npm audit` vindos do Excalidraw (katex, lodash-es, nanoid) sem correção compatível; impacto não avaliado.
- [[BUG-001-janela-cresce-ao-reiniciar]], [[BUG-002-media-center-lista-cortada]] abertos.
