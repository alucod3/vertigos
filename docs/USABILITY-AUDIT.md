# Usability Agent: auditoria da Fase 1

Testes feitos de verdade: interface em viewport vertical (540×960, proporção de 1080×1920) e horizontal (1280×800) no navegador,
e o app Electron compilado controlado por `scripts/smoke.mjs`, nos dois monitores reais da máquina (27G2G4 1920×1080 e 22B30HM23 1080×1920 vertical).

## Achados e correções

| # | Sev. | Cenário | Achado | Correção | Reteste |
|---|---|---|---|---|---|
| 1 | HIGH | J, G | Menu do widget cortado pela borda do card: a maioria das opções ficava inacessível | Menu com posição fixa, abre para cima quando falta espaço, fecha ao rolar | ✅ |
| 2 | HIGH | A, F | Erro de renderização no shell deixava a tela preta, sem explicação | ErrorBoundary no app inteiro, além do que já existe por widget | ✅ |
| 3 | MEDIUM | B, H | Copiar um layout com timer rodando criava um segundo timer rodando | Cópias (layout, duplicar) levam a configuração, nunca o estado de execução. Teste automatizado | ✅ |
| 4 | MEDIUM | I | Em tela vertical, metade da altura ficava vazia | Novo tamanho "Preencher a tela"; usado por padrão nos blocos | ✅ |
| 5 | MEDIUM | J | Ao trocar de workspace o foco caía no `<body>` | Foco volta para a aba ativa; ←/→ navegam entre abas (padrão WAI-ARIA) | ✅ |
| 6 | MEDIUM | B | Timer rodando em outro workspace ficava invisível | Indicador discreto na barra de status, clicável, destaca quando conclui | ✅ |
| 7 | MEDIUM | J | Paleta mantinha a busca anterior ao reabrir | Estado da paleta reinicia a cada abertura | ✅ |
| 8 | MEDIUM | J | Paleta só entendia português ("add" não achava nada) | Palavras-chave PT/EN em todos os comandos | ✅ |
| 9 | MEDIUM | J | Desfazer só pelo mouse (toast) | Ctrl+Z fora de campos de texto desfaz a última remoção/aplicação | ✅ |
| 10 | MEDIUM | A | No 1º uso a janela abria no monitor horizontal | Sem posição salva, abre no monitor vertical se houver | ✅ (código) |
| 11 | MEDIUM | — | Painel Sistema ficaria sob os botões nativos do Windows | Painel começa abaixo da área da barra de título | ✅ (código) |
| 12 | LOW | D | Painel de layouts focava "Fechar" em vez do campo de nome | `autoFocus` nos campos de nome | ✅ |
| 13 | LOW | — | Chip "25m" não marcado no timer padrão | Corrigido | ✅ |

## Cenários

| Cenário | Resultado |
|---|---|
| A: inicialização | Abre sem roubar foco (`showInactive`), onboarding em 3–4 passos só com Enter, monitores detectados. |
| B: trabalho ↔ entretenimento | Troca por Ctrl+1…9 / Ctrl+Tab / clique; timer segue e aparece na barra de status. Media Center real é Fase 4. |
| C: captura durante edição | Fase 1 tem só o bloco temporário (1 clique ou Tab até ele). Captura global por atalho é Fase 2/5. |
| D: alternar workspaces | Conteúdo, scroll e layout preservados. |
| E: fechar e reabrir | Texto, workspace ativo, posição e monitor restaurados (teste automatizado E1, E2). |
| F: encerramento inesperado | Arquivo truncado → backup carregado, aviso claro, arquivo danificado guardado (F1). |
| G: uso prolongado | Nada roda em workspaces ocultos; relógio atualiza 1×/min (ou 1×/s se pedir segundos); timer só re-renderiza enquanto roda. |
| H: mídia simultânea | Não aplicável até a Fase 4. |
| I: resoluções e escalas | 1 coluna em janelas estreitas, 2 em largas; escala 80–150%. |
| J: só teclado | Onboarding, paleta, adicionar widget, mover (Alt+↑/↓), menus (setas), remover, desfazer, abas. |

