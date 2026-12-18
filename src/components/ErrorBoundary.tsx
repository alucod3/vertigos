import { api } from '../lib/api.ts'
import { Component, type ReactNode } from 'react'

type Props = { children: ReactNode; module: string }

/** One broken widget must not take the whole screen down. Explains what happened in plain words. */
export class ErrorBoundary extends Component<Props, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error(`[${this.props.module}]`, error)
    api.diag.log(`${this.props.module}: ${error.stack ?? error.message}`).catch(() => {})
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="flex h-full flex-col justify-center gap-2 px-4 text-sm">
        <p className="font-medium text-fg">{this.props.module} parou de funcionar.</p>
        <p className="text-muted">Seus dados estão salvos; só a exibição falhou. Tente recarregar. Se o problema continuar, veja os detalhes técnicos abaixo.</p>
        <details className="text-xs text-faint"><summary className="cursor-pointer">Detalhes técnicos</summary>{this.state.error.message}</details>
        <button className="self-start text-accent hover:underline" onClick={() => this.setState({ error: undefined })}>Recarregar</button>
      </div>
    )
  }
}
