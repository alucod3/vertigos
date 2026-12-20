import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, MapPin, Moon, Sun, Wind, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, IconButton, Skeleton, TextInput } from '../../components/ui.tsx'
import { choice, errMsg, type NativeApi, type Weather, type WidgetProps } from '../sdk.ts'
import { rainSoon } from './logic.ts'
import { UNIT } from './manifest.ts'

type Place = { name: string; region: string; lat: number; lon: number }

/** WMO weather codes (Open-Meteo) → words and an icon. */
export function sky(code: number, day = true): [string, LucideIcon] {
  if (code === 0) return ['Céu limpo', day ? Sun : Moon]
  if (code <= 2) return ['Parcialmente nublado', day ? CloudSun : Cloud]
  if (code === 3) return ['Nublado', Cloud]
  if (code <= 48) return ['Neblina', CloudFog]
  if (code <= 57) return ['Garoa', CloudDrizzle]
  if (code <= 67 || (code >= 80 && code <= 82)) return ['Chuva', CloudRain]
  if (code <= 77 || code === 85 || code === 86) return ['Neve', CloudSnow]
  return ['Tempestade', CloudLightning]
}

export default function WeatherWidget({ ctx }: WidgetProps<'info'>) {
  const { isDesktop, native: { info: api }, setSettings: set } = ctx
  const place = ctx.settings.place as Place | undefined
  const [data, setData] = useState<Weather>()
  const [error, setError] = useState<string>()
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    if (!place || !isDesktop) return
    const load = () => api.weather(place.lat, place.lon).then((d) => { setData(d); setError(undefined) }, (e) => setError(errMsg(e)))
    load()
    const t = setInterval(load, 30 * 60_000)
    return () => clearInterval(t)
  }, [place?.lat, place?.lon]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!isDesktop) return <p className="p-4 text-sm text-faint">O clima funciona no app desktop.</p>
  if (!place || picking) return <PlacePicker api={api} onPick={(p) => { set({ place: p }); setPicking(false); setData(undefined) }} onCancel={place ? () => setPicking(false) : undefined} />
  if (error) return <div className="p-4 text-sm"><p className="text-danger">Clima indisponível: {error}</p><Button className="mt-2 h-7 px-2 text-xs" onClick={() => setPicking(true)}>Trocar cidade</Button></div>
  if (!data) return <Skeleton shape="figure" />

  const c = data.current
  const f = choice(UNIT, ctx.settings) === 'f'
  const deg = (v: number) => `${Math.round(f ? v * 9 / 5 + 32 : v)}°`
  const [label, Icon] = sky(c.weather_code, c.is_day === 1)
  return (
    <div className="flex h-full flex-col gap-3 px-4 py-3">
      <div className="flex items-center gap-1 text-xs text-muted">
        <MapPin size={12} /> <span className="truncate">{place.name}</span>
        <IconButton size="sm" label="Trocar cidade" className="ml-auto" onClick={() => setPicking(true)}><MapPin size={12} /></IconButton>
      </div>
      <div className="flex items-center gap-4">
        <Icon size={44} strokeWidth={1.5} className="text-accent" />
        <div>
          <p className="text-[2.6rem] font-semibold leading-none tabular-nums">{deg(c.temperature_2m)}</p>
          <p className="mt-1 text-sm text-muted">{label} · sensação {deg(c.apparent_temperature)}</p>
        </div>
      </div>
      <div className="wf-if-roomy flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1"><Droplets size={12} /> {c.relative_humidity_2m}%</span>
        <span className="flex items-center gap-1"><Wind size={12} /> {Math.round(c.wind_speed_10m)} km/h</span>
      </div>
      {rainSoon(data) && <p className="wf-if-roomy flex items-center gap-1 text-xs text-sky-400"><Droplets size={12} /> {rainSoon(data)}</p>}
      <div className="wf-if-roomy mt-auto grid grid-cols-4 gap-1 border-t border-line pt-2">
        {data.daily.time.map((day, i) => {
          const [l, DIcon] = sky(data.daily.weather_code[i])
          const rain = data.daily.precipitation_probability_max[i]
          return (
            <div key={day} className="flex flex-col items-center gap-0.5 text-xs" title={l}>
              <span className="text-faint first-letter:uppercase">{i === 0 ? 'Hoje' : new Date(day + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
              <DIcon size={16} className="text-muted" />
              <span className="tabular-nums">{deg(data.daily.temperature_2m_max[i])} <span className="text-faint">{deg(data.daily.temperature_2m_min[i])}</span></span>
              {rain != null && rain > 0 && <span className="text-[0.7rem] text-sky-400">{rain}%</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PlacePicker({ api, onPick, onCancel }: { api: NativeApi['info']; onPick: (p: Place) => void; onCancel?: () => void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Place[]>()
  const [error, setError] = useState<string>()
  const search = () => api.weatherSearch(q).then((r) => { setFound(r); setError(undefined) }, (e) => setError(errMsg(e)))
  return (
    <div className="flex flex-col gap-2 p-3 text-sm">
      <p className="text-muted">De qual cidade você quer o clima?</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) search() }}>
        <TextInput autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: São Paulo" aria-label="Cidade" className="min-w-0 flex-1" />
        <Button variant="primary" type="submit" disabled={!q.trim()}>Buscar</Button>
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancelar</Button>}
      </form>
      {error && <p className="text-danger">{error}</p>}
      {found?.length === 0 && <p className="text-faint">Nenhuma cidade encontrada.</p>}
      {found?.map((p) => (
        <button key={`${p.lat},${p.lon}`} onClick={() => onPick(p)} className="rounded-md px-2 py-1.5 text-left hover:bg-s3">
          {p.name} <span className="text-xs text-faint">{p.region}</span>
        </button>
      ))}
      <p className="mt-auto text-xs text-faint">Previsão do Open-Meteo. Só o nome da cidade e as coordenadas são enviados.</p>
    </div>
  )
}
