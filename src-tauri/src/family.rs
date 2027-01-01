//! Family members and their medical history, encrypted with the same key as the vault.

use std::{thread, time::Duration};

use chrono::{Datelike, Local, NaiveDate, Timelike};
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use tauri::{AppHandle, Manager, State};

use crate::{
    daily,
    settings::{self, SettingsState},
    vault::{self, VaultKey},
};

/// The local date birthdays were last announced.
const REMINDED_KEY: &str = "family.reminded";
/// Birthdays are announced from this hour on.
const REMINDER_HOUR: u32 = 8;
const CHECK_INTERVAL: Duration = Duration::from_secs(60);

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Gender {
    #[default]
    Unset,
    Male,
    Female,
    Other,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ParentKind {
    Birth,
    Adoptive,
    Step,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ParentLink {
    id: String,
    kind: ParentKind,
}

/// Saved with only one of the two.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PartnerLink {
    id: String,
    separated: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EntryKind {
    Condition,
    Medicine,
    Surgery,
    Vaccine,
    Checkup,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Entry {
    id: String,
    kind: EntryKind,
    title: String,
    date: String,
    ongoing: bool,
    notes: String,
}

/// Dates are YYYY-MM-DD, or YYYY if only the year is known, or empty.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Person {
    pub name: String,
    nickname: String,
    gender: Gender,
    birth: String,
    deceased: bool,
    death: String,
    blood_type: String,
    allergies: String,
    notes: String,
    /// A data URL, or empty.
    photo: String,
    /// The collapsed tree starts with the people who have this.
    focus: bool,
    parents: Vec<ParentLink>,
    partners: Vec<PartnerLink>,
    history: Vec<Entry>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    #[serde(flatten)]
    pub person: Person,
}

#[derive(Serialize)]
pub struct Family {
    people: Vec<Item>,
    /// How many were saved on another PC, and can't be read here.
    unreadable: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Trashed {
    id: String,
    title: String,
    deleted_at: String,
}

#[tauri::command]
pub async fn family_list(
    app: AppHandle,
    state: State<'_, SettingsState>,
) -> Result<Family, String> {
    let (people, unreadable) = readable(&state.pool, vault::load_key(&app)?.as_ref()).await?;
    Ok(Family { people, unreadable })
}

/// Adds a person, or replaces the one with this id.
#[tauri::command]
pub async fn family_save(
    app: AppHandle,
    state: State<'_, SettingsState>,
    id: String,
    mut person: Person,
) -> Result<(), String> {
    person.name = person.name.trim().into();
    if person.name.is_empty() {
        return Err("Enter a name".into());
    }
    store(&state.pool, &vault::load_or_create_key(&app)?, &id, &person).await
}

#[tauri::command]
pub async fn family_trash(
    app: AppHandle,
    state: State<'_, SettingsState>,
) -> Result<Vec<Trashed>, String> {
    let key = vault::load_key(&app)?;
    let rows = read_all(&state.pool, key.as_ref()).await?;
    Ok(rows
        .into_iter()
        .filter_map(|row| {
            Some(Trashed {
                id: row.id,
                title: row
                    .person
                    .map_or_else(|| "Can't be read on this PC".into(), |person| person.name),
                deleted_at: row.deleted_at?,
            })
        })
        .collect())
}

/// The id, nonce, data and when it was moved to the trash.
type StoredRow = (String, Vec<u8>, Vec<u8>, Option<String>);

pub struct Row {
    pub id: String,
    /// `None` if it can't be read here.
    pub person: Option<Person>,
    deleted_at: Option<String>,
}

/// Also the people in the trash.
pub async fn read_all(pool: &SqlitePool, key: Option<&VaultKey>) -> Result<Vec<Row>, String> {
    let rows: Vec<StoredRow> =
        sqlx::query_as("SELECT id, nonce, data, deleted_at FROM family_people ORDER BY created_at")
            .fetch_all(pool)
            .await
            .map_err(|error| error.to_string())?;
    Ok(rows
        .into_iter()
        .map(|(id, nonce, data, deleted_at)| Row {
            person: vault::decrypt(key, &context(&id), &nonce, &data),
            id,
            deleted_at,
        })
        .collect())
}

/// Everyone who isn't in the trash, and how many of them can't be read.
pub async fn readable(
    pool: &SqlitePool,
    key: Option<&VaultKey>,
) -> Result<(Vec<Item>, usize), String> {
    let mut people = Vec::new();
    let mut unreadable = 0;
    for row in read_all(pool, key).await? {
        match row.person {
            _ if row.deleted_at.is_some() => {}
            Some(person) => people.push(Item { id: row.id, person }),
            None => unreadable += 1,
        }
    }
    Ok((people, unreadable))
}

pub async fn store(
    db: impl sqlx::SqliteExecutor<'_>,
    key: &VaultKey,
    id: &str,
    person: &Person,
) -> Result<(), String> {
    let (nonce, data) = vault::encrypt(key, &context(id), person)?;
    sqlx::query(
        "INSERT INTO family_people (id, nonce, data) VALUES (?, ?, ?)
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

/// Encrypted data belongs to this person, and can't be passed off as a credential.
fn context(id: &str) -> String {
    format!("person:{id}")
}

pub fn start(app: AppHandle) {
    thread::spawn(move || {
        loop {
            thread::sleep(CHECK_INTERVAL);
            if let Err(error) = tauri::async_runtime::block_on(remind(&app)) {
                eprintln!("could not check the birthdays: {error}");
            }
        }
    });
}

async fn remind(app: &AppHandle) -> Result<(), String> {
    let now = Local::now();
    if now.hour() < REMINDER_HOUR {
        return Ok(());
    }
    let pool = &app.state::<SettingsState>().pool;
    let today = now.date_naive();
    let reminded = settings::read(pool, REMINDED_KEY)
        .await
        .map_err(|error| error.to_string())?;
    if reminded.as_deref() == Some(today.to_string().as_str()) {
        return Ok(());
    }
    let (people, _) = readable(pool, vault::load_key(app)?.as_ref()).await?;
    settings::write(pool, REMINDED_KEY, &today.to_string())
        .await
        .map_err(|error| error.to_string())?;
    let birthdays: Vec<String> = people
        .iter()
        .filter_map(|item| birthday(&item.person, today))
        .collect();
    if !birthdays.is_empty() {
        daily::notify(app, "Birthday today", &birthdays.join("\n"));
    }
    Ok(())
}

/// What to say if it is the person's birthday.
fn birthday(person: &Person, today: NaiveDate) -> Option<String> {
    if person.deceased {
        return None;
    }
    let birth: NaiveDate = person.birth.parse().ok()?;
    let age = today.year() - birth.year();
    // Without a 29 February, it is on the 28th.
    let day = birth
        .with_year(today.year())
        .or_else(|| NaiveDate::from_ymd_opt(today.year(), 2, 28))?;
    (day == today && age > 0).then(|| format!("{} turns {age}", person.name))
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub fn person(name: &str, birth: &str) -> Person {
        Person {
            name: name.into(),
            birth: birth.into(),
            allergies: "penicillin".into(),
            parents: vec![ParentLink {
                id: "parent".into(),
                kind: ParentKind::Birth,
            }],
            history: vec![Entry {
                id: "1".into(),
                kind: EntryKind::Condition,
                title: "asthma".into(),
                date: "2001".into(),
                ongoing: true,
                notes: String::new(),
            }],
            ..Person::default()
        }
    }

    pub async fn add_table(pool: &SqlitePool) {
        sqlx::raw_sql(include_str!("../migrations/0009_create_family.sql"))
            .execute(pool)
            .await
            .unwrap();
    }

    #[test]
    fn stores_people_encrypted_and_leaves_out_the_trash() {
        tauri::async_runtime::block_on(async {
            let pool = vault::tests::pool().await;
            add_table(&pool).await;
            let key = vault::tests::key();
            let ana = person("Ana", "1990-05-03");
            store(&pool, &key, "a", &ana).await.unwrap();
            store(&pool, &key, "b", &person("Ben", "")).await.unwrap();

            let (data,): (Vec<u8>,) =
                sqlx::query_as("SELECT data FROM family_people WHERE id = 'a'")
                    .fetch_one(&pool)
                    .await
                    .unwrap();
            let text = String::from_utf8_lossy(&data);
            for plain in ["Ana", "1990", "penicillin", "asthma"] {
                assert!(!text.contains(plain));
            }

            sqlx::query("UPDATE family_people SET deleted_at = CURRENT_TIMESTAMP WHERE id = 'b'")
                .execute(&pool)
                .await
                .unwrap();
            let (people, unreadable) = readable(&pool, Some(&key)).await.unwrap();
            assert_eq!(
                people,
                [Item {
                    id: "a".into(),
                    person: ana
                }]
            );
            assert_eq!(unreadable, 0);
            assert_eq!(read_all(&pool, Some(&key)).await.unwrap().len(), 2);

            let (people, unreadable) = readable(&pool, None).await.unwrap();
            assert_eq!((people.len(), unreadable), (0, 1));
        });
    }

    #[test]
    fn announces_birthdays() {
        let on = |birth: &str, today: &str| birthday(&person("Ana", birth), today.parse().unwrap());
        assert_eq!(on("1990-05-03", "2027-05-03").unwrap(), "Ana turns 37");
        assert_eq!(on("1990-05-03", "2027-05-04"), None);
        assert_eq!(on("2027-05-03", "2027-05-03"), None, "the day itself");
        assert_eq!(on("1990", "2027-05-03"), None);
        assert!(on("2000-02-29", "2027-02-28").is_some());
        assert!(on("2000-02-29", "2028-02-28").is_none());
        assert!(on("2000-02-29", "2028-02-29").is_some());
        let gone = Person {
            deceased: true,
            ..person("Ana", "1990-05-03")
        };
        assert_eq!(birthday(&gone, "2027-05-03".parse().unwrap()), None);
    }
}
