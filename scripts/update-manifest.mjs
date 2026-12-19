// Writes latest.json for the in-app updater, next to the signed installer. Upload both (and nothing else changes).
// Run after: TAURI_SIGNING_PRIVATE_KEY=<key file contents> npx tauri build --config src-tauri/tauri.gnu.conf.json
import fs from 'node:fs'
import path from 'node:path'
const version = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8')).version
const dir = 'src-tauri/target/x86_64-pc-windows-gnullvm/release/bundle/nsis'
const exe = `VertigOS_${version}_x64-setup.exe`
const sig = path.join(dir, exe + '.sig')
if (!fs.existsSync(sig)) { console.error(`Falta ${sig}: o build precisa de TAURI_SIGNING_PRIVATE_KEY.`); process.exit(1) }
const notes = process.argv[2] ?? `VertigOS ${version}`
const manifest = {
  version, notes, pub_date: new Date().toISOString(),
  platforms: { 'windows-x86_64': { signature: fs.readFileSync(sig, 'utf8').trim(), url: `https://github.com/alucod3/vertigos/releases/download/v${version}/${exe}` } },
}
fs.writeFileSync(path.join(dir, 'latest.json'), JSON.stringify(manifest, null, 2))
console.log(`ok ${path.join(dir, 'latest.json')}`)
