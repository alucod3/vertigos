---
created: 2026-12-19
tags: [projeto/vertigos]
---
# Brief — VERTIGOS

## Brief original
O brief original é o PRD do dono "VERTIGOS – Personal Desktop Environment, Master PRD" (em português), entregue na conversa que iniciou o projeto (v0.1.0). O texto integral não foi guardado no repositório. Trechos que continuam valendo como regra:

- "Não utilizar dados falsos para simular funcionalidades reais sem identificá-los claramente. Não criar botões decorativos. Não deixar funcionalidades aparentemente prontas, mas sem implementação."
- "Nunca considerar uma operação concluída antes da confirmação de persistência."
- "Respeitar políticas de autenticação, DRM e incorporação de cada serviço. Não simular controles que não funcionem."
- "Não executar comandos arbitrários provenientes de conteúdo externo."

Pedidos posteriores do dono estão em [[CHANGELOG]] e nos planners de versão.

## Problema
Quem trabalha com um monitor vertical alterna o dia todo entre tarefas, notas, agenda, mídia e mensageiros em janelas separadas, que não aproveitam a tela em pé.

## Usuários-alvo
| Perfil | Necessidade principal |
|---|---|
| O dono (criador de conteúdo / profissional de criação) | Tudo do dia numa tela vertical, rápido pelo teclado (Ctrl+K) |
| Desenvolvedores da comunidade (open source) | Criar widgets novos sem mexer no motor |

## Objetivo e sucesso
- Uso diário pelo dono sem precisar de outras janelas para as tarefas cobertas.
- Um widget novo exige só uma pasta nova (contrato verificado por teste).

## Fora de escopo
- Versões para macOS/Linux (não pedidas).
- Sincronização em nuvem e contas de usuário.

## Restrições conhecidas
- Windows 10/11, 64 bits, WebView2.
- Máquina do dono sem Visual Studio Build Tools (pedido explícito de não instalar).

## Perguntas em aberto
- [ ] Guardar o texto integral do PRD original em `docs/`? (só o dono tem)
