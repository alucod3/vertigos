import { contextBridge, ipcRenderer } from 'electron'

// The only surface the renderer sees. Each call is validated again in main.
contextBridge.exposeInMainWorld('vertigos', {
  load: () => ipcRenderer.invoke('store:load'),
  save: (state: unknown) => ipcRenderer.invoke('store:save', state),
  saveSync: (state: unknown) => ipcRenderer.sendSync('store:saveSync', state),
  db: {
    list: (entity: string) => ipcRenderer.invoke('db:list', entity),
    upsert: (entity: string, rec: unknown) => ipcRenderer.invoke('db:upsert', entity, rec),
    remove: (entity: string, id: string) => ipcRenderer.invoke('db:remove', entity, id),
    restore: (entity: string, id: string) => ipcRenderer.invoke('db:restore', entity, id),
    search: (q: string) => ipcRenderer.invoke('db:search', q),
    history: (noteId: string) => ipcRenderer.invoke('db:history', noteId),
    onChanged: (fn: (entity: string) => void) => {
      const h = (_: unknown, entity: string) => fn(entity)
      ipcRenderer.on('db:changed', h)
      return () => { ipcRenderer.off('db:changed', h) }
    },
  },
  shortcuts: {
    open: (id: string) => ipcRenderer.invoke('shortcut:open', id),
    check: () => ipcRenderer.invoke('shortcut:check'),
    icon: (id: string) => ipcRenderer.invoke('shortcut:icon', id),
    pick: (kind: string) => ipcRenderer.invoke('dialog:pick', kind),
  },
  capture: {
    getShortcut: () => ipcRenderer.invoke('capture:getShortcut'),
    setShortcut: (accel: string) => ipcRenderer.invoke('capture:setShortcut', accel),
    hide: () => ipcRenderer.invoke('capture:hide'),
    show: () => ipcRenderer.invoke('capture:show'),
    onShown: (fn: () => void) => {
      const h = () => fn()
      ipcRenderer.on('capture:shown', h)
      return () => { ipcRenderer.off('capture:shown', h) }
    },
  },
  listDisplays: () => ipcRenderer.invoke('display:list'),
  useDisplay: (id: number) => ipcRenderer.invoke('display:use', id),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  copyText: (text: string) => ipcRenderer.invoke('clipboard:write', text),
  backups: {
    list: () => ipcRenderer.invoke('backup:list'),
    now: () => ipcRenderer.invoke('backup:now'),
    restore: (name: string) => ipcRenderer.invoke('backup:restore', name),
  },
  diag: {
    info: () => ipcRenderer.invoke('diag:info'),
    openFolder: () => ipcRenderer.invoke('diag:openFolder'),
    log: (msg: string) => ipcRenderer.invoke('log:renderer', msg),
  },
  routines: {
    run: (id: string) => ipcRenderer.invoke('routine:run', id),
    keys: () => ipcRenderer.invoke('routine:keys'),
    onRan: (cb: (r: unknown) => void) => { const h = (_: unknown, r: unknown) => cb(r); ipcRenderer.on('routine:ran', h); return () => ipcRenderer.removeListener('routine:ran', h) },
  },
  system: {
    getLogin: () => ipcRenderer.invoke('system:getLogin'),
    setLogin: (on: boolean) => ipcRenderer.invoke('system:setLogin', on),
  },
  media: {
    check: (id: string) => ipcRenderer.invoke('media:check', id),
    openWindow: (id: string, onTop: boolean, autoplay: boolean) => ipcRenderer.invoke('media:window', id, onTop, autoplay),
    pickFile: () => ipcRenderer.invoke('media:pickFile'),
    pauseAll: () => ipcRenderer.invoke('media:pauseAll'),
  },
  calendar: {
    list: () => ipcRenderer.invoke('calendar:list'),
    add: (url: string) => ipcRenderer.invoke('calendar:add', url),
    remove: (id: string) => ipcRenderer.invoke('calendar:remove', id),
    events: (days: number, fresh?: boolean) => ipcRenderer.invoke('calendar:events', days, fresh),
  },
  info: {
    weatherSearch: (name: string) => ipcRenderer.invoke('weather:search', name),
    weather: (lat: number, lon: number) => ipcRenderer.invoke('weather:get', lat, lon),
    rate: (from: string, to: string) => ipcRenderer.invoke('info:rate', from, to),
    stats: () => ipcRenderer.invoke('system:stats'),
  },
  dictation: {
    status: () => ipcRenderer.invoke('dictation:status'),
    ensure: () => ipcRenderer.invoke('dictation:ensure'),
    openHandy: () => ipcRenderer.invoke('dictation:openHandy'),
    history: (limit?: number) => ipcRenderer.invoke('dictation:history', limit),
    install: () => ipcRenderer.invoke('dictation:install'),
  },
  music: {
    send: (cmd: string, app?: string) => ipcRenderer.invoke('music:send', cmd, app),
    openSpotify: (url: string) => ipcRenderer.invoke('music:openSpotify', url),
  },
  messenger: { logout: (service: string) => ipcRenderer.invoke('messenger:logout', service), openWhatsAppApp: () => ipcRenderer.invoke('messenger:openWhatsAppApp') },
  platform: process.platform,
})
