//! A window where the user signs in to a website, so its cookies can be kept in the vault.

use std::{fs, io, path::PathBuf, thread, time::Duration};

use serde::Serialize;
use tauri::{
    AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent, async_runtime,
    webview::Cookie,
};

pub const LABEL: &str = "sign-in";
/// Kept apart from Omnify's own data, so it can be cleared on its own.
const DATA_DIR: &str = "sign-in";

#[derive(Debug, PartialEq, Serialize)]
pub struct Cookies {
    /// As sent in a `Cookie` header.
    header: String,
    count: usize,
    /// Unix seconds of the first one to expire, or `None` if they last for the session.
    expires: Option<i64>,
}

/// Opens the website and waits until the user closes the window. Returns the cookies with
/// the given names, or all of the site's cookies if no names are given.
#[tauri::command]
pub async fn sign_in(app: AppHandle, url: String, names: String) -> Result<Cookies, String> {
    let url = parse_url(&url)?;
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.set_focus();
        return Err("The sign-in window is already open".into());
    }

    let window = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::External(url.clone()))
        .title(title(&url))
        .inner_size(1000.0, 760.0)
        .center()
        .data_directory(data_dir(&app)?)
        .on_navigation(is_website)
        // There is no address bar, so show which site this is.
        .on_page_load(|window, page| {
            let _ = window.set_title(&title(page.url()));
        })
        .build()
        .map_err(|error| error.to_string())?;

    let (closed, mut wait) = async_runtime::channel(1);
    window.on_window_event({
        let window = window.clone();
        move |event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // The cookies can only be read while the window exists.
                api.prevent_close();
                let _ = window.hide();
                let _ = closed.try_send(());
            }
        }
    });
    wait.recv().await;

    // On Windows this blocks, and never returns on the main thread.
    let cookies = async_runtime::spawn_blocking({
        let window = window.clone();
        move || window.cookies_for_url(url)
    })
    .await;
    let _ = window.destroy();
    let cookies = cookies
        .map_err(|error| error.to_string())?
        .map_err(|error| format!("Couldn't read the cookies: {error}"))?;
    pick(&cookies, &names)
}

/// Signs the window out of every website. Cookies in the vault stay.
#[tauri::command]
pub async fn clear_sign_ins(app: AppHandle) -> Result<(), String> {
    if app.get_webview_window(LABEL).is_some() {
        return Err("Close the sign-in window first".into());
    }
    let dir = data_dir(&app)?;
    async_runtime::spawn_blocking(move || {
        // The browser keeps its files open for a moment after the window closes.
        let mut tries = 20;
        loop {
            match fs::remove_dir_all(&dir) {
                Ok(()) => return Ok(()),
                Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
                Err(error) if tries == 0 => {
                    return Err(format!("Couldn't clear the sign-ins: {error}"));
                }
                Err(_) => tries -= 1,
            }
            thread::sleep(Duration::from_millis(500));
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|dir| dir.join(DATA_DIR))
        .map_err(|error| error.to_string())
}

fn title(url: &Url) -> String {
    let site = url.host_str().unwrap_or("Sign in");
    format!("{site} - Close this window when you're signed in")
}

fn parse_url(text: &str) -> Result<Url, String> {
    let text = text.trim();
    let url = if text.contains("://") {
        Url::parse(text)
    } else {
        Url::parse(&format!("https://{text}"))
    };
    let url = url.map_err(|_| "Enter the website's address, such as https://example.com")?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    if url.scheme() == "https" || (url.scheme() == "http" && local) {
        Ok(url)
    } else {
        Err("Use an https:// address, so your sign-in can't be read on the way".into())
    }
}

/// Keeps websites away from Omnify's own pages, such as http://tauri.localhost.
fn is_website(url: &Url) -> bool {
    match url.scheme() {
        "http" | "https" => !url
            .host_str()
            .is_some_and(|host| host.ends_with(".localhost")),
        "about" | "blob" | "data" => true,
        _ => false,
    }
}

fn pick(cookies: &[Cookie], names: &str) -> Result<Cookies, String> {
    let names: Vec<_> = names
        .split([',', ';', ' ', '\n'])
        .filter(|name| !name.is_empty())
        .collect();
    let picked: Vec<_> = if names.is_empty() {
        cookies.iter().collect()
    } else {
        let find = |name: &&str| cookies.iter().find(|cookie| cookie.name() == *name);
        let missing: Vec<_> = names
            .iter()
            .filter(|name| find(name).is_none())
            .copied()
            .collect();
        if !missing.is_empty() {
            return Err(format!(
                "The website didn't set {}. Check the names, and that you were signed in \
                 before you closed the window",
                missing.join(", ")
            ));
        }
        names.iter().filter_map(find).collect()
    };
    if picked.is_empty() {
        return Err("The website has no cookies. Sign in before you close the window".into());
    }
    Ok(Cookies {
        header: picked
            .iter()
            .map(|cookie| format!("{}={}", cookie.name(), cookie.value()))
            .collect::<Vec<_>>()
            .join("; "),
        count: picked.len(),
        expires: picked
            .iter()
            .filter_map(|cookie| cookie.expires_datetime())
            .map(|expires| expires.unix_timestamp())
            .min(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_cookies_by_name_in_the_given_order() {
        let cookies: Vec<_> = [
            "a=1; Expires=Wed, 03 Mar 2027 00:00:00 GMT",
            "b=x=y",
            "c=3; Expires=Mon, 01 Mar 2027 00:00:00 GMT",
        ]
        .map(|text| Cookie::parse(text).unwrap())
        .into();

        let picked = pick(&cookies, "b, a").unwrap();
        assert_eq!(picked.header, "b=x=y; a=1");
        assert_eq!((picked.count, picked.expires), (2, Some(1_804_032_000)));
        let all = pick(&cookies, " ").unwrap();
        assert_eq!(all.header, "a=1; b=x=y; c=3");
        assert_eq!(all.expires, Some(1_803_859_200));
        assert_eq!(pick(&cookies, "b").unwrap().expires, None);

        let error = pick(&cookies, "a,d,e").unwrap_err();
        assert!(error.contains("didn't set d, e."), "{error}");
        assert!(pick(&[], "").is_err());
    }

    #[test]
    fn opens_only_safe_websites() {
        for good in [
            "example.com",
            " https://a.example.com/x?y=1 ",
            "http://localhost:3000",
        ] {
            assert!(parse_url(good).is_ok(), "{good}");
        }
        for bad in [
            "",
            "http://example.com",
            "file:///C:/x",
            "javascript://x",
            "http://tauri.localhost",
        ] {
            assert!(parse_url(bad).is_err(), "{bad}");
        }

        let allowed = |url: &str| is_website(&Url::parse(url).unwrap());
        assert!(allowed("https://example.com") && allowed("about:blank"));
        for own in [
            "http://tauri.localhost/",
            "http://ipc.localhost/vault_get",
            "tauri://localhost",
            "file:///C:/x",
        ] {
            assert!(!allowed(own), "{own}");
        }
    }
}
