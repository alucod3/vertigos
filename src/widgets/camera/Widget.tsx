import { Camera, EyeOff, Video } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui.tsx'
import { choice, errMsg, type WidgetProps } from '../sdk.ts'
import { usePoll } from '../shared/usePoll.ts'
import { GUIDE } from './manifest.ts'

type Source = { kind: 'cam'; stream: MediaStream } | { kind: 'stills' } | null

/**
 * Framing check. Prefers the OBS Virtual Camera (30 fps, the same image that is recorded); without it, stills of
 * the scene on air from obs-websocket (~4/s). Hides while OBS records, unless asked to show.
 */
export default function CameraWidget({ ctx }: WidgetProps<'obs'>) {
  const api = ctx.native.obs
  const { data, error } = usePoll(api.status, 2000, ctx.isDesktop)
  const [want, setWant] = useState(false)
  const [peek, setPeek] = useState(false)
  const [src, setSrc] = useState<Source>(null)
  const [note, setNote] = useState<string>()
  const recording = !!data?.recording
  const hidden = recording && !peek
  const active = want && !hidden

  // A new recording hides it again.
  useEffect(() => { if (!recording) setPeek(false) }, [recording])

  useEffect(() => {
    if (!active) return
    let stop = false
    let stream: MediaStream | undefined
    let startedCam = false
    // The camera permission question may go unnoticed: show stills meanwhile, switch when it is answered.
    const waiting = setTimeout(() => { if (!stop) { setNote('Permita a câmera na pergunta do Windows para ver a 30 quadros/s; enquanto isso, fotos da cena.'); setSrc((s) => s ?? { kind: 'stills' }) } }, 8000)
    ;(async () => {
      try {
        if (!(await api.status()).virtualCam) { await api.act('StartVirtualCam'); startedCam = true }
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        const obsCam = (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === 'videoinput' && /obs/i.test(d.label))
        if (!obsCam) throw new Error('câmera virtual do OBS não encontrada')
        if (stream.getVideoTracks()[0]?.getSettings().deviceId !== obsCam.deviceId) {
          stream.getTracks().forEach((t) => t.stop())
          stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: obsCam.deviceId } }, audio: false })
        }
        clearTimeout(waiting)
        if (stop) return stream.getTracks().forEach((t) => t.stop())
        setNote(undefined)
        setSrc({ kind: 'cam', stream })
      } catch (e) {
        clearTimeout(waiting)
        stream?.getTracks().forEach((t) => t.stop())
        if (stop) return
        setNote(`Câmera virtual indisponível (${errMsg(e)}); mostrando fotos da cena.`)
        setSrc({ kind: 'stills' })
      }
    })()
    return () => {
      stop = true; clearTimeout(waiting); stream?.getTracks().forEach((t) => t.stop()); setSrc(null)
      if (startedCam) api.act('StopVirtualCam').catch(() => {})
    }
  }, [active, api])

  if (!ctx.isDesktop) return <p className="p-4 text-sm text-faint">A câmera funciona no app desktop, com o OBS aberto.</p>
  if (!data) return <p className="p-4 text-sm text-faint">{error ? `Conecte o OBS no widget Controle do OBS para ver a câmera. (${error})` : 'Procurando o OBS…'}</p>

  if (hidden) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm">
        <EyeOff size={20} className="text-faint" />
        <p className="text-muted">Câmera escondida durante a gravação: olhe para a lente.</p>
        <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => setPeek(true)}>Mostrar mesmo assim</Button>
      </div>
    )
  }
  if (!want) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm">
        <Camera size={20} className="text-faint" />
        <p className="text-muted">Confira o enquadramento antes de gravar. Ao começar a gravação, a imagem some.</p>
        <Button variant="primary" className="h-8" onClick={() => setWant(true)}><Video size={14} /> Mostrar câmera</Button>
      </div>
    )
  }
  return (
    <div className="relative flex h-full flex-col bg-black">
      <div className="relative min-h-0 flex-1">
        {src?.kind === 'cam' && <Live stream={src.stream} />}
        {src?.kind === 'stills' && <Stills api={api} />}
        <Guide kind={choice(GUIDE, ctx.settings)} />
      </div>
      <div className="flex items-center gap-2 bg-s2 px-2 py-1 text-xs text-faint">
        <span className="min-w-0 flex-1 truncate">{note ?? (src?.kind === 'cam' ? 'Câmera virtual do OBS' : 'Conectando…')}</span>
        <Button variant="ghost" className="h-6 px-2 text-xs" onClick={() => setWant(false)}>Esconder</Button>
      </div>
    </div>
  )
}

function Live({ stream }: { stream: MediaStream }) {
  const v = useRef<HTMLVideoElement>(null)
  useEffect(() => { if (v.current) v.current.srcObject = stream }, [stream])
  return <video ref={v} autoPlay muted playsInline className="absolute inset-0 h-full w-full object-contain" aria-label="Imagem do OBS" />
}

function Stills({ api }: { api: WidgetProps<'obs'>['ctx']['native']['obs'] }) {
  const [img, setImg] = useState<string>()
  const [err, setErr] = useState<string>()
  useEffect(() => {
    let live = true, t: ReturnType<typeof setTimeout>
    const next = () => {
      if (document.hidden) { t = setTimeout(next, 500); return }
      api.preview(640).then((d) => { if (live) { setImg(d); setErr(undefined) } }, (e) => live && setErr(errMsg(e))).finally(() => { if (live) t = setTimeout(next, 250) })
    }
    next()
    return () => { live = false; clearTimeout(t) }
  }, [api])
  if (err && !img) return <p className="p-3 text-xs text-warn">{err}</p>
  return img ? <img src={img} alt="Cena do OBS" className="absolute inset-0 h-full w-full object-contain" /> : null
}

/** Thirds or a 90 % title-safe box over the 16:9 picture. */
function Guide({ kind }: { kind: string }) {
  if (kind === 'none') return null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="relative aspect-video max-h-full w-full">
        {kind === 'thirds' ? (
          <>
            {[1, 2].map((i) => <div key={`v${i}`} className="absolute inset-y-0 w-px bg-white/35" style={{ left: `${(i * 100) / 3}%` }} />)}
            {[1, 2].map((i) => <div key={`h${i}`} className="absolute inset-x-0 h-px bg-white/35" style={{ top: `${(i * 100) / 3}%` }} />)}
          </>
        ) : (
          <div className="absolute inset-[5%] rounded-sm border border-dashed border-white/50" />
        )}
      </div>
    </div>
  )
}
