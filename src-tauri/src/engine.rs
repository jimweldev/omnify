//! Stockfish, the chess engine behind the bots, hints and game reviews. It is a separate
//! program under the GPL, downloaded from its own release page the first time it is needed.

use std::{
    fs,
    io::{self, BufRead, BufReader, Cursor, Read, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    sync::{Arc, Mutex, PoisonError},
    thread,
    time::Duration,
};

use reqwest::Url;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State, ipc::Channel};

use crate::request;

const DOWNLOAD_URL: &str = "https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip";
const DOWNLOAD_SHA256: &str = "3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7";
const DOWNLOAD_BYTES: usize = 81_431_614;
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(30 * 60);
const ZIPPED_PROGRAM: &str = "stockfish/stockfish-windows-x86-64-universal.exe";
const ZIPPED_LICENSE: &str = "stockfish/Copying.txt";

const DIR: &str = "stockfish-19";
const PROGRAM: &str = "stockfish.exe";
const LICENSE: &str = "license.txt";

const HASH_MB: u32 = 64;
const MAX_THREADS: usize = 4;
const MAX_LINES: u16 = 256;
const MAX_DEPTH: u8 = 30;
const MAX_MILLIS: u32 = 10_000;

const STOPPED: &str = "the chess engine stopped";

#[derive(Debug, Deserialize)]
pub struct Search {
    /// The moves since the start of the game, such as `e2e4` or `e7e8q`.
    moves: Vec<String>,
    /// How many different moves to look at.
    lines: u16,
    /// Plays like someone with this rating, instead of as well as it can.
    elo: Option<u16>,
    depth: u8,
    millis: u32,
}

/// A move and what it leads to, for the side to move.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Line {
    #[serde(rename = "move")]
    first: String,
    /// In hundredths of a pawn, or none if it leads to mate.
    cp: Option<i32>,
    /// Moves until mate. Negative if the side to move is the one who is mated.
    mate: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct Found {
    /// What the engine plays, which isn't the best line when its rating is limited.
    best: Option<String>,
    lines: Vec<Line>,
}

struct Process {
    child: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
}

impl Process {
    fn start(program: &Path) -> io::Result<Self> {
        let mut command = Command::new(program);
        command
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            const BELOW_NORMAL_PRIORITY_CLASS: u32 = 0x4000;
            command.creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
        }
        let mut child = command.spawn()?;
        let (Some(input), Some(output)) = (child.stdin.take(), child.stdout.take()) else {
            return Err(io::Error::other(STOPPED));
        };
        let mut process = Self {
            child,
            input,
            output: BufReader::new(output),
        };
        // Leaves half of the processor to everything else.
        let threads = thread::available_parallelism().map_or(1, |count| count.get() / 2);
        process.send(&format!(
            "uci\nsetoption name Threads value {}\nsetoption name Hash value {HASH_MB}",
            threads.clamp(1, MAX_THREADS),
        ))?;
        Ok(process)
    }

    fn send(&mut self, text: &str) -> io::Result<()> {
        writeln!(self.input, "{text}")?;
        self.input.flush()
    }

    fn search(&mut self, search: &Search) -> io::Result<Found> {
        self.send(&commands(search))?;
        let mut lines = Vec::new();
        let mut text = String::new();
        loop {
            text.clear();
            if self.output.read_line(&mut text)? == 0 {
                return Err(io::Error::other(STOPPED));
            }
            if let Some(rest) = text.strip_prefix("bestmove ") {
                let best = rest
                    .split_whitespace()
                    .next()
                    .filter(|best| *best != "(none)");
                return Ok(Found {
                    best: best.map(Into::into),
                    lines,
                });
            }
            if let Some((place, line)) = parse_line(&text) {
                // Deeper results replace the ones before them.
                if place < lines.len() {
                    lines[place] = line;
                } else if place == lines.len() {
                    lines.push(line);
                }
            }
        }
    }
}

