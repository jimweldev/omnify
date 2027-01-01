//! A copy of the vault and the family protected by a password instead of this PC's key, so it can be
//! opened on another PC.

use std::{
    collections::HashSet,
    fs::{self, File},
    io::Read,
    path::Path,
};

use argon2::{Algorithm, Argon2, Params, Version};
use base64::{Engine, prelude::BASE64_STANDARD};
use tauri_plugin_dialog::FileDialogBuilder;

use super::*;
use crate::{backup::with_suffix, family};

const FORMAT: &str = "omnify-vault";
const FORMAT_VERSION: u32 = 1;
const EXTENSION: &str = "omnivault";
const MIN_PASSWORD: usize = 12;
const SALT_LEN: usize = 16;
const MAX_FILE_BYTES: u64 = 50 * 1024 * 1024;
const INVALID: &str = "That file isn't an Omnify vault file, or it is damaged";

/// How much work it takes to try one password: memory in KiB and passes over it.
const MEMORY: u32 = if cfg!(test) { 64 } else { 64 * 1024 };
const PASSES: u32 = 3;
/// A file must not be able to use up all memory.
const MAX_MEMORY: u32 = 1024 * 1024;
const MAX_PASSES: u32 = 20;

#[derive(Serialize, Deserialize)]
struct VaultFile {
    format: String,
    version: u32,
    memory: u32,
    passes: u32,
    salt: String,
    nonce: String,
    data: String,
}

/// The id stays the same, because daily tasks refer to it.
#[derive(Serialize, Deserialize)]
struct Item {
    id: String,
    credential: Credential,
}

/// What is inside the encrypted data.
#[derive(Serialize, Deserialize)]
struct Contents {
    credentials: Vec<Item>,
    people: Vec<family::Item>,
}

