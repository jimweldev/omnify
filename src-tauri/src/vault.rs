//! Credentials, encrypted before they reach the database. The key lives in the
//! operating system's credential store (Windows Credential Manager), so neither the
//! database nor a backup of it can be read on its own.

pub mod transfer;

use std::{sync::Mutex, thread, time::Duration};

use arboard::Clipboard;
#[cfg(windows)]
use arboard::SetExtWindows;
use chacha20poly1305::{
    Key, KeyInit, XChaCha20Poly1305, XNonce,
    aead::{Aead, Payload},
};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use sqlx::SqlitePool;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use zeroize::Zeroizing;

use crate::{request::Login, settings::SettingsState};

/// Tells the page that a credential was saved or deleted.
const CHANGED_EVENT: &str = "vault-changed";
const KEY_LEN: usize = 32;
const NONCE_LEN: usize = 24;
const KEY_USER: &str = "vault-key";
const CLIPBOARD_SECONDS: u64 = 30;
const UNREADABLE: &str = "This credential was saved on another PC or Windows account, \
                          so it can't be read here";

pub type VaultKey = Zeroizing<[u8; KEY_LEN]>;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Login,
    /// An API key, token or any other single value. Was called `apiKey` at first.
    #[serde(alias = "apiKey")]
    Secret,
    /// A client ID and client secret.
    Client,
    /// Cookies of a website, as sent in a `Cookie` header.
    Cookies,
}

/// `username` holds the client ID for clients and is empty for secrets and cookies.
/// `secret` is the password, secret, client secret or cookies.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Credential {
    kind: Kind,
    name: String,
    username: String,
    secret: String,
    url: String,
    notes: String,
    /// The cookies to keep after signing in. Empty for all of them.
    #[serde(default, rename = "cookieNames")]
    cookie_names: String,
    /// Unix seconds when the cookies expire, if the website said so when signing in.
    #[serde(default)]
    expires: Option<i64>,
}

/// What the list shows. The secret stays in Rust until it is asked for.
#[derive(Debug, Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum Summary {
    Readable {
        id: String,
        kind: Kind,
        name: String,
        username: String,
        url: String,
        expires: Option<i64>,
    },
    Unreadable {
        id: String,
    },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CopyField {
    Username,
    Secret,
}

#[tauri::command]
pub async fn vault_list(
    app: AppHandle,
    state: State<'_, SettingsState>,
) -> Result<Vec<Summary>, String> {
    list(&state.pool, load_key(&app)?.as_ref()).await
}

#[tauri::command]
pub async fn vault_get(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
) -> Result<Credential, String> {
    get(&state.pool, load_key(&app)?.as_ref(), &id).await
}

/// The id and name of every credential that can be read.
pub async fn names(app: &AppHandle) -> Result<Vec<(String, String)>, String> {
    let pool = &app.state::<SettingsState>().pool;
    let items = list(pool, load_key(app)?.as_ref()).await?;
    Ok(items
        .into_iter()
        .filter_map(|item| match item {
            Summary::Readable { id, name, .. } => Some((id, name)),
            Summary::Unreadable { .. } => None,
        })
        .collect())
}

/// Reads a credential for a request made in the background.
pub async fn login(app: &AppHandle, id: &str) -> Result<Login, String> {
    let pool = &app.state::<SettingsState>().pool;
    let credential = get(pool, load_key(app)?.as_ref(), id).await?;
    Ok(Login {
        username: credential.username,
        secret: credential.secret,
    })
}

/// Adds a credential, or replaces the one with the given id.
#[tauri::command]
pub async fn vault_save(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: Option<String>,
    credential: Credential,
) -> Result<(), String> {
    save(&state.pool, &load_or_create_key(&app)?, id, credential).await?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

/// Returns false if the user cancelled.
#[tauri::command]
pub async fn vault_delete(
    window: WebviewWindow,
    state: State<'_, SettingsState>,
    id: String,
) -> Result<bool, String> {
    let confirmed = window
        .dialog()
        .message("This permanently deletes the credential from Omnify.")
        .title("Delete this credential?")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Delete".into(),
            "Cancel".into(),
        ))
        .parent(&window)
        .blocking_show();
    if confirmed {
        delete(&state.pool, &id).await?;
        let _ = window.app_handle().emit(CHANGED_EVENT, ());
    }
    Ok(confirmed)
}

