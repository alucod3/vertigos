# Como escrever um widget

Um widget do VertigOS é uma pasta em `src/widgets/<id>/` com dois arquivos: `manifest.ts` (o que o widget é e o que ele usa) e `Widget.tsx` (a tela). O app encontra a pasta sozinho na hora do build; adicionar um widget não muda nenhum outro arquivo.

O widget fala com o app só pelo `ctx` que recebe. O manifesto declara, numa tela só, quais dados e quais funções do sistema ele toca, e o `ctx` entrega só isso.

## Passo a passo

1. Escolha o `id`: letras minúsculas e números, começando por letra, de 2 a 30 caracteres (`/^[a-z][a-z0-9]{1,29}$/`). Ele fica gravado no estado das pessoas e nunca muda depois de publicado. A pasta tem o mesmo nome.
2. Crie `src/widgets/<id>/manifest.ts` e `src/widgets/<id>/Widget.tsx` (exemplo abaixo).
3. Rode `npm run dev`. O widget aparece na loja de módulos e em "Adicionar widget". Se o manifesto tiver erro, o app avisa no console em desenvolvimento.
4. Rode `npm test` e `npm run build` antes do PR.

## Exemplo mínimo: widget com coleção própria

Todo widget tem uma coleção própria no banco, `w.<id>`, sem precisar declarar nada. Cada registro tem `title` (texto, entra na busca global) e `data` (qualquer JSON até 256 KB). A busca global encontra pelo `title`; com `opens: 'own'`, clicar no resultado abre este widget.

`src/widgets/frases/manifest.ts`:

```ts
import { lazy } from 'react'
import { Quote } from 'lucide-react'
import { defineWidget } from '../sdk.ts'

export default defineWidget({
  id: 'frases',
  name: 'Frases',
  description: 'Guarde frases que você quer reler.',
  icon: Quote,
  category: 'Criação',
  size: 'md',
  span: 1,
  multiple: false,
  opens: 'own', // resultados da busca global nesta coleção abrem este widget
  Component: lazy(() => import('./Widget.tsx')),
})
```

`src/widgets/frases/Widget.tsx`:

```tsx
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { IconButton, TextInput } from '../../components/ui.tsx'
import { DataGate, errMsg, type WidgetProps } from '../sdk.ts'

export default function FrasesWidget({ ctx }: WidgetProps) {
  const frases = ctx.useOwnCollection() // coleção w.frases
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const add = async () => {
    setBusy(true)
    try {
      await frases.save({ title: text.trim(), data: {} })
      setText('') // só limpa depois que o banco confirmou
    } catch (e) {
      ctx.toast(`Não salvou: ${errMsg(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const del = async (id: string, title?: string) => {
    try {
      await frases.remove(id)
      ctx.toast(`Excluída: ${title ?? 'frase'}`, () => { frases.restore(id) })
    } catch (e) {
      ctx.toast(errMsg(e))
    }
  }

  return (
    <div className="flex h-full flex-col gap-2 p-3">
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) add() }}>
        <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="Nova frase…" aria-label="Nova frase" disabled={busy} />
      </form>
      <DataGate items={frases.items} error={frases.error} retry={frases.retry}>
        {frases.items?.length === 0 && <p className="text-sm text-faint">Nenhuma frase ainda.</p>}
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {frases.items?.map((f) => (
            <li key={f.id} className="flex items-center gap-2 py-1 text-sm">
              <span className="min-w-0 flex-1">{f.title}</span>
              <IconButton size="sm" label={`Excluir ${f.title}`} onClick={() => del(f.id, f.title)}><Trash2 size={13} /></IconButton>
            </li>
          ))}
        </ul>
      </DataGate>
    </div>
  )
}
```

Repare: o campo só é limpo depois que `save` resolveu (o banco confirmou a gravação); se falhar, o texto continua no campo e o aviso diz o motivo. Excluir vai para a lixeira e o aviso oferece desfazer.

## O manifesto

| Campo | Para que serve |
|---|---|
| `id` | Igual ao nome da pasta. Regra acima. |
| `name`, `description`, `icon` | Como aparece na loja e no cabeçalho. `icon` vem do `lucide-react`. |
| `category` | `Essenciais`, `Produtividade`, `Comunicação`, `Criação`, `Mídia`, `Automação` ou `Ferramentas`. |
| `size`, `span` | Tamanho inicial ao adicionar: `size` (`sm`, `md`, `lg`, `xl`, `fill`) vira a altura em linhas; `span` é `1` (meia largura) ou `2` (largura toda). Depois o usuário ajusta na grade. |
| `multiple` | `true` se pode haver mais de um na tela. Cada instância tem as próprias `settings`. |
| `toggles` | Opções liga/desliga no menu do widget, gravadas em `settings[key]`. |
| `choices` | Escolhas de uma opção entre várias no menu do widget (estilo, alinhamento, unidade), gravadas em `settings[key]`; leia com `choice(c, ctx.settings)`. Use `FONT_SCALE` do `sdk.ts` para o tamanho da letra: o app aplica sozinho (zoom de 0,9 a 1,45 no corpo do widget). Poucas e essenciais ([[ADR-002-opcoes-de-widget]]). |
| `collections` | Coleções compartilhadas que ele lê ou grava: `inbox`, `tasks`, `projects`, `notes`, `shortcuts`, `swipes`, `media`, `routines`. |
| `capabilities` | Funções do sistema que ele usa (tabela abaixo). |
| `opens` | Qual coleção a busca global abre neste widget: uma das `collections` ou `'own'`. |
| `weight` | Custo mostrado na loja, se houver (por exemplo, "processo próprio do WebView2"). |
| `Component` | Sempre `lazy(() => import('./Widget.tsx'))`: o código só carrega quando o widget está na tela. |

## Tamanho e posição

O corpo de cada widget é um *container* CSS (`container: wf / size`), então o widget se adapta ao espaço que ocupa, não à janela:

- `@container wf (max-height: 7rem) { ... }` e unidades `cqw`/`cqh` no CSS do widget;
- classes prontas: `wf-if-roomy` (some com altura < 12rem), `wf-if-tall` (< 18rem), `wf-if-wide` (some com largura < 26rem), `wf-if-narrow` (só aparece abaixo de 26rem).

Mostre primeiro o essencial; detalhes entram quando cabe. Enquanto carrega, use `Skeleton` de `ui.tsx` (ou o `DataGate`, que já usa).

## O `ctx`

| Membro | O que faz |
|---|---|
| `instance` | `id`, `title`, `w` (colunas, 1 a 4) e `h` (linhas) desta instância. |
| `settings`, `setSettings(patch)` | Configurações desta instância (não conteúdo: conteúdo vai para coleções). Chaves que começam com `_` são estado de execução e não vão para cópias nem layouts salvos. |
| `useOwnCollection()` | A coleção `w.<id>`. |
| `useCollection(nome)` | Uma coleção compartilhada declarada em `collections`. Pedir outra lança erro. |
| `useOpenRequest(handler)` | Recebe o id quando a busca global pede para abrir um registro de `opens`. |
| `openRecord(coleção, id)` | Mostra o widget que abre aquela coleção e abre o registro. |
| `showWidget(id)` | Mostra um widget de outro tipo (no workspace que o tem, ou adiciona aqui). |
| `toast(msg, desfazer?)` | Aviso curto, com botão "Desfazer" opcional. |
| `openUrl(url)` | Abre um link http(s) no navegador. O Rust valida. |
| `copyText(texto)` | Copia para a área de transferência. |
| `workspaces`, `goToWorkspace(id)` | Lista de workspaces e troca de workspace. |
| `isDesktop` | `false` quando a interface roda no navegador, sem o app. |
| `native` | Só as capacidades declaradas. |

As coleções (`Collection`) têm `items` (`undefined` enquanto carrega), `error`, `retry()`, `save`, `patch`, `remove` (lixeira, 30 dias) e `restore`. A tela só muda depois que o banco confirma; trate a falha de cada chamada.

## Capacidades

| Capacidade | O que dá acesso |
|---|---|
| `info` | Clima, câmbio e carga do sistema (CPU, memória, discos, rede). |
| `calendar` | Calendários iCal conectados e seus eventos (somente leitura). |
| `shortcuts` | Abrir e conferir atalhos do Acesso rápido; escolher arquivo ou pasta. |
| `media` | Central de mídia: conferir arquivo, abrir janela de player, pausar tudo, escolher arquivo. |
| `music` | O que toca no Windows e os controles (tocar, pausar, próxima). |
| `messenger` | Sair da conta do WhatsApp/Telegram e abrir o app do WhatsApp. |
| `routines` | Rodar rotinas e ver os atalhos globais delas. |
| `capture` | Atalho da captura rápida e abrir a caixa de captura. |
| `noteHistory` | Versões anteriores de uma nota. |
| `feeds` | Baixar feeds RSS/Atom (pelo Rust). |
| `sites` | Conferir se um endereço http(s) responde e em quanto tempo. |
| `home` | Home Assistant: estados, ligar/desligar/ativar; o token nunca volta para a tela. |
| `obs` | OBS pelo obs-websocket 5: cenas, gravar/pausar/parar, live, câmera virtual (ações em lista fechada), foto da cena, conferência antes de gravar (cena, pasta, espaço livre, microfones), nível dos microfones e silenciar os mensageiros durante a gravação. A senha fica no Cofre de Credenciais do Windows. |
| `prompter` | Abrir um roteiro do teleprompter numa janela própria (para outro monitor). |
| `vault` | Ler notas .md de uma pasta escolhida pelo usuário (só leitura, sem pastas ocultas). |
| `sensors` | Uso e temperatura de CPU e GPU, sem driver. |

Uma capacidade nova é uma mudança revisada no Rust (o comando que valida a entrada) e em `src/widgets/sdk.ts`, num PR separado do widget.

## Regras de import

Dentro de `src/widgets/**` pode importar:

- `react`, `lucide-react`;
- `../sdk.ts` (tipos, `DataGate`, `SaveBadge`, `useAutosave`, `errMsg`, `ago`, `dueLabel`, `today`, `uid`);
- componentes de `src/components/` (como `ui.tsx`), `src/lib/entities.ts`, `src/lib/useNow.ts`, `src/lib/keys.ts`;
- `../shared/*` e arquivos da própria pasta.

Não pode importar `lib/api`, `lib/tauri-bridge`, `lib/data`, `lib/open`, `state/store` nem `@tauri-apps/*` (só `sdk.ts` e `index.ts` fazem isso). Os testes conferem.

Lógica pura (cálculos, filtros) fica num `logic.ts` na pasta do widget, sem React, para ter teste em `tests/`.

## Checklist do PR

- [ ] Um widget por PR, numa pasta nova; nenhum outro arquivo alterado (salvo uma capacidade nova, em PR próprio).
- [ ] `id` igual à pasta, dentro da regra; manifesto só com as coleções e capacidades que o widget usa de fato.
- [ ] Nada de dados de exemplo, números inventados ou botões que não fazem nada. Estado vazio diz o que fazer.
- [ ] Só considera salvo depois que `save`/`patch` resolveu; falha mostra o motivo e não perde o que a pessoa digitou.
- [ ] Botões só com ícone têm `label`; campos têm `aria-label` ou rótulo; tudo funciona pelo teclado.
- [ ] Textos da interface em português do Brasil.
- [ ] `npm test` e `npm run build` passam.

## Por que não há widgets remotos

Widgets entram por PR neste repositório, nunca baixados em tempo de execução. Todos rodam na mesma página do app: o contrato organiza o código, mas não é uma caixa de areia. Um widget baixado da internet teria o mesmo acesso que o app inteiro. A segurança de verdade fica no Rust, onde cada comando valida o que recebe, e na revisão do PR, onde o manifesto mostra de uma vez o que o widget toca.