#[derive(Serialize)]
pub struct Exported {
    path: String,
    credentials: usize,
    people: usize,
    /// Saved on another PC, so they aren't in the file.
    unreadable: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Imported {
    credentials: usize,
    people: usize,
    /// Already here, and left as they are.
    kept: usize,
}

fn file_dialog(window: &WebviewWindow, title: &str) -> FileDialogBuilder<tauri::Wry> {
    window
        .dialog()
        .file()
        .set_parent(window)
        .set_title(title)
        .add_filter("Omnify vault", &[EXTENSION])
}

/// Returns `None` if the user cancelled.
#[tauri::command]
pub async fn vault_export(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, SettingsState>,
    password: String,
) -> Result<Option<Exported>, String> {
    let password = Zeroizing::new(password);
    let key = load_key(&app)?;
    let (contents, unreadable) = readable(&state.pool, key.as_ref()).await?;
    let (credentials, people) = (contents.credentials.len(), contents.people.len());
    if credentials + people == 0 {
        return Err("There is nothing to export yet".into());
    }
    let text = run_blocking(move || seal(&contents, &password)).await?;

    let today = chrono::Local::now().format("%Y-%m-%d");
    let Some(target) = file_dialog(&window, "Export the vault")
        .set_file_name(format!("omnify-vault-{today}.{EXTENSION}"))
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let target = target.into_path().map_err(|error| error.to_string())?;
    let partial = with_suffix(&target, ".partial");
    fs::write(&partial, text)
        .and_then(|()| fs::rename(&partial, &target))
        .map_err(|error| error.to_string())?;
    Ok(Some(Exported {
        path: target.display().to_string(),
        credentials,
        people,
        unreadable,
    }))
}

/// Returns the path of the chosen file, or `None` if the user cancelled.
#[tauri::command]
pub async fn vault_choose_import(window: WebviewWindow) -> Result<Option<String>, String> {
    let Some(source) = file_dialog(&window, "Import a vault").blocking_pick_file() else {
        return Ok(None);
    };
    let source = source.into_path().map_err(|error| error.to_string())?;
    parse(&read_file(&source)?)?;
    Ok(Some(source.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn vault_import(
    app: AppHandle,
    state: State<'_, SettingsState>,
    path: String,
    password: String,
) -> Result<Imported, String> {
    let password = Zeroizing::new(password);
    let contents = run_blocking(move || open(&read_file(path.as_ref())?, &password)).await?;
    let imported = merge(&state.pool, &load_or_create_key(&app)?, contents).await?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(imported)
}

/// Turning a password into a key is slow on purpose.
async fn run_blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

fn read_file(path: &Path) -> Result<String, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    let mut text = String::new();
    file.take(MAX_FILE_BYTES)
        .read_to_string(&mut text)
        .map_err(|_| INVALID)?;
    Ok(text)
}

/// Also counts what can't be read.
async fn readable(pool: &SqlitePool, key: Option<&VaultKey>) -> Result<(Contents, usize), String> {
    let (people, mut unreadable) = family::readable(pool, key).await?;
    let mut credentials = Vec::new();
    for (id, credential) in read_all(pool, key).await? {
        match credential {
            Some(credential) => credentials.push(Item { id, credential }),
            None => unreadable += 1,
        }
    }
    let contents = Contents {
        credentials,
        people,
    };
    Ok((contents, unreadable))
}

fn derive(password: &str, salt: &[u8], memory: u32, passes: u32) -> Result<VaultKey, String> {
    let params =
        Params::new(memory, passes, 1, Some(KEY_LEN)).map_err(|error| error.to_string())?;
    let mut key = Zeroizing::new([0; KEY_LEN]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, key.as_mut_slice())
        .map_err(|error| error.to_string())?;
    Ok(key)
}

fn seal(contents: &Contents, password: &str) -> Result<String, String> {
    if password.chars().count() < MIN_PASSWORD {
        return Err(format!("Use at least {MIN_PASSWORD} characters"));
    }
    let salt = random::<SALT_LEN>()?;
    let nonce = random::<NONCE_LEN>()?;
    let json = Zeroizing::new(serde_json::to_vec(contents).map_err(|error| error.to_string())?);
    let payload = Payload {
        msg: &json,
        aad: FORMAT.as_bytes(),
    };
    let data = cipher(&derive(password, &salt, MEMORY, PASSES)?)
        .encrypt(&XNonce::from(nonce), payload)
        .map_err(|_| "Couldn't encrypt the vault")?;
    serde_json::to_string_pretty(&VaultFile {
        format: FORMAT.into(),
        version: FORMAT_VERSION,
        memory: MEMORY,
        passes: PASSES,
        salt: BASE64_STANDARD.encode(salt),
        nonce: BASE64_STANDARD.encode(nonce),
        data: BASE64_STANDARD.encode(data),
    })
    .map_err(|error| error.to_string())
}

fn parse(text: &str) -> Result<VaultFile, String> {
    let file: VaultFile = serde_json::from_str(text).map_err(|_| INVALID)?;
    if file.format != FORMAT || file.memory > MAX_MEMORY || file.passes > MAX_PASSES {
        return Err(INVALID.into());
    }
    if file.version > FORMAT_VERSION {
        return Err("That file is from a newer version of Omnify. Update first.".into());
    }
    Ok(file)
}

fn open(text: &str, password: &str) -> Result<Contents, String> {
    let file = parse(text)?;
    let decode = |text: &str| BASE64_STANDARD.decode(text).map_err(|_| INVALID);
    let nonce: [u8; NONCE_LEN] = decode(&file.nonce)?.try_into().map_err(|_| INVALID)?;
    let data = decode(&file.data)?;
    let key = derive(password, &decode(&file.salt)?, file.memory, file.passes)?;
    let payload = Payload {
        msg: &data,
        aad: FORMAT.as_bytes(),
    };
    let json = cipher(&key)
        .decrypt(&XNonce::from(nonce), payload)
        .map_err(|_| "Wrong password, or the file is damaged")?;
    serde_json::from_slice(&Zeroizing::new(json)).map_err(|_| INVALID.into())
}

/// Adds what is missing or can't be read here. Adds everything or nothing.
async fn merge(pool: &SqlitePool, key: &VaultKey, contents: Contents) -> Result<Imported, String> {
    let readable_credentials: HashSet<String> = read_all(pool, Some(key))
        .await?
        .into_iter()
        .filter_map(|(id, credential)| credential.map(|_| id))
        .collect();
    let readable_people: HashSet<String> = family::read_all(pool, Some(key))
        .await?
        .into_iter()
        .filter_map(|row| row.person.map(|_| row.id))
        .collect();
    let mut imported = Imported {
        credentials: 0,
        people: 0,
        kept: 0,
    };
    let mut transaction = pool.begin().await.map_err(|error| error.to_string())?;
    for Item { id, credential } in contents.credentials {
        if readable_credentials.contains(&id) {
            imported.kept += 1;
            continue;
        }
        store(&mut *transaction, key, &id, &credential).await?;
        imported.credentials += 1;
    }
    for family::Item { id, person } in contents.people {
        if readable_people.contains(&id) {
            imported.kept += 1;
            continue;
        }
        family::store(&mut *transaction, key, &id, &person).await?;
        imported.people += 1;
    }
    transaction
        .commit()
        .await
        .map_err(|error| error.to_string())?;
    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::{
        super::tests::{credential, key},
        *,
    };

    const PASSWORD: &str = "a long enough password";

    async fn pool() -> SqlitePool {
        let pool = super::super::tests::pool().await;
        family::tests::add_table(&pool).await;
        pool
    }

    #[test]
    fn moves_everything_to_another_pc() {
        tauri::async_runtime::block_on(async {
            let (old_pc, old_key) = (pool().await, key());
            for name in ["Mail", "Bank"] {
                save(&old_pc, &old_key, None, credential(name))
                    .await
                    .unwrap();
            }
            let ana = family::tests::person("Ana", "1990-05-03");
            family::store(&old_pc, &old_key, "ana", &ana).await.unwrap();

            let (contents, unreadable) = readable(&old_pc, Some(&old_key)).await.unwrap();
            assert_eq!(contents.credentials.len(), 2);
            assert_eq!((contents.people.len(), unreadable), (1, 0));
            let first = &contents.credentials[0];
            let text = seal(&contents, PASSWORD).unwrap();
            for plain in [
                "Mail",
                "someone",
                "correct horse",
                "Ana",
                "asthma",
                &first.id,
            ] {
                assert!(!text.contains(plain));
            }
            let imported = |credentials, people, kept| {
                Ok(Imported {
                    credentials,
                    people,
                    kept,
                })
            };
            let file = || open(&text, PASSWORD).unwrap();

            // The restored database has everything, but the new PC can't read it.
            let new_key = key();
            assert_eq!(readable(&old_pc, Some(&new_key)).await.unwrap().1, 3);
            assert_eq!(merge(&old_pc, &new_key, file()).await, imported(2, 1, 0));
            let moved = get(&old_pc, Some(&new_key), &first.id).await.unwrap();
            assert_eq!(moved, first.credential);
            let (after, _) = readable(&old_pc, Some(&new_key)).await.unwrap();
            assert_eq!(after.people, contents.people);

            // Newer changes win over the file.
            save(
                &old_pc,
                &new_key,
                Some(first.id.clone()),
                credential("Renamed"),
            )
            .await
            .unwrap();
            assert_eq!(merge(&old_pc, &new_key, file()).await, imported(0, 0, 3));
            let kept = get(&old_pc, Some(&new_key), &first.id).await.unwrap();
            assert_eq!(kept.name, "Renamed");

            let empty = pool().await;
            assert_eq!(merge(&empty, &new_key, file()).await, imported(2, 1, 0));
        });
    }

    #[test]
    fn rejects_wrong_passwords_and_changed_files() {
        let contents = Contents {
            credentials: vec![Item {
                id: "a".into(),
                credential: credential("Mail"),
            }],
            people: Vec::new(),
        };
        assert!(seal(&contents, "short").is_err());
        let text = seal(&contents, PASSWORD).unwrap();
        assert!(open(&text, PASSWORD).is_ok());
        assert!(open(&text, "another long password").is_err());

        let change = |edit: fn(&mut VaultFile)| {
            let mut file = parse(&text).unwrap();
            edit(&mut file);
            open(&serde_json::to_string(&file).unwrap(), PASSWORD).err()
        };
        assert!(change(|file| file.data.replace_range(0..4, "AAAA")).is_some());
        assert!(change(|file| file.nonce.clear()).is_some());
        assert!(change(|file| file.salt.clear()).is_some());
        assert!(change(|file| file.memory = u32::MAX).is_some());
        assert!(change(|file| file.passes = 0).is_some());
        assert!(
            change(|file| file.version += 1)
                .unwrap()
                .contains("newer version")
        );
        assert!(open("not a vault", PASSWORD).is_err());
    }
}