/// Copies a field without passing it through the page, then clears it again.
#[tauri::command]
pub async fn vault_copy(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
    field: CopyField,
) -> Result<(), String> {
    let credential = get(&state.pool, load_key(&app)?.as_ref(), &id).await?;
    let text = Zeroizing::new(match field {
        CopyField::Username => credential.username,
        CopyField::Secret => credential.secret,
    });
    copy(&text).map_err(|error| error.to_string())?;
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(CLIPBOARD_SECONDS));
        // Leave anything the user copied since then alone.
        if let Ok(mut clipboard) = Clipboard::new()
            && clipboard.get_text().is_ok_and(|current| current == *text)
        {
            let _ = clipboard.clear();
        }
    });
    Ok(())
}

fn copy(text: &str) -> Result<(), arboard::Error> {
    let mut clipboard = Clipboard::new()?;
    let set = clipboard.set();
    // Keep it out of the Win+V history and off other devices.
    #[cfg(windows)]
    let set = set.exclude_from_history().exclude_from_cloud();
    set.text(text)
}

fn key_entry(app: &AppHandle) -> keyring::Result<keyring::Entry> {
    // The identifier keeps development and the installed app apart.
    keyring::Entry::new(&app.config().identifier, KEY_USER)
}

/// Returns `None` if no key was ever created for this user on this computer.
pub fn load_key(app: &AppHandle) -> Result<Option<VaultKey>, String> {
    let secret = match key_entry(app).and_then(|entry| entry.get_secret()) {
        Ok(secret) => Zeroizing::new(secret),
        Err(keyring::Error::NoEntry) => return Ok(None),
        Err(error) => return Err(format!("Couldn't read the vault key: {error}")),
    };
    let key = secret
        .as_slice()
        .try_into()
        .map_err(|_| "The vault key is damaged")?;
    Ok(Some(Zeroizing::new(key)))
}

pub fn load_or_create_key(app: &AppHandle) -> Result<VaultKey, String> {
    // Two first saves at once must not each create a key.
    static LOCK: Mutex<()> = Mutex::new(());
    let _guard = LOCK.lock().unwrap();

    if let Some(key) = load_key(app)? {
        return Ok(key);
    }
    let key = Zeroizing::new(random::<KEY_LEN>()?);
    key_entry(app)
        .and_then(|entry| entry.set_secret(key.as_slice()))
        .map_err(|error| format!("Couldn't save the vault key: {error}"))?;
    // Never encrypt with a key that can't be read back.
    match load_key(app)? {
        Some(saved) if saved == key => Ok(key),
        _ => Err("Couldn't save the vault key".into()),
    }
}

fn random<const N: usize>() -> Result<[u8; N], String> {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).map_err(|error| error.to_string())?;
    Ok(bytes)
}

fn cipher(key: &VaultKey) -> XChaCha20Poly1305 {
    XChaCha20Poly1305::new(&Key::from(**key))
}

/// The id is authenticated too, so encrypted data can't be moved to another item.
pub fn encrypt(
    key: &VaultKey,
    id: &str,
    item: &impl Serialize,
) -> Result<([u8; NONCE_LEN], Vec<u8>), String> {
    let json = Zeroizing::new(serde_json::to_vec(item).map_err(|error| error.to_string())?);
    let nonce = random::<NONCE_LEN>()?;
    let payload = Payload {
        msg: &json,
        aad: id.as_bytes(),
    };
    let data = cipher(key)
        .encrypt(&XNonce::from(nonce), payload)
        .map_err(|_| "Couldn't encrypt the data")?;
    Ok((nonce, data))
}

pub fn decrypt<T: DeserializeOwned>(
    key: Option<&VaultKey>,
    id: &str,
    nonce: &[u8],
    data: &[u8],
) -> Option<T> {
    let nonce: [u8; NONCE_LEN] = nonce.try_into().ok()?;
    let payload = Payload {
        msg: data,
        aad: id.as_bytes(),
    };
    let json = Zeroizing::new(cipher(key?).decrypt(&XNonce::from(nonce), payload).ok()?);
    serde_json::from_slice(&json).ok()
}