## Pendências conhecidas (não bloqueiam a Fase 1)

- Arrastar para reorganizar foi testado só pelo código; teclado e menu foram testados de fato.
- Botões nativos do Windows (titleBarOverlay) não aparecem em capturas via DevTools; o espaço deles é reservado por CSS, mas vale uma olhada visual na janela real.
- Escolher outro monitor pelo painel chama `setBounds`; não foi clicado de fato durante os testes, para não mover janelas na sua tela.

---

# Usability Agent: auditoria da Fase 2

Data: 18/12/2026. Escopo: Captura rápida (widget e janela global), Caixa de entrada, Tarefas, Projetos, Notas, Quick Access, busca global, SQLite e migração dos dados da Fase 1.
Método: uso real na interface (pré-visualização em 720×1200, o formato da tela vertical) e no app desktop pelo DevTools Protocol (`scripts/smoke.mjs`, 14 verificações), mais 31 testes de lógica e banco.

## Achados e correções

| # | Severidade | Cenário | Problema encontrado | Correção | Reteste |
|---|---|---|---|---|---|
| 1 | HIGH | B | Ctrl+Enter dizia "Tarefa criada" mas a tarefa não aparecia no widget "Hoje" ao lado (sem prazo) | Tarefa capturada nasce com prazo de hoje; mensagem "Tarefa criada para hoje" | ✅ smoke B2 |
| 2 | HIGH | D | Diálogo de atalho sem painel: aparecia transparente sobre o app | Mesmo painel dos outros diálogos (também no histórico de notas) | ✅ visual |
| 3 | HIGH | D, J | Foco ia para o botão "Site" em vez do campo de endereço: o texto digitado se perdia | `Modal` foca o campo marcado com `data-autofocus` depois de `showModal` | ✅ |
| 4 | HIGH | C | Editar notas da tarefa e logo mudar a prioridade gravava as notas antigas por cima (corrida entre gravações) | `patch`: alterações seguidas do mesmo registro se somam sobre a versão pendente | ✅ (código + tipagem) |
| 5 | HIGH | F | Banco danificado travava o arquivo no Windows e impedia a recuperação | Conexão fechada antes de mover o arquivo; teste "banco corrompido volta do backup" | ✅ teste + smoke F1 |
| 6 | HIGH | A | Backup do primeiro dia era feito antes de importar o `state.json`: não teria o layout do usuário | Backup roda depois da importação | ✅ smoke M2 |
| 7 | MEDIUM | A | Quem atualiza da Fase 1 mantém o layout e nunca vê os widgets novos | Aviso "Novidades" na primeira abertura, com botão "Adicionar widgets" | ✅ smoke B1 |
| 8 | MEDIUM | B | "Transformar em nota" trocava de workspace, interrompendo a triagem da caixa de entrada | Fica na caixa; toast com Desfazer e dica de onde achar | ✅ |
| 9 | MEDIUM | C | Campo de URL dos links do projeto quase sem largura | Largura fixa só no campo de nome | ✅ visual |
| 10 | MEDIUM | A | Banco de versão mais nova fecharia o app sem explicação | Janela de erro dizendo o motivo e que nada foi apagado | ✅ teste |
| 11 | MEDIUM | F | Aviso de recuperação prometia perder "só as últimas alterações"; com backup diário pode ser o dia | Texto corrigido | ✅ |
| 12 | LOW | D | `example.com` era recusado por faltar `https://` | Domínio sem protocolo recebe `https://` | ✅ |
| 13 | LOW | C | "Nenhuma tarefa concluída." aparecia como ruído em projeto novo | Lista de concluídas some quando vazia dentro do projeto | ✅ visual |

## Cenários

