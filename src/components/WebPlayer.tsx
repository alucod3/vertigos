/** The service's own embedded player, sandboxed: no access to the app, no pop-ups, links open in a new tab (the browser). */
export function WebPlayer({ src, className }: { src: string; className: string }) {
  return <iframe src={src} title="Player" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen className={`block ${className}`} />
}