/// Every credential with its id, or `None` for the ones that can't be read here.
async fn read_all(
    pool: &SqlitePool,
    key: Option<&VaultKey>,
) -> Result<Vec<(String, Option<Credential>)>, String> {
    let rows: Vec<(String, Vec<u8>, Vec<u8>)> =
        sqlx::query_as("SELECT id, nonce, data FROM vault_items")
            .fetch_all(pool)
            .await
            .map_err(|error| error.to_string())?;
    Ok(rows
        .into_iter()
        .map(|(id, nonce, data)| {
            let credential = decrypt(key, &id, &nonce, &data);
            (id, credential)
        })
        .collect())
}

async fn list(pool: &SqlitePool, key: Option<&VaultKey>) -> Result<Vec<Summary>, String> {
    let mut items: Vec<Summary> = read_all(pool, key)
        .await?
        .into_iter()
        .map(|(id, credential)| match credential {
            Some(credential) => Summary::Readable {
                id,
                kind: credential.kind,
                name: credential.name,
                username: credential.username,
                url: credential.url,
                expires: credential.expires,
            },
            None => Summary::Unreadable { id },
        })
        .collect();
    // Names are encrypted, so SQLite can't sort them. Unreadable items go last.
    items.sort_by_key(|item| match item {
        Summary::Readable { name, .. } => (false, name.to_lowercase()),
        Summary::Unreadable { id } => (true, id.clone()),
    });
    Ok(items)
}

