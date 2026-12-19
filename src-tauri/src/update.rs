// Atualização automática: confere o release mais recente do GitHub ao abrir e a cada 6 h, baixa em segundo plano
// (o plugin confere a assinatura com a chave pública do tauri.conf.json) e avisa a tela. "Reiniciar agora" instala
// na hora; senão a instalação roda quando o app fecha. Uma cópia de teste (VERTIGOS_USER_DATA) nunca instala nada,
// para não sobrescrever o app instalado do usuário.
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const EVERY: Duration = Duration::from_secs(6 * 3600);

#[derive(Default)]
pub struct Pending(Mutex<Option<(Update, Vec<u8>)>>);

fn test_copy() -> bool {
    std::env::var_os("VERTIGOS_USER_DATA").is_some()
}

pub fn start(app: &AppHandle) {
    app.manage(Pending::default());
    // Endereço trocável só para testar o fluxo; a assinatura continua obrigatória.
    let url = std::env::var("VERTIGOS_UPDATE_URL").ok();
    if test_copy() && url.is_none() {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            if let Err(e) = round(&app, url.as_deref()).await {
                crate::log_to(&app.state::<crate::Ctx>().log_file, &format!("atualização: {e}"));
            }
            tokio::time::sleep(EVERY).await;
        }
    });
}

async fn round(app: &AppHandle, url: Option<&str>) -> Result<(), String> {
    if app.state::<Pending>().0.lock().unwrap().is_some() {
        return Ok(());
    }
    let s = |e: tauri_plugin_updater::Error| e.to_string();
    let mut b = app.updater_builder();
    if let Some(u) = url {
        b = b.endpoints(vec![u.parse().map_err(|e| format!("{e}"))?]).map_err(s)?;
    }
    let Some(up) = b.build().map_err(s)?.check().await.map_err(s)? else { return Ok(()) };
    let bytes = up.download(|_, _| {}, || {}).await.map_err(s)?;
    let info = json!({ "version": up.version, "notes": up.body });
    *app.state::<Pending>().0.lock().unwrap() = Some((up, bytes));
    let _ = app.emit("update:ready", info);
    Ok(())
}

/// A versão baixada e pronta para instalar, se houver (a tela pergunta ao abrir, caso tenha perdido o aviso).
#[tauri::command]
pub fn update_ready(p: State<Pending>) -> Option<Value> {
    p.0.lock().unwrap().as_ref().map(|(u, _)| json!({ "version": u.version, "notes": u.body }))
}

/// Instala agora: o instalador fecha o app, atualiza sem perguntar nada e abre o app de novo.
#[tauri::command]
pub fn update_now(p: State<Pending>) -> Result<(), String> {
    if test_copy() {
        return Err("Cópia de teste: a instalação fica desligada.".into());
    }
    let Some((up, bytes)) = p.0.lock().unwrap().take() else { return Err("Nenhuma atualização baixada.".into()) };
    up.install(bytes).map_err(|e| e.to_string())
}

/// Ao fechar o app: instala o que ficou pronto, sem reabrir.
pub fn on_exit(app: &AppHandle) {
    if test_copy() {
        return;
    }
    let Some(p) = app.try_state::<Pending>() else { return };
    let Some((up, bytes)) = p.0.lock().unwrap().take() else { return };
    let _ = up.restart_after_install(false).install(bytes);
}
