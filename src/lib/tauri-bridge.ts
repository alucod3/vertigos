// The desktop bridge: every call goes to a validated Rust command (src-tauri/src/cmd.rs and neighbours).
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { Bridge } from './api.ts'

/** Rust errors arrive as plain strings: turn them into Errors so `.message` works everywhere. */
const call = <T>(cmd: string, args?: Record<string, unknown>) =>
  invoke<T>(cmd, args).catch((e: unknown) => { throw e instanceof Error ? e : new Error(String(e)) })

/** listen() is async; this returns a synchronous unsubscribe. */
function on<T>(event: string, fn: (payload: T) => void): () => void {
  let off: (() => void) | undefined
  let gone = false
  listen<T>(event, (e) => fn(e.payload)).then((u) => { if (gone) u(); else off = u })
  return () => { gone = true; off?.() }
}

export const tauriBridge: Bridge = {
  load: () => call('store_load'),
  save: (state) => call('store_save', { state }),
  // No synchronous IPC here: the window waits for the async save before closing (see store.tsx).
  saveSync(state) { call('store_save', { state }).catch(() => {}) },
  db: {
    list: (entity) => call('db_list', { entity }),
    upsert: (entity, rec) => call('db_upsert', { entity, rec }),
    remove: (entity, id) => call('db_remove', { entity, id }),
    restore: (entity, id) => call('db_restore', { entity, id }),
    search: (q) => call('db_search', { q }),
    history: (id) => call('db_history', { id }),
    onChanged: (fn) => on('db:changed', fn),
  },
  shortcuts: {
    open: (id) => call('shortcut_open', { id }),
    check: () => call('shortcut_check'),
    icon: (id) => call('shortcut_icon', { id }),
    pick: (kind) => call('dialog_pick', { kind }),
  },
  capture: {
    getShortcut: () => call('capture_get_shortcut'),
    setShortcut: (accel) => call('capture_set_shortcut', { accel }),
    hide: () => call('capture_hide'),
    show: () => call('capture_show'),
    onShown: (fn) => on('capture:shown', () => fn()),
  },
  listDisplays: () => call('display_list'),
  useDisplay: (id) => call('display_use', { id }),
  openExternal: (url) => call('open_external', { url }),
  copyText: (text) => call('clipboard_write', { text }),
  backups: { list: () => call('backup_list'), now: () => call('backup_now'), restore: (name) => call('backup_restore', { name }) },
  diag: { info: () => call('diag_info'), openFolder: () => call('diag_open_folder'), log: (msg) => call('log_renderer', { msg }) },
  routines: { run: (id) => call('routine_run', { id }), keys: () => call('routine_keys'), onRan: (fn) => on('routine:ran', fn) },
  system: { getLogin: () => call('system_get_login'), setLogin: (on) => call('system_set_login', { on }) },
  media: {
    check: (id) => call('media_check', { id }),
    openWindow: (id, onTop, autoplay) => call('media_window', { id, onTop, autoplay }),
    pickFile: () => call('media_pick_file'),
    pauseAll: () => call('media_pause_all'),
  },
  calendar: {
    list: () => call('calendar_list'),
    add: (url) => call('calendar_add', { url }),
    remove: (id) => call('calendar_remove', { id }),
    events: (days, fresh) => call('calendar_events', { days, fresh }),
  },
  info: {
    weatherSearch: (name) => call('weather_search', { name }),
    weather: (lat, lon) => call('weather_get', { lat, lon }),
    rate: (from, to) => call('info_rate', { from, to }),
    stats: () => call('system_stats'),
  },
  dictation: {
    status: () => call('dictation_status'),
    ensure: () => call('dictation_ensure'),
    openHandy: () => call('dictation_open_handy'),
    history: (limit) => call('dictation_history', { limit }),
    install: () => call('dictation_install'),
  },
  music: { send: (cmd, app) => call('music_send', { cmd, app }), openSpotify: (url) => call('music_open_spotify', { url }) },
  messenger: {
    logout: (service) => call('messenger_logout', { service }),
    openWhatsAppApp: () => call('messenger_open_whatsapp_app'),
    place: (service, rect, pause) => call('messenger_place', { service, rect, pause }),
    reload: (service) => call('messenger_reload', { service }),
    onUnread: (fn) => on('messenger:unread', fn),
  },
  prompter: { open: (id) => call('prompter_open', { id }) },
  feeds: { fetch: (url) => call('feed_fetch', { url }) },
  sites: { check: (url) => call('site_check', { url }) },
  home: {
    config: () => call('home_config'), connect: (url, token) => call('home_connect', { url, token }), disconnect: () => call('home_disconnect'),
    states: () => call('home_states'), call: (entity, action) => call('home_call', { entity, action }),
  },
  obs: {
    status: () => call('obs_status'), act: (action, scene) => call('obs_do', { action, scene }),
    preview: (width) => call('obs_preview', { width }), check: () => call('obs_check'), levels: () => call('obs_levels'),
    quiet: (on) => call('messenger_quiet', { on }),
    config: () => call('obs_config'), setConfig: (host, port, password) => call('obs_set_config', { host, port, password }),
  },
  vault: {
    info: () => call('vault_info'), pick: () => call('vault_pick'), list: () => call('vault_list'),
    search: (q) => call('vault_search', { q }), read: (rel) => call('vault_read', { rel }), open: (rel) => call('vault_open', { rel }),
  },
  sensors: { read: () => call('sensors_read') },
  update: { ready: () => call('update_ready'), now: () => call('update_now'), onReady: (fn) => on('update:ready', fn) },
  window: { minimize: () => call('win_minimize'), toggleMaximize: () => call('win_toggle_maximize'), close: () => call('win_close') },
  platform: 'win32',
}