async fn get(pool: &SqlitePool, key: Option<&VaultKey>, id: &str) -> Result<Credential, String> {
    let (nonce, data): (Vec<u8>, Vec<u8>) =
        sqlx::query_as("SELECT nonce, data FROM vault_items WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await
            .map_err(|error| error.to_string())?
            .ok_or("This credential no longer exists")?;
    decrypt(key, id, &nonce, &data).ok_or_else(|| UNREADABLE.into())
}

async fn save(
    pool: &SqlitePool,
    key: &VaultKey,
    id: Option<String>,
    mut credential: Credential,
) -> Result<(), String> {
    credential.name = credential.name.trim().into();
    if credential.name.is_empty() {
        return Err("Enter a name".into());
    }
    if credential.secret.is_empty() {
        return Err(match credential.kind {
            Kind::Login => "Enter a password",
            Kind::Secret => "Enter a secret",
            Kind::Client => "Enter a client secret",
            Kind::Cookies => "Sign in to get the cookies, or paste them",
        }
        .into());
    }
    match credential.kind {
        Kind::Secret | Kind::Cookies => credential.username.clear(),
        Kind::Client if credential.username.trim().is_empty() => {
            return Err("Enter a client ID".into());
        }
        _ => {}
    }
    if credential.kind != Kind::Cookies {
        credential.expires = None;
    }

    let id = match id {
        Some(id) => id,
        None => random::<16>()?
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect(),
    };
    store(pool, key, &id, &credential).await
}

async fn store(
    db: impl sqlx::SqliteExecutor<'_>,
    key: &VaultKey,
    id: &str,
    credential: &Credential,
) -> Result<(), String> {
    let (nonce, data) = encrypt(key, id, credential)?;
    sqlx::query(
        "INSERT INTO vault_items (id, nonce, data) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE
         SET nonce = excluded.nonce, data = excluded.data, updated_at = CURRENT_TIMESTAMP",
    )
    .bind(id)
    .bind(nonce.as_slice())
    .bind(data)
    .execute(db)
    .await
    .map(|_| ())
    .map_err(|error| error.to_string())
}

async fn delete(pool: &SqlitePool, id: &str) -> Result<(), String> {
    sqlx::query("DELETE FROM vault_items WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub fn key() -> VaultKey {
        Zeroizing::new(random().unwrap())
    }

    pub fn credential(name: &str) -> Credential {
        Credential {
            kind: Kind::Login,
            name: name.into(),
            username: "someone".into(),
            secret: "correct horse battery".into(),
            url: "https://example.com".into(),
            notes: "private note".into(),
            cookie_names: String::new(),
            expires: None,
        }
    }

    pub async fn pool() -> SqlitePool {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlx::query(include_str!("../migrations/0002_create_vault_items.sql"))
            .execute(&pool)
            .await
            .unwrap();
        pool
    }

    #[test]
    fn decrypts_only_with_the_right_key_and_untouched_data() {
        let key = Zeroizing::new(random().unwrap());
        let other = Zeroizing::new(random().unwrap());
        let (nonce, mut data) = encrypt(&key, "a", &credential("Mail")).unwrap();

        assert_eq!(
            decrypt(Some(&key), "a", &nonce, &data),
            Some(credential("Mail"))
        );
        let open = |key, id, data: &[u8]| decrypt::<Credential>(key, id, &nonce, data);
        assert_eq!(open(Some(&other), "a", &data), None);
        assert_eq!(open(Some(&key), "b", &data), None, "moved");
        assert_eq!(open(None, "a", &data), None);
        data[0] ^= 1;
        assert_eq!(open(Some(&key), "a", &data), None, "changed");
    }

    #[test]
    fn saves_lists_updates_and_deletes() {
        tauri::async_runtime::block_on(async {
            let pool = pool().await;
            let key = Zeroizing::new(random().unwrap());
            save(&pool, &key, None, credential("zeta")).await.unwrap();
            save(&pool, &key, None, credential(" Alpha "))
                .await
                .unwrap();

            let items = list(&pool, Some(&key)).await.unwrap();
            let [Summary::Readable { id, name, .. }, Summary::Readable { .. }] = &items[..] else {
                panic!("unexpected list: {items:?}");
            };
            assert_eq!(name, "Alpha");

            let mut changed = credential("Alpha");
            changed.kind = Kind::Secret;
            save(&pool, &key, Some(id.clone()), changed).await.unwrap();
            let saved = get(&pool, Some(&key), id).await.unwrap();
            assert_eq!((saved.kind, saved.username.as_str()), (Kind::Secret, ""));

            delete(&pool, id).await.unwrap();
            assert_eq!(list(&pool, Some(&key)).await.unwrap().len(), 1);
            assert!(get(&pool, Some(&key), id).await.is_err());
        });
    }

    #[test]
    fn stores_nothing_readable_and_reports_items_from_another_pc() {
        tauri::async_runtime::block_on(async {
            let pool = pool().await;
            let key = Zeroizing::new(random().unwrap());
            save(&pool, &key, None, credential("Mail")).await.unwrap();

            let (data,): (Vec<u8>,) = sqlx::query_as("SELECT data FROM vault_items")
                .fetch_one(&pool)
                .await
                .unwrap();
            let text = String::from_utf8_lossy(&data);
            for plain in ["Mail", "someone", "correct horse", "example", "private"] {
                assert!(!text.contains(plain));
            }

            for wrong in [None, Some(&Zeroizing::new(random().unwrap()))] {
                let items = list(&pool, wrong).await.unwrap();
                assert!(matches!(items[..], [Summary::Unreadable { .. }]));
            }
        });
    }

    #[test]
    fn reads_the_old_name_for_secrets() {
        assert_eq!(
            serde_json::from_str::<Kind>(r#""apiKey""#).unwrap(),
            Kind::Secret
        );
        assert_eq!(serde_json::to_string(&Kind::Secret).unwrap(), r#""secret""#);
        let old = r#"{"kind":"secret","name":"","username":"","secret":"","url":"","notes":""}"#;
        assert!(serde_json::from_str::<Credential>(old).is_ok());
    }

    #[test]
    fn only_cookies_keep_an_expiry_date() {
        tauri::async_runtime::block_on(async {
            let key = Zeroizing::new(random().unwrap());
            for (kind, kept) in [(Kind::Cookies, Some(5)), (Kind::Login, None)] {
                let pool = pool().await;
                let mut dated = credential("Site");
                dated.kind = kind;
                dated.expires = Some(5);
                save(&pool, &key, None, dated).await.unwrap();
                let items = list(&pool, Some(&key)).await.unwrap();
                let [Summary::Readable { expires, .. }] = items[..] else {
                    panic!("unexpected list: {items:?}");
                };
                assert_eq!(expires, kept);
            }
        });
    }

    #[test]
    fn rejects_incomplete_credentials() {
        tauri::async_runtime::block_on(async {
            let pool = pool().await;
            let key = Zeroizing::new(random().unwrap());
            assert!(save(&pool, &key, None, credential("  ")).await.is_err());
            let mut empty = credential("Mail");
            empty.secret.clear();
            assert!(save(&pool, &key, None, empty).await.is_err());
            let mut client = credential("App");
            client.kind = Kind::Client;
            client.username.clear();
            assert!(save(&pool, &key, None, client).await.is_err());
            assert!(list(&pool, Some(&key)).await.unwrap().is_empty());
        });
    }
}
