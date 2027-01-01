//! The API requests of a daily task. They run in order, and each one can use vault
//! credentials and the responses of the ones before it, written as:
//!
//! - `{{vault.My login.username}}`, `.password` or `.basic` (both, for Basic sign-in)
//! - `{{request1.access_token}}`, `{{request1.items.0.id}}` or `{{request1}}` for all of it

use std::{collections::BTreeMap, net::IpAddr, time::Duration};

use base64::{Engine, prelude::BASE64_STANDARD};
use reqwest::{
    Client, ClientBuilder, Url,
    header::{CONTENT_TYPE, HeaderMap, HeaderName, HeaderValue},
    redirect::Policy,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

const TIMEOUT: Duration = Duration::from_secs(30);
const RESPONSE_BYTES: usize = 1024 * 1024;
const SHOWN_CHARS: usize = 2000;
const MAX_FIELDS: usize = 50;
const REASON_CHARS: usize = 200;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
enum Method {
    Get,
    Post,
    Put,
    Patch,
    Delete,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    method: Method,
    url: String,
    /// One `Name: value` per line.
    headers: String,
    body: String,
    /// A response field that shows whether it really worked, for servers that answer
    /// "200 OK" to everything. Empty for no check.
    #[serde(default)]
    check_field: String,
    /// What the field must be. Commas separate several accepted values.
    #[serde(default)]
    check_values: String,
}

/// The parts of a vault credential a request can use.
pub struct Login {
    pub username: String,
    pub secret: String,
}

impl Login {
    fn basic(&self) -> String {
        BASE64_STANDARD.encode(format!("{}:{}", self.username, self.secret))
    }
}

/// Vault credentials by the name the requests use.
pub type Logins = BTreeMap<String, Login>;

/// How a request went. Shown after a manual run or a test, never stored.
#[derive(Debug, Serialize)]
pub struct Reply {
    pub ok: bool,
    pub message: String,
    /// The start of the response, without vault secrets.
    body: String,
    /// The values in the response that later requests can use.
    fields: Vec<String>,
}

const NOT_CONNECTED: &str = "couldn't connect to the server";

impl Reply {
    pub fn failed(message: String) -> Self {
        Self {
            ok: false,
            message,
            body: String::new(),
            fields: Vec::new(),
        }
    }
}

/// Whether no request reached its server, so sending them again can't repeat anything.
pub fn nothing_sent(replies: &[Reply]) -> bool {
    matches!(replies, [reply] if !reply.ok && reply.message == NOT_CONNECTED)
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum LoginPart {
    Username,
    Secret,
    Basic,
}

/// What a `{{...}}` stands for.
#[derive(Debug, PartialEq)]
enum Source<'a> {
    Vault {
        name: &'a str,
        part: LoginPart,
    },
    /// `request` counts from 1.
    Response {
        request: usize,
        path: &'a str,
    },
}

impl<'a> Source<'a> {
    fn parse(token: &'a str) -> Result<Self, String> {
        let unknown = || format!("{{{{{token}}}}} isn't something Omnify can fill in");
        let trimmed = token.trim();
        if let Some(rest) = trimmed.strip_prefix("vault.") {
            // The name itself can contain dots.
            let (name, part) = rest.rsplit_once('.').ok_or_else(unknown)?;
            let part = match part {
                "username" | "client_id" => LoginPart::Username,
                "password" | "secret" | "client_secret" | "cookies" => LoginPart::Secret,
                "basic" => LoginPart::Basic,
                _ => return Err(unknown()),
            };
            return Ok(Self::Vault { name, part });
        }
        let rest = trimmed.strip_prefix("request").ok_or_else(unknown)?;
        let (number, path) = rest.split_once('.').unwrap_or((rest, ""));
        let request = number.parse().map_err(|_| unknown())?;
        Ok(Self::Response { request, path })
    }
}

/// Replaces every `{{...}}`. What is filled in is not searched again.
fn fill<'a>(
    text: &'a str,
    lookup: &dyn Fn(Source<'a>) -> Result<String, String>,
    escape: fn(&str) -> String,
) -> Result<String, String> {
    let mut filled = String::new();
    let mut rest = text;
    while let Some((before, after)) = rest.split_once("{{") {
        let Some((token, after)) = after.split_once("}}") else {
            break;
        };
        filled.push_str(before);
        filled.push_str(&escape(&lookup(Source::parse(token)?)?));
        rest = after;
    }
    filled.push_str(rest);
    Ok(filled)
}

/// The vault names used in the requests.
pub fn vault_names(requests: &[Request]) -> Result<Vec<String>, String> {
    let mut names = Vec::new();
    for text in requests
        .iter()
        .flat_map(|request| [&request.url, &request.headers, &request.body])
    {
        let mut rest = text.as_str();
        while let Some((token, after)) = rest
            .split_once("{{")
            .and_then(|(_, after)| after.split_once("}}"))
        {
            if let Source::Vault { name, .. } = Source::parse(token)?
                && !names.iter().any(|known| known == name)
            {
                names.push(name.to_string());
            }
            rest = after;
        }
    }
    Ok(names)
}

/// Finds mistakes when the task is saved instead of when it runs.
pub fn validate(requests: &[Request]) -> Result<(), String> {
    for (index, request) in requests.iter().enumerate() {
        let number = index + 1;
        let lookup = |source: Source| match source {
            Source::Response { request, .. } if request == 0 || request >= number => Err(format!(
                "it can only use responses of earlier requests, not of request {request}"
            )),
            _ => Ok("x".into()),
        };
        request
            .validate_check()
            .and_then(|()| request.build(&lookup))
            .map_err(|error| format!("Request {number}: {error}"))?;
    }
    Ok(())
}

/// Sends the requests in order and stops at the first one that fails.
pub async fn send_all(requests: &[Request], logins: &Logins) -> Vec<Reply> {
    let mut replies = Vec::new();
    let mut responses = Vec::new();
    for request in requests {
        let reply = match request.send(logins, &responses).await {
            Ok((mut ok, mut message, body)) => {
                let response = serde_json::from_str(&body).unwrap_or(Value::String(body.clone()));
                if ok && let Err(reason) = request.check(&response) {
                    ok = false;
                    // Shortened and without secrets, because the message is stored.
                    message = hide_secrets(reason, logins)
                        .chars()
                        .take(REASON_CHARS)
                        .collect();
                }
                let mut fields = Vec::new();
                list_fields(&response, String::new(), &mut fields);
                responses.push(response);
                Reply {
                    ok,
                    message,
                    body: hide_secrets(body, logins)
                        .chars()
                        .take(SHOWN_CHARS)
                        .collect(),
                    fields,
                }
            }
            Err(message) => Reply::failed(message),
        };
        let ok = reply.ok;
        replies.push(reply);
        if !ok {
            break;
        }
    }
    replies
}

impl Request {
    fn validate_check(&self) -> Result<(), String> {
        match (self.check_field.trim(), self.check_values.trim()) {
            ("", "") => Ok(()),
            ("", _) => Err("enter the response field for the success check".into()),
            (_, "") => Err("enter the value for the success check".into()),
            _ => Ok(()),
        }
    }

    /// Compares the response with the success check, if there is one.
    fn check(&self, response: &Value) -> Result<(), String> {
        let field = self.check_field.trim();
        if field.is_empty() {
            return Ok(());
        }
        let Some(value) = find_field(response, field) else {
            return Err(format!("the response has no \"{field}\""));
        };
        if self
            .check_values
            .split(',')
            .any(|accepted| accepted.trim() == value.trim())
        {
            return Ok(());
        }
        // Many servers explain themselves here.
        let explanation = response
            .get("message")
            .and_then(Value::as_str)
            .filter(|message| !message.is_empty() && field != "message")
            .map(|message| format!(" ({message})"))
            .unwrap_or_default();
        Err(format!("{field} is {value}{explanation}"))
    }

    async fn send(
        &self,
        logins: &Logins,
        responses: &[Value],
    ) -> Result<(bool, String, String), String> {
        let lookup = |source: Source| match source {
            Source::Vault { name, part } => logins
                .get(name)
                .map(|login| match part {
                    LoginPart::Username => login.username.clone(),
                    LoginPart::Secret => login.secret.clone(),
                    LoginPart::Basic => login.basic(),
                })
                .ok_or_else(|| format!("\"{name}\" isn't in the vault")),
            Source::Response { request, path } => request
                .checked_sub(1)
                .and_then(|index| responses.get(index))
                .and_then(|response| find_field(response, path))
                .ok_or_else(|| format!("the response of request {request} has no \"{path}\"")),
        };
        // The URL is left out of errors, because it can contain a secret.
        let describe = |error: reqwest::Error| {
            if error.is_timeout() {
                "no answer within 30 seconds".to_string()
            } else if error.is_connect() {
                NOT_CONNECTED.to_string()
            } else {
                error.without_url().to_string()
            }
        };
        let request = self.build(&lookup)?;
        let mut response = client()?.execute(request).await.map_err(describe)?;

        let status = response.status();
        let mut message = status.to_string();
        if status.is_redirection() {
            message.push_str(". Redirects aren't followed, so use the final URL");
        }
        let mut bytes = Vec::new();
        while bytes.len() < RESPONSE_BYTES {
            match response.chunk().await {
                Ok(Some(chunk)) => bytes.extend_from_slice(&chunk),
                // The status already says whether the request worked.
                Ok(None) | Err(_) => break,
            }
        }
        let body = String::from_utf8_lossy(&bytes).into_owned();
        Ok((status.is_success(), message, body))
    }

    fn build<'a>(
        &'a self,
        lookup: &dyn Fn(Source<'a>) -> Result<String, String>,
    ) -> Result<reqwest::Request, String> {
        let as_is: fn(&str) -> String = str::to_string;

        let written = parse_url(&self.url)?;
        let host = written.host_str().unwrap_or_default();
        if host.contains(['{', '}']) || host.contains("%7B") {
            return Err("write the server name in the URL yourself, it can't be filled in".into());
        }
        let uses_values = [&self.url, &self.headers, &self.body]
            .iter()
            .any(|text| text.contains("{{"));
        if uses_values && written.scheme() != "https" && !is_local(&written) {
            return Err(
                "use an https:// URL, so the filled in values can't be read on the way".into(),
            );
        }
        let url = parse_url(&fill(&self.url, lookup, escape_url)?)?;

        let mut headers = HeaderMap::new();
        for line in self.headers.lines().filter(|line| !line.trim().is_empty()) {
            let (name, value) = line
                .split_once(':')
                .ok_or_else(|| format!("write the header \"{}\" as Name: value", line.trim()))?;
            let name: HeaderName = name
                .trim()
                .parse()
                .map_err(|_| format!("\"{}\" isn't a valid header name", name.trim()))?;
            // The value can be a secret, so the error doesn't repeat it.
            let value = HeaderValue::from_str(&fill(value.trim(), lookup, as_is)?)
                .map_err(|_| format!("the header {name} has characters that can't be sent"))?;
            headers.append(name, value);
        }

        let has_body = !self.body.trim().is_empty();
        // Zeros keep it valid both inside quotes and as a bare number.
        let looks_like_json = || {
            fill(&self.body, &|_| Ok("0".into()), as_is)
                .is_ok_and(|body| serde_json::from_str::<Value>(&body).is_ok())
        };
        if has_body && !headers.contains_key(CONTENT_TYPE) && looks_like_json() {
            headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
        }
        // A quote in a password must not break the body around it.
        let content_type = headers
            .get(CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .unwrap_or_default();
        let escape = if content_type.contains("json") {
            escape_json
        } else if content_type.contains("x-www-form-urlencoded") {
            escape_url
        } else {
            as_is
        };

        let method = match self.method {
            Method::Get => reqwest::Method::GET,
            Method::Post => reqwest::Method::POST,
            Method::Put => reqwest::Method::PUT,
            Method::Patch => reqwest::Method::PATCH,
            Method::Delete => reqwest::Method::DELETE,
        };
        let mut request = client()?.request(method, url).headers(headers);
        if has_body {
            request = request.body(fill(&self.body, lookup, escape)?);
        }
        request
            .build()
            .map_err(|error| error.without_url().to_string())
    }
}

fn client_builder() -> ClientBuilder {
    // The same TLS library as the updater. Fails if it is already installed, which is fine.
    #[expect(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    Client::builder()
}

/// For a large public file. It can redirect, because nothing secret is sent.
pub fn download_client(timeout: Duration) -> Result<Client, String> {
    client_builder()
        .timeout(timeout)
        .user_agent("Omnify")
        .build()
        .map_err(|error| error.to_string())
}

fn client() -> Result<Client, String> {
    client_builder()
        .timeout(TIMEOUT)
        // A redirect could carry a credential to another server.
        .redirect(Policy::none())
        .user_agent("Omnify")
        .build()
        .map_err(|error| error.to_string())
}

fn parse_url(url: &str) -> Result<Url, String> {
    Url::parse(url.trim())
        .ok()
        .filter(|url| matches!(url.scheme(), "http" | "https"))
        .ok_or_else(|| "enter a full URL, starting with https://".into())
}

/// This computer or the local network, where https is rarely available.
fn is_local(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    match host.trim_matches(['[', ']']).parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        Ok(IpAddr::V6(ip)) => ip.is_loopback() || ip.is_unique_local(),
        Err(_) => !host.contains('.') || host.ends_with(".localhost") || host.ends_with(".local"),
    }
}

/// Follows a path such as `items.0.id`. An empty path is the whole response.
fn find_field(response: &Value, path: &str) -> Option<String> {
    let found = path.split('.').filter(|key| !key.is_empty()).try_fold(
        response,
        |value, key| match value {
            Value::Array(items) => items.get(key.parse::<usize>().ok()?),
            _ => value.get(key),
        },
    )?;
    match found {
        Value::Null => None,
        Value::String(text) => Some(text.clone()),
        other => Some(other.to_string()),
    }
}

/// Collects the paths of all single values, for the menu that inserts them.
fn list_fields(value: &Value, path: String, fields: &mut Vec<String>) {
    let join = |key: &str| match path.as_str() {
        "" => key.to_string(),
        path => format!("{path}.{key}"),
    };
    match value {
        Value::Object(entries) => {
            for (key, value) in entries {
                // Such a key can't be written in a path.
                if !key.is_empty() && !key.contains(['.', '{', '}']) {
                    list_fields(value, join(key), fields);
                }
            }
        }
        Value::Array(items) => {
            for (index, value) in items.iter().enumerate() {
                list_fields(value, join(&index.to_string()), fields);
            }
        }
        Value::Null => {}
        _ if !path.is_empty() && fields.len() < MAX_FIELDS => fields.push(path),
        _ => {}
    }
}

fn hide_secrets(mut text: String, logins: &Logins) -> String {
    for login in logins.values() {
        for secret in [&login.secret, &escape_json(&login.secret), &login.basic()] {
            if !secret.is_empty() {
                text = text.replace(secret.as_str(), "[secret]");
            }
        }
    }
    text
}

/// For use between the quotes of a JSON string.
fn escape_json(text: &str) -> String {
    let quoted = Value::from(text).to_string();
    quoted[1..quoted.len() - 1].to_string()
}

fn escape_url(text: &str) -> String {
    text.bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                char::from(byte).to_string()
            }
            _ => format!("%{byte:02X}"),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn request(url: &str, headers: &str, body: &str) -> Request {
        Request {
            method: Method::Post,
            url: url.into(),
            headers: headers.into(),
            body: body.into(),
            check_field: String::new(),
            check_values: String::new(),
        }
    }

    fn example(source: Source) -> Result<String, String> {
        Ok(match source {
            Source::Vault { name, part } => {
                assert_eq!(name, "My v1.0 login");
                match part {
                    LoginPart::Username => "me",
                    LoginPart::Secret => r#"p"a&s"#,
                    LoginPart::Basic => "bWU=",
                }
            }
            Source::Response { request: 1, path } => {
                return find_field(&json!({"token": "t-1", "user": {"ids": [7]}}), path)
                    .ok_or("missing".into());
            }
            Source::Response { .. } => "{{vault.My v1.0 login.secret}}",
        }
        .into())
    }

    fn header<'a>(request: &'a reqwest::Request, name: &str) -> &'a str {
        request.headers()[name].to_str().unwrap()
    }

    fn body(request: &reqwest::Request) -> &str {
        std::str::from_utf8(request.body().unwrap().as_bytes().unwrap()).unwrap()
    }

    #[test]
    fn fills_in_and_escapes_values() {
        let json = request(
            "https://example.com/{{request1.user.ids.0}}?key={{vault.My v1.0 login.secret}}",
            "Authorization: Bearer {{request1.token}}\n\nX-Basic: Basic {{vault.My v1.0 login.basic}}",
            r#"{"username":"{{vault.My v1.0 login.username}}","password":"{{ vault.My v1.0 login.password }}","id":{{request1.user.ids.0}}}"#,
        );
        let built = json.build(&example).unwrap();
        assert_eq!(built.url().as_str(), "https://example.com/7?key=p%22a%26s");
        assert_eq!(header(&built, "authorization"), "Bearer t-1");
        assert_eq!(header(&built, "x-basic"), "Basic bWU=");
        assert_eq!(header(&built, "content-type"), "application/json");
        assert_eq!(
            body(&built),
            r#"{"username":"me","password":"p\"a&s","id":7}"#
        );

        let form = request(
            "https://example.com",
            "Content-Type: application/x-www-form-urlencoded",
            "password={{vault.My v1.0 login.password}}",
        );
        assert_eq!(body(&form.build(&example).unwrap()), "password=p%22a%26s");

        // A response can't make Omnify reveal something from the vault.
        let tricky = request("https://example.com", "", "{{request2}}");
        assert_eq!(
            body(&tricky.build(&example).unwrap()),
            "{{vault.My v1.0 login.secret}}"
        );
    }

    #[test]
    fn finds_mistakes_before_saving() {
        let token = "{{vault.A.secret}}";
        let ok = |url, headers, body| validate(&[request(url, headers, body)]);
        assert!(ok("https://example.com", "", token).is_ok());
        assert!(ok("http://example.com", "", "plain").is_ok());
        for url in [
            "http://localhost:3000",
            "http://192.168.1.5/x",
            "http://[::1]/",
        ] {
            assert!(ok(url, "", token).is_ok(), "{url}");
        }
        for (url, headers, body) in [
            ("", "", ""),
            ("example.com", "", ""),
            ("ftp://example.com", "", ""),
            ("http://example.com", "", token),
            ("https://{{vault.A.secret}}/x", "", ""),
            ("https://{{vault.A.secret}}.example.com/x", "", ""),
            ("https://example.com", "no colon", ""),
            ("https://example.com", "bad name: 1", ""),
            ("https://example.com", "", "{{typo}}"),
            ("https://example.com", "", "{{vault.A.pin}}"),
            ("https://example.com", "", "{{request1.id}}"),
            ("https://example.com", "", "{{request0.id}}"),
        ] {
            assert!(ok(url, headers, body).is_err(), "{url} {headers} {body}");
        }
        let first = request("https://example.com", "", "");
        let second = request("https://example.com", "", "{{request1.id}}");
        assert!(validate(&[first, second]).is_ok());
    }

    #[test]
    fn checks_whether_it_really_worked() {
        let mut request = request("https://example.com", "", "");
        let answer = |code: i32, message: &str| json!({"retcode": code, "message": message});
        assert!(request.check(&answer(-100, "")).is_ok(), "no check");

        request.check_field = " retcode ".into();
        assert!(
            validate(std::slice::from_ref(&request)).is_err(),
            "no value"
        );
        request.check_values = "0, -5003".into();
        assert!(validate(std::slice::from_ref(&request)).is_ok());
        for code in [0, -5003] {
            assert!(request.check(&answer(code, "OK")).is_ok());
        }
        assert_eq!(
            request.check(&answer(-100, "Not logged in")).unwrap_err(),
            "retcode is -100 (Not logged in)"
        );
        assert_eq!(
            request.check(&json!({})).unwrap_err(),
            "the response has no \"retcode\""
        );

        request.check_field.clear();
        assert!(validate(&[request]).is_err(), "no field");
    }

    #[test]
    fn lists_names_and_fields() {
        let text = "{{vault.A.username}} {{vault.A.password}} {{request1.x}} {{vault.B.b.secret}}";
        let names = vault_names(&[request("", "", text)]).unwrap();
        assert_eq!(names, ["A", "B.b"]);

        let mut fields = Vec::new();
        let response = json!({"a": {"b": [1, {"c": true}]}, "n": null, "x.y": 1});
        list_fields(&response, String::new(), &mut fields);
        assert_eq!(fields, ["a.b.0", "a.b.1.c"]);
        assert_eq!(find_field(&response, "a.b.1.c").unwrap(), "true");
        assert_eq!(find_field(&response, "n"), None);
    }
}
