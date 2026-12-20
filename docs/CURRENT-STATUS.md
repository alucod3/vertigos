---
updated: 2026-12-19
tags: [projeto/vertigos]
---
# Status Atual

> Atualizado ao fim de **toda** sessão de trabalho. É o que o próximo agente lê para continuar.

- **Versão atual:** 0.7.1, publicada em 2026-12-19 (tag v0.7.1, main; release Latest com instalador, `.sig` e `latest.json`)
- **Planner ativo:** VERSIONS/0.8.0/PLANNER-0.8.0.md (APPROVED em 2026-12-19, com as decisões do dono na seção 7)
- **Fase:** 0.8.0 implementada na branch `v0.8-gravacao-abas`, nada commitado. QA independente reprovou (A1–A3 perda de dados); bloqueantes corrigidos e retestados ([[QA-REPORT-0.8.0]]). Aguarda o dono.

## Feito na última sessão
- P-01 abas livres (arrastar, teclado, menu, remover qualquer uma com Desfazer), P-02 botão de segurar.
- P-03 gravação: Teleprompter e roteiros (widget novo, janela própria, "Gravar junto no OBS"), Controle do OBS com checklist, medidor, marcações e mensageiros mudos, Câmera (enquadramento) que some ao gravar.
- P-04 modelos de aba; instalações novas com aba Gravação.
- P-05/P-07 opções por widget (`choices`, tamanho da letra, relógio, clima °C/°F) e widgets que se adaptam ao tamanho; P-06 skeleton.
- Senha do OBS e token do Home Assistant no Cofre de Credenciais do Windows, com migração automática do banco.
- [[BUG-005-widget-novo-entra-largo]] corrigido.
- Evidência: `npm test` 52 + cargo 24; smoke 21/21; perf 5/5 (pesado 976 MB); testes no app real com OBS falso local (scripts no scratchpad da sessão: rec08, tpl08, tabs08, bug005, opts08).

## Em andamento
- Nada. Pendentes do QA para o dono decidir: M2, M5, M6, B3–B7 (seção Reteste do relatório).

## Próximo passo
1. Dono decide os achados pendentes do QA (aceitar como risco ou corrigir antes).
2. Commit na branch, merge na main e release 0.8.0, cada passo só com aprovação do dono.
3. Testar com o OBS real do dono (só com ele presente): câmera virtual, medidor e gravação.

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
