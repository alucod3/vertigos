# VertigOS

Ambiente de trabalho pessoal para monitor vertical. Um app desktop (Windows) com workspaces e widgets: captura rápida, caixa de entrada, tarefas, projetos, notas, Quick Access, Creative Hub (swipe file), Media Center, automações e widgets que qualquer pessoa pode escrever.

Tudo fica no seu computador, num banco SQLite local, com backup diário.

## O que tem

- **Loja de módulos**: cada widget e função é um módulo independente; instale só o que usa e remova o resto (botão da loja na barra de cima ou Ctrl+K). Removido, o módulo não carrega nem roda nada, e os dados dele ficam guardados para quando voltar.
- **Modo ajustes** (`Ctrl+Shift+L` ou o cadeado): arraste os widgets pelo título e redimensione pelo canto (altura e largura, ou setas no teclado); `Esc` bloqueia de novo.
- **Temas**: Escuro, OLED (preto puro) e Claro, mais a cor de destaque.
- **Música**: controla o que toca no Spotify, no navegador ou aqui (pela central de mídia do Windows) e guarda playlists; as do YouTube tocam dentro do VertigOS mesmo trocando de workspace, as do Spotify abrem no app do Spotify.
- **Ditado (Handy)**: função do computador inteiro, não um widget. Com o [Handy](https://github.com/cjpais/Handy) instalado, o atalho dele (`Ctrl+Espaço`) dita em qualquer programa, transcrevendo no seu PC sem internet; o VertigOS o mantém aberto e mostra em Sistema › Geral os atalhos e os últimos ditados para mandar à Caixa de entrada.
- **Workspaces e widgets**: Início, Trabalho, Criação, Pesquisa, Mídia e os que você criar. Os widgets se encaixam na tela sem rolar (bento: faixas de largura total e duas colunas equilibradas; pequenos com altura fixa, os outros dividem o espaço). Modo foco para abrir um widget na tela toda (Esc volta). Escolha em qual monitor o app fica.
- **Captura rápida** de qualquer programa (`Ctrl+Shift+Espaço`): vai para a Caixa de entrada, ou vira tarefa com `Ctrl+Enter`.
- **Tarefas e projetos**: filtros Hoje/Próximas/Abertas, prioridades, checklist, links, tarefas por projeto e tarefas que se repetem (todo dia, dias úteis, toda semana, todo mês).
- **Revisão do dia**: agenda de hoje, caixa de entrada para triar, atrasadas para remarcar, o que vence hoje e amanhã.
- **Agenda**: compromissos do Google Agenda (ou Outlook/iCloud) pelo endereço secreto iCal, somente leitura, com eventos que se repetem.
- **Foco**: o Pomodoro escolhe a tarefa, pausa a mídia ao começar e soma o tempo focado na tarefa.
- **WhatsApp e Telegram**: os clientes web oficiais dentro do app (login por QR code), cada um em sessão isolada, com notificações e contador de não lidas mesmo em outro workspace. O microfone pede permissão na primeira vez. Chamadas de voz e vídeo do WhatsApp só existem no app do WhatsApp para Windows: o botão "Chamadas" abre o app (ou a página para baixá-lo).
- **Clima** (Open-Meteo) e **Monitor do sistema** (CPU, memória, discos, rede).
- **Temperatura e uso** de CPU e GPU, sem instalar driver.
- **Feeds** (blogs, YouTube, Reddit, GitHub, Hacker News) e **Monitor de sites** (no ar, tempo de resposta, aviso quando cai).
- **Casa inteligente** pelo Home Assistant e **Controle do OBS** (cenas, gravar, live).
- **Cofre do Obsidian** (buscar, ler e abrir notas), **Quadro branco** (Excalidraw) e **Chat da live** da Twitch ou da Kick.
- **Atualização automática**: baixa a versão nova em segundo plano e mostra "Reiniciar agora" (a partir da 0.7.0).
- **Notas** com salvamento automático, fixar e versões anteriores.
- **Acesso rápido**: atalhos para programas, pastas, arquivos e sites, com verificação de atalhos quebrados.
- **Creative Hub**: hooks, headlines, ângulos, criativos, VSLs, copy, storytelling, referências e ideias, com busca instantânea, tags, favoritos e cópia em um clique.
- **Media Center**: YouTube, Twitch, Spotify, lives e arquivos locais tocando dentro do app; assistir depois, favoritos, histórico, modo compacto/expandido e janela independente.
- **Automações**: rotinas que abrem programas, pastas, arquivos, sites e scripts autorizados de uma vez, com atalho global opcional.
- **Ctrl+K**: adicionar vários widgets de uma vez, criar e organizar workspaces (renomear, ícone, layouts, excluir), criar tarefa, nota ou workspace direto do texto digitado; busca global sem acentos, com calculadora, conversor de unidades e câmbio (`2+3*4`, `10 km em milhas`, `100 usd em brl`).
- **Estabilidade**: backup diário (7 dias), backup manual e restauração, recuperação automática de banco danificado, diagnóstico e log de erros, iniciar com o Windows.

## Instalar

Baixe o instalador em **Releases** (`VertigOS Setup x.y.z.exe`) e execute. O instalador não é assinado digitalmente, então o Windows SmartScreen pode avisar na primeira vez ("Mais informações" → "Executar assim mesmo").

Seus dados ficam em `%APPDATA%\vertigos` (`vertigos.db`, `backups\`, `logs\`).

## Desenvolver

O app é em Rust (Tauri 2) com a interface em React rodando no WebView2 do Windows. Requer Node.js 24+ e o Rust padrão (`rustup`, toolchain MSVC, com o Visual Studio Build Tools e a carga "Desenvolvimento para desktop com C++").

```powershell
npm install
npm run dev        # app com recarga ao vivo
npm test           # testes da interface (node:test) e do Rust (cargo test)
npm run dist       # gera o instalador em src-tauri\target\release\bundle\nsis
npx tauri build --debug --no-bundle; node scripts/smoke.mjs   # teste completo no app real (pasta de dados temporária)
```

**Sem o Visual Studio Build Tools (opcional):** dá para compilar com o [llvm-mingw](https://github.com/mstorsjo/llvm-mingw) portátil. Instale o toolchain `rustup toolchain install stable-x86_64-pc-windows-gnullvm` e, no PowerShell, antes dos comandos acima:

```powershell
$env:PATH = "$env:USERPROFILE\tools\llvm-mingw\bin;$env:PATH"   # a pasta bin do llvm-mingw
$env:RUSTUP_TOOLCHAIN = "stable-x86_64-pc-windows-gnullvm"
$env:CARGO_BUILD_TARGET = "x86_64-pc-windows-gnullvm"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER = "x86_64-w64-mingw32-clang"
$env:CC_x86_64_pc_windows_gnullvm = "x86_64-w64-mingw32-clang"
$env:CXX_x86_64_pc_windows_gnullvm = "x86_64-w64-mingw32-clang++"
$env:AR_x86_64_pc_windows_gnullvm = "llvm-ar"
```

Com `CARGO_BUILD_TARGET` definido, os binários saem em `src-tauri\target\x86_64-pc-windows-gnullvm\...`.

Nesse modo o app depende da `WebView2Loader.dll` ao lado do `.exe` (com o MSVC ela entra no próprio `.exe`). Para o instalador levar a DLL, gere com `npx tauri build --config src-tauri/tauri.gnu.conf.json`. Numa pasta nova a DLL ainda não existe: rode antes `npx tauri build --no-bundle` uma vez.

### Publicar uma versão (atualização automática)
O app instalado confere `latest.json` no release mais recente do GitHub, baixa o instalador, confere a assinatura e avisa "Versão X pronta · Reiniciar agora". Por isso todo instalador publicado precisa ser assinado:

1. Gere o instalador com a chave privada (fica fora do repositório, em `%USERPROFILE%\.tauri\vertigos.key`):
   ```
   $env:TAURI_SIGNING_PRIVATE_KEY = Get-Content "$env:USERPROFILE\.tauri\vertigos.key" -Raw; $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
   npx tauri build --config src-tauri/tauri.gnu.conf.json
   node scripts/update-manifest.mjs "Notas da versão"
   ```
2. Anexe ao release `vX.Y.Z` o `VertigOS_X.Y.Z_x64-setup.exe` e o `latest.json` de `bundle/nsis`.

Sem a chave não há como publicar atualizações para quem já instalou: guarde uma cópia dela fora deste PC. Uma cópia de teste (`VERTIGOS_USER_DATA`) nunca instala atualização; `VERTIGOS_UPDATE_URL` troca o endereço só para testes.

Se a compilação falhar com caminho não encontrado, a pasta passou de 260 caracteres: use uma pasta de build curta antes de compilar, sem criar disco: `$env:CARGO_TARGET_DIR = "C:\t"`.

**Criar um widget:** cada widget é uma pasta em `src/widgets/<id>/` com `manifest.ts` e o componente; nenhum outro arquivo muda. O passo a passo está em [docs/WIDGETS.md](docs/WIDGETS.md). Antes de abrir um PR, leia o [CONTRIBUTING.md](CONTRIBUTING.md).

## Segurança

Toda a lógica de sistema fica no Rust: banco, arquivos, atalhos, rede, processos. A tela não tem Node nem rede (CSP); cada comando confere de qual janela veio e valida os dados. Caminhos e links são conferidos no Rust; scripts só rodam com autorização explícita por arquivo; WhatsApp e Telegram rodam em WebView2 próprio, sem acesso aos comandos do app. Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licença

[MIT](LICENSE).
