//! Encryption for the Vault screen, using Windows DPAPI.
//!
//! DPAPI ties the key to the signed-in Windows account: only that user, on
//! this PC, can decrypt. The frontend stores the base64 result in SQLite and
//! only ever gets plain text back when the user reveals a value. Copying
//! decrypts here and writes straight to the clipboard, then clears it.

use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;

/// How long a copied secret stays on the clipboard.
const CLEAR_CLIPBOARD_AFTER: Duration = Duration::from_secs(30);

/// Mixed into every encryption, so other programs running as the same user
/// can't decrypt our blobs with a plain DPAPI call.
const ENTROPY: &[u8] = b"omnify-vault-v1";

#[cfg(windows)]
mod dpapi {
    use std::ptr::{null, null_mut};

    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    fn blob(data: &[u8]) -> CRYPT_INTEGER_BLOB {
        CRYPT_INTEGER_BLOB {
            cbData: data.len() as u32,
            pbData: data.as_ptr() as *mut u8,
        }
    }

    /// Copies DPAPI's output and frees it.
    unsafe fn take(out: CRYPT_INTEGER_BLOB) -> Vec<u8> {
        let bytes = unsafe { std::slice::from_raw_parts(out.pbData, out.cbData as usize) }.to_vec();
        unsafe { LocalFree(out.pbData as _) };
        bytes
    }

    pub fn protect(data: &[u8], entropy: &[u8]) -> Result<Vec<u8>, String> {
        let input = blob(data);
        let entropy = blob(entropy);
        let mut out = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        let ok = unsafe {
            CryptProtectData(
                &input,
                null(),
                &entropy,
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 {
            return Err(format!("Encryption failed ({})", std::io::Error::last_os_error()));
        }
        Ok(unsafe { take(out) })
    }

    pub fn unprotect(data: &[u8], entropy: &[u8]) -> Result<Vec<u8>, String> {
        let input = blob(data);
        let entropy = blob(entropy);
        let mut out = CRYPT_INTEGER_BLOB { cbData: 0, pbData: null_mut() };
        let ok = unsafe {
            CryptUnprotectData(
                &input,
                null_mut(),
                &entropy,
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 {
            return Err(
                "Can't decrypt: this was saved by another Windows account or PC".to_string(),
            );
        }
        Ok(unsafe { take(out) })
    }
}

#[cfg(not(windows))]
mod dpapi {
    pub fn protect(_: &[u8], _: &[u8]) -> Result<Vec<u8>, String> {
        Err("The vault is only available on Windows".into())
    }
    pub fn unprotect(_: &[u8], _: &[u8]) -> Result<Vec<u8>, String> {
        Err("The vault is only available on Windows".into())
    }
}

fn decrypt(cipher: &str) -> Result<String, String> {
    let bytes = STANDARD.decode(cipher).map_err(|_| "Stored value is corrupted".to_string())?;
    let plain = dpapi::unprotect(&bytes, ENTROPY)?;
    String::from_utf8(plain).map_err(|_| "Stored value is corrupted".to_string())
}

/// Encrypts text for storage; returns base64.
#[tauri::command]
pub fn vault_encrypt(text: String) -> Result<String, String> {
    Ok(STANDARD.encode(dpapi::protect(text.as_bytes(), ENTROPY)?))
}

/// Decrypts a stored value so it can be shown.
#[tauri::command]
pub fn vault_reveal(cipher: String) -> Result<String, String> {
    decrypt(&cipher)
}

/// Decrypts a stored value onto the clipboard, and clears it again after
/// 30 seconds unless something else has been copied since.
#[tauri::command]
pub fn vault_copy(app: AppHandle, cipher: String) -> Result<(), String> {
    let plain = decrypt(&cipher)?;
    app.clipboard().write_text(plain.clone()).map_err(|e| e.to_string())?;
    std::thread::spawn(move || {
        std::thread::sleep(CLEAR_CLIPBOARD_AFTER);
        if app.clipboard().read_text().ok().as_deref() == Some(plain.as_str()) {
            let _ = app.clipboard().write_text(String::new());
        }
    });
    Ok(())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn round_trips_and_rejects_tampering() {
        let cipher = vault_encrypt("sk-test-123 ✓".into()).unwrap();
        assert!(!cipher.contains("sk-test"));
        assert_eq!(vault_reveal(cipher.clone()).unwrap(), "sk-test-123 ✓");

        let mut bytes = STANDARD.decode(&cipher).unwrap();
        let last = bytes.len() - 1;
        bytes[last] ^= 1;
        assert!(vault_reveal(STANDARD.encode(bytes)).is_err());
    }
}
