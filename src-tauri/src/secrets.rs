// Segredos de integrações (senha do OBS, token do Home Assistant) no Cofre de Credenciais do Windows: cifrados com a
// conta do Windows, fora do banco e dos backups. Ao restaurar um backup em outro PC é preciso conectar de novo.
// Com VERTIGOS_USER_DATA (testes) o nome leva um sufixo da pasta, para nunca tocar nos segredos reais.
type R<T> = Result<T, String>;

fn target(name: &str) -> String {
    match std::env::var("VERTIGOS_USER_DATA") {
        Ok(d) => {
            use sha2::{Digest, Sha256};
            let h = Sha256::digest(d.as_bytes());
            format!("VertigOS-teste-{:02x}{:02x}{:02x}{:02x}/{name}", h[0], h[1], h[2], h[3])
        }
        Err(_) => format!("VertigOS/{name}"),
    }
}

#[cfg(windows)]
mod imp {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Security::Credentials::{CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC};

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }

    pub fn get(target: &str) -> Option<String> {
        let t = wide(target);
        let mut p: *mut CREDENTIALW = std::ptr::null_mut();
        unsafe {
            CredReadW(PCWSTR(t.as_ptr()), CRED_TYPE_GENERIC, None, &mut p).ok()?;
            let c = &*p;
            let bytes = std::slice::from_raw_parts(c.CredentialBlob, c.CredentialBlobSize as usize);
            let v = String::from_utf8(bytes.to_vec()).ok();
            CredFree(p as *const _);
            v
        }
    }

    pub fn set(target: &str, value: &str) -> Result<(), String> {
        let t = wide(target);
        if value.is_empty() {
            // Já não existir também é sucesso.
            let _ = unsafe { CredDeleteW(PCWSTR(t.as_ptr()), CRED_TYPE_GENERIC, None) };
            return Ok(());
        }
        let mut user = wide("VertigOS");
        let mut blob = value.as_bytes().to_vec();
        let cred = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: PWSTR(t.as_ptr() as *mut u16),
            CredentialBlobSize: blob.len() as u32,
            CredentialBlob: blob.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            UserName: PWSTR(user.as_mut_ptr()),
            ..Default::default()
        };
        unsafe { CredWriteW(&cred, 0) }.map_err(|e| format!("Não foi possível guardar no Cofre de Credenciais do Windows: {e}"))
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn get(_: &str) -> Option<String> { None }
    pub fn set(_: &str, _: &str) -> Result<(), String> { Err("Cofre de credenciais só no Windows.".into()) }
}

pub fn get(name: &str) -> Option<String> {
    imp::get(&target(name))
}

/// "" apaga.
pub fn set(name: &str, value: &str) -> R<()> {
    imp::set(&target(name), value)
}

/// Versões até a 0.7 guardavam a senha do OBS e o token do Home Assistant no banco: move para o cofre e apaga do
/// banco, só depois de o cofre confirmar.
pub fn migrate(db: &crate::db::Db) {
    migrate_to(db, &target)
}

fn migrate_to(db: &crate::db::Db, target: &dyn Fn(&str) -> String) {
    for (key, field, name) in [("obs", "password", "obs"), ("home", "token", "home")] {
        let mut v = db.kv_get(key);
        let Some(secret) = v[field].as_str().map(str::to_string) else { continue };
        let t = target(name);
        if imp::set(&t, &secret).is_ok() && imp::get(&t).as_deref() == Some(secret.as_str()) {
            v.as_object_mut().map(|o| o.remove(field));
            let _ = db.kv_set(key, &v);
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    #[cfg(windows)]
    fn round_trip_and_delete() {
        let name = format!("teste-unitario-{}", std::process::id());
        let t = format!("VertigOS-unit/{name}");
        super::imp::set(&t, "segredo ç").unwrap();
        assert_eq!(super::imp::get(&t).as_deref(), Some("segredo ç"));
        super::imp::set(&t, "").unwrap();
        assert_eq!(super::imp::get(&t), None);
    }

    /// Old plaintext values move to the vault and leave the database; other fields stay. Never the real names.
    #[test]
    #[cfg(windows)]
    fn migrate_moves_old_secrets_out_of_the_database() {
        let dir = std::env::temp_dir().join(format!("vertigos-mig-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(dir.join("t.db")).unwrap();
        db.kv_set("obs", &serde_json::json!({ "host": "127.0.0.1", "port": 4455, "password": "senha-antiga" })).unwrap();
        db.kv_set("home", &serde_json::json!({ "url": "http://ha.local:8123", "token": "token-antigo" })).unwrap();
        let prefix = format!("VertigOS-unit-mig-{}", std::process::id());
        let target = |n: &str| format!("{prefix}/{n}");
        super::migrate_to(&db, &target);
        let (obs, home) = (super::imp::get(&target("obs")), super::imp::get(&target("home")));
        let _ = super::imp::set(&target("obs"), "");
        let _ = super::imp::set(&target("home"), "");
        assert_eq!(obs.as_deref(), Some("senha-antiga"));
        assert_eq!(home.as_deref(), Some("token-antigo"));
        assert_eq!(db.kv_get("obs"), serde_json::json!({ "host": "127.0.0.1", "port": 4455 }));
        assert_eq!(db.kv_get("home"), serde_json::json!({ "url": "http://ha.local:8123" }));
        // A second run finds nothing to move.
        super::migrate_to(&db, &target);
        assert_eq!(super::imp::get(&target("obs")), None);
        drop(db);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
