import 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      // Electron's <webview> tag (enabled with webviewTag; locked down in electron/main.ts).
      webview: React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & { src: string; partition?: string }
    }
  }
}