| Cenário | Resultado |
|---|---|
| A: inicialização / atualização | Dados da Fase 1 importados sem onboarding (M1); `state.json` guardado como `state.migrated.json`; backup diário com o layout (M2). |
| B: captura durante edição | Ctrl+Shift+Espaço abre a caixa no monitor do mouse, Enter salva, a janela some, e a principal atualiza sozinha (B3). |
| C: tarefas e projetos | Criar, concluir, prazo, prioridade, checklist, vínculo com projeto, progresso 1/2 no projeto. |
| D: Quick Access | Links, pastas, arquivos, programas; atalho quebrado riscado com aviso e "Corrigir"; scripts recusados (D1). |
| E: fechar e reabrir | Layout, texto e registros voltam (E1). |
| F: falha | Banco destruído → backup diário, aviso claro, arquivo danificado guardado (F1). |
| G: busca | Ctrl+K acha tarefas, notas, projetos, capturas e atalhos sem acento (B4); Enter abre o item no widget certo, trocando de filtro se preciso. |
| J: só teclado | Captura (Enter / Ctrl+Enter / Esc), nova tarefa (Enter), diálogo de atalho (foco no campo, Enter salva), paleta. |

## Pendências conhecidas (não bloqueiam a Fase 2)

- Na primeira tentativa, abrir uma tarefa pela busca não trocou o filtro; não se repetiu em 3 tentativas depois (incluindo trocando de workspace antes). Fica registrado para observar.
- Abrir de fato uma pasta, arquivo ou programa pelo Quick Access não foi clicado nos testes, para não abrir janelas na sua tela. A validação (existe, absoluto, não é script) e o caminho de recusa foram testados no app real.
- O seletor de atalho global foi testado por código; o registro do atalho padrão foi confirmado no app real (B3).
- Em 2 colunas os widgets não esticam até o fim da tela vertical; sobra espaço abaixo. Em 1 coluna o widget "fill" estica. Ajuste de layout fica para a fase de refinamento visual.
- Tags de notas existem no banco, mas ainda não têm interface.


## Fase 3: Creative Hub (18/12/2026)

Testado na prévia em 720×1200 (monitor vertical) e no app desktop real pelo `scripts/smoke.mjs` (16/16, duas vezes seguidas).

| # | Cenário | Achado | Severidade | Situação |
|---|---|---|---|---|
| 1 | Usuário antigo abre a versão nova | O Creative Hub não aparecia no layout existente; só "Adicionar widgets" genérico | Alta | Corrigido: aviso com "Abrir Creative Hub", que coloca o widget no workspace Creative e leva até ele |
| 2 | Aviso de novidades | Antes era só na sessão da migração; voltava a sumir sem ser visto | Média | Corrigido: guardado no estado; some só ao abrir ou dispensar |
| 3 | Buscar algo que não existe e apertar Enter | Nada acontecia | Baixa | Corrigido: Enter cria o item com o texto buscado como título |
| 4 | Criar pelo campo de busca | O foco ia para o título, que já estava preenchido | Baixa | Corrigido: foco vai para o conteúdo |
| 5 | Copiar com a janela sem foco (prévia e app desktop) | "Não foi possível copiar" | Alta | Corrigido: cópia pelo processo principal; confirmado lendo a área de transferência do Windows no teste |

Cenários que passaram: criar por teclado (busca → Enter → conteúdo → tags), salvamento automático, filtro por categoria, tag e favoritos, copiar, Ctrl+K → Enter abre o item, Caixa de entrada → Creative Hub (com desfazer), vincular a um projeto e abrir pelo projeto, reabrir o app e o item continuar no banco.

Lacunas conhecidas:
- Excluir com desfazer usa o mesmo caminho das Notas (já testado na Fase 2); não foi clicado de novo nesta fase.
- Links do item abrem no navegador pelo mesmo canal validado das outras fases; não foram clicados para não abrir abas na sua tela.
- O teste C2 grava na área de transferência real do Windows.
- Sem importação em massa (colar uma lista de hooks de uma vez) nem pastas dentro das categorias: ficam para depois, se fizerem falta no uso.