impl Drop for Process {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// Runs while it is used. One search at a time.
#[derive(Default)]
pub struct Engine(Arc<Mutex<Option<Process>>>);

fn is_move(text: &str) -> bool {
    let square =
        |file: u8, rank: u8| (b'a'..=b'h').contains(&file) && (b'1'..=b'8').contains(&rank);
    match *text.as_bytes() {
        [a, b, c, d] => square(a, b) && square(c, d),
        [a, b, c, d, piece] => square(a, b) && square(c, d) && b"qrbn".contains(&piece),
        _ => false,
    }
}

fn commands(search: &Search) -> String {
    let limit = match search.elo {
        Some(elo) => format!(
            "setoption name UCI_LimitStrength value true\nsetoption name UCI_Elo value {elo}"
        ),
        None => "setoption name UCI_LimitStrength value false".into(),
    };
    format!(
        "setoption name MultiPV value {}\n{limit}\nposition startpos moves {}\ngo depth {} movetime {}",
        search.lines.clamp(1, MAX_LINES),
        search.moves.join(" "),
        search.depth.clamp(1, MAX_DEPTH),
        search.millis.clamp(1, MAX_MILLIS),
    )
}

/// Reads such as `info depth 6 multipv 2 score cp -30 nodes 7380 pv e7e5 g1f3`. The place
/// counts from 0.
fn parse_line(text: &str) -> Option<(usize, Line)> {
    let words: Vec<&str> = text.split_whitespace().collect();
    if words.first() != Some(&"info")
        || words.contains(&"lowerbound")
        || words.contains(&"upperbound")
    {
        return None;
    }
    let after = |name: &str| words.iter().position(|word| *word == name).map(|at| at + 1);
    let number = |at: usize| words.get(at)?.parse::<i32>().ok();
    let first = (*words.get(after("pv")?)?).to_owned();
    let place = usize::try_from(number(after("multipv")?)?)
        .ok()?
        .checked_sub(1)?;
    let score = after("score")?;
    let value = Some(number(score + 1)?);
    let (cp, mate) = match *words.get(score)? {
        "cp" => (value, None),
        "mate" => (None, value),
        _ => return None,
    };
    Some((place, Line { first, cp, mate }))
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_local_data_dir();
    Ok(data.map_err(|error| error.to_string())?.join(DIR))
}

fn unzip(zipped: &[u8], dir: &Path) -> Result<(), String> {
    let mut archive =
        zip::ZipArchive::new(Cursor::new(zipped)).map_err(|error| error.to_string())?;
    fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    // The program comes last, because having it means that everything is there.
    for (name, target) in [(ZIPPED_LICENSE, LICENSE), (ZIPPED_PROGRAM, PROGRAM)] {
        let mut bytes = Vec::new();
        archive
            .by_name(name)
            .map_err(|error| error.to_string())?
            .read_to_end(&mut bytes)
            .map_err(|error| error.to_string())?;
        let partial = dir.join(format!("{target}.part"));
        fs::write(&partial, bytes)
            .and_then(|()| fs::rename(&partial, dir.join(target)))
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn engine_installed(app: AppHandle) -> Result<bool, String> {
    Ok(folder(&app)?.join(PROGRAM).is_file())
}

/// The zipped release. Reports how much of it is there, from 0 to 1.
async fn download(progress: impl Fn(f64)) -> Result<Vec<u8>, String> {
    let url = Url::parse(DOWNLOAD_URL).map_err(|error| error.to_string())?;
    let failed = |error: reqwest::Error| error.without_url().to_string();
    let mut response = request::download_client(DOWNLOAD_TIMEOUT)?
        .get(url)
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(failed)?;
    let mut zipped = Vec::with_capacity(DOWNLOAD_BYTES);
    let mut shown = 0;
    // Anything longer is the wrong file, which the checksum refuses.
    while zipped.len() <= DOWNLOAD_BYTES
        && let Some(chunk) = response.chunk().await.map_err(failed)?
    {
        zipped.extend_from_slice(&chunk);
        let percent = zipped.len() * 100 / DOWNLOAD_BYTES;
        if percent > shown {
            shown = percent;
            #[expect(clippy::cast_precision_loss)]
            progress(percent as f64 / 100.0);
        }
    }
    Ok(zipped)
}

fn install(zipped: &[u8], dir: &Path) -> Result<(), String> {
    if Sha256::digest(zipped)[..] != expected_hash()[..] {
        return Err("the download was damaged. Try again".into());
    }
    unzip(zipped, dir)
}

/// Downloads Stockfish. Reports how much of it is there, from 0 to 1.
#[tauri::command]
pub async fn engine_install(app: AppHandle, progress: Channel<f64>) -> Result<(), String> {
    if !cfg!(all(windows, target_arch = "x86_64")) {
        return Err("bots need 64-bit Windows".into());
    }
    let dir = folder(&app)?;
    let zipped = download(|part| {
        let _ = progress.send(part);
    })
    .await?;
    tauri::async_runtime::spawn_blocking(move || install(&zipped, &dir))
        .await
        .map_err(|error| error.to_string())?
}

fn expected_hash() -> Vec<u8> {
    (0..DOWNLOAD_SHA256.len())
        .step_by(2)
        .filter_map(|at| u8::from_str_radix(&DOWNLOAD_SHA256[at..at + 2], 16).ok())
        .collect()
}

#[tauri::command]
pub async fn engine_search(
    app: AppHandle,
    engine: State<'_, Engine>,
    search: Search,
) -> Result<Found, String> {
    // Stockfish would read anything else as more commands.
    if !search.moves.iter().all(|text| is_move(text)) {
        return Err("a move can't be read".into());
    }
    let program = folder(&app)?.join(PROGRAM);
    let engine = engine.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut running = engine.lock().unwrap_or_else(PoisonError::into_inner);
        let mut process = match running.take() {
            Some(process) => process,
            None => Process::start(&program).map_err(|error| error.to_string())?,
        };
        // After a mistake it isn't put back, so the next search starts a new one.
        let found = process.search(&search).map_err(|error| error.to_string())?;
        *running = Some(process);
        Ok(found)
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Frees its memory. The next search starts it again.
#[tauri::command]
pub async fn engine_stop(engine: State<'_, Engine>) -> Result<(), String> {
    let engine = engine.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        engine.lock().unwrap_or_else(PoisonError::into_inner).take();
    })
    .await
    .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_lines() {
        let line = |first: &str, cp, mate| Line {
            first: first.into(),
            cp,
            mate,
        };
        assert_eq!(
            parse_line(
                "info depth 6 seldepth 8 multipv 2 score cp -30 nodes 7380 pv e7e5 g1f3\r\n"
            ),
            Some((1, line("e7e5", Some(-30), None))),
        );
        assert_eq!(
            parse_line("info depth 9 multipv 1 score mate -2 nodes 12 pv e8d8"),
            Some((0, line("e8d8", None, Some(-2)))),
        );
        assert_eq!(
            parse_line("info depth 9 multipv 1 score cp 5 lowerbound nodes 12 pv e2e4"),
            None,
        );
        assert_eq!(parse_line("info string NNUE evaluation"), None);
        assert_eq!(parse_line("info depth 0 score mate 0"), None);
    }

    #[test]
    fn only_accepts_moves() {
        assert!(is_move("e2e4") && is_move("a7a8q"));
        for text in ["", "e4", "e2e9", "e7e8k", "e2e4\nquit", "é2e"] {
            assert!(!is_move(text), "{text}");
        }
    }

    #[test]
    fn writes_commands() {
        let search = |elo| Search {
            moves: vec!["e2e4".into(), "e7e5".into()],
            lines: 3,
            elo,
            depth: 200,
            millis: 0,
        };
        let text = commands(&search(Some(1500)));
        assert!(text.contains("UCI_LimitStrength value true\nsetoption name UCI_Elo value 1500\n"));
        assert!(text.ends_with("position startpos moves e2e4 e7e5\ngo depth 30 movetime 1"));
        assert!(commands(&search(None)).contains("UCI_LimitStrength value false"));
    }

    #[test]
    fn knows_the_checksum() {
        assert_eq!(expected_hash().len(), 32);
    }

    /// Downloads the real thing: `cargo test -- --ignored stockfish`
    #[test]
    #[ignore = "downloads 81 MB"]
    fn plays_with_stockfish() {
        let zipped = tauri::async_runtime::block_on(download(|_| {})).unwrap();
        let dir = std::env::temp_dir().join(format!("omnify-engine-{}", std::process::id()));
        assert!(install(&zipped[1..], &dir).is_err());
        install(&zipped, &dir).unwrap();
        assert!(dir.join(LICENSE).is_file());

        let mut process = Process::start(&dir.join(PROGRAM)).unwrap();
        let mut search = Search {
            moves: ["f2f3", "e7e5", "g2g4"].map(Into::into).into(),
            lines: 2,
            elo: None,
            depth: 10,
            millis: 2000,
        };
        let found = process.search(&search).unwrap();
        assert_eq!(found.best.as_deref(), Some("d8h4"));
        assert_eq!(found.lines.len(), 2);
        assert_eq!(found.lines[0].mate, Some(1));

        // Mated: nothing left to play.
        search.moves.push("d8h4".into());
        assert_eq!(process.search(&search).unwrap().best, None);

        search.moves.clear();
        search.elo = Some(1320);
        assert!(process.search(&search).unwrap().best.is_some());
        drop(process);
        fs::remove_dir_all(dir).unwrap();
    }
}
