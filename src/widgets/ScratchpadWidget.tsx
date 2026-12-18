import { copyToClipboard } from './common.tsx'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { IconButton } from '../components/ui.tsx'
import type { WidgetProps } from './registry.ts'

export const countWords = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0)

export default function ScratchpadWidget({ w, set }: WidgetProps) {
  const text = typeof w.settings.text === 'string' ? w.settings.text : ''
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    await copyToClipboard(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div className="flex h-full flex-col">
      <textarea
        value={text}
        onChange={(e) => set({ text: e.target.value })}
        placeholder="Escreva aqui. Tudo é salvo automaticamente."
        aria-label={`${w.title ?? 'Bloco temporário'}: texto`}
        spellCheck
        className={`min-h-0 flex-1 resize-none bg-transparent px-4 py-3 leading-relaxed text-fg placeholder:text-faint focus:outline-none ${w.settings.mono ? 'font-mono text-[0.93rem]' : ''}`}
      />
      <div className="flex items-center justify-between border-t border-line px-3 py-1.5 text-xs text-faint">
        <span className="tabular-nums">{countWords(text)} palavras · {text.length} caracteres</span>
        <IconButton label={copied ? 'Copiado' : 'Copiar texto'} onClick={copy} disabled={!text} size="sm">
          {copied ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
        </IconButton>
      </div>
    </div>
  )
}
