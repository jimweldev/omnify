use std::{
    f32::consts::TAU,
    num::{NonZeroU16, NonZeroU32},
};

use rodio::{DeviceSinkBuilder, Player, buffer::SamplesBuffer};

use serde::{Deserialize, Serialize};

use crate::pomodoro::Phase;

const SAMPLE_RATE: u32 = 44_100;
/// Loudness at 100% volume, below full scale so it never distorts.
const MAX_LEVEL: f32 = 0.7;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ChimeSettings {
    work: bool,
    r#break: bool,
    /// Percent, 0 to 100.
    volume: u8,
}

impl Default for ChimeSettings {
    fn default() -> Self {
        Self {
            work: true,
            r#break: true,
            volume: 50,
        }
    }
}

impl ChimeSettings {
    pub fn enabled(&self, phase: Phase) -> bool {
        match phase {
            Phase::Work => self.work,
            Phase::Break => self.r#break,
        }
    }

    fn level(&self) -> f32 {
        f32::from(self.volume.min(100)) / 100.0 * MAX_LEVEL
    }
}

/// Rising for work, falling for a break: (start in seconds, frequency in Hz).
const WORK: &[(f32, f32)] = &[(0.0, 523.25), (0.16, 659.25), (0.32, 783.99)];
const BREAK: &[(f32, f32)] = &[(0.0, 659.25), (0.28, 440.0)];
/// Three quick beeps, twice.
const ALARM: &[(f32, f32)] = &[
    (0.0, 880.0),
    (0.2, 880.0),
    (0.4, 880.0),
    (1.2, 880.0),
    (1.4, 880.0),
    (1.6, 880.0),
];

pub fn play(phase: Phase, settings: ChimeSettings) -> Result<(), String> {
    let notes = match phase {
        Phase::Work => WORK,
        Phase::Break => BREAK,
    };
    play_notes(notes, settings.level())
}

/// Plays the sound of a daily reminder, at the volume of the chimes.
pub fn play_alarm(settings: ChimeSettings) -> Result<(), String> {
    play_notes(ALARM, settings.level())
}

/// Returns when the sound ends. Opens the sound device each time, so it follows the
/// current default device.
fn play_notes(notes: &[(f32, f32)], level: f32) -> Result<(), String> {
    let samples = render(notes, level);
    let mut device = DeviceSinkBuilder::open_default_sink().map_err(|error| error.to_string())?;
    device.log_on_drop(false);
    let player = Player::connect_new(device.mixer());
    player.append(SamplesBuffer::new(
        NonZeroU16::MIN,
        NonZeroU32::new(SAMPLE_RATE).unwrap(),
        samples,
    ));
    player.sleep_until_end();
    Ok(())
}

/// Mixes bell-like notes: a few harmonics that fade out, the higher ones faster.
fn render(notes: &[(f32, f32)], level: f32) -> Vec<f32> {
    const NOTE_SECONDS: f32 = 1.4;
    const HARMONICS: [(f32, f32, f32); 3] = [(1.0, 1.0, 3.5), (2.0, 0.35, 6.0), (3.0, 0.12, 9.0)];

    let last_start = notes.iter().map(|note| note.0).fold(0.0, f32::max);
    let length = ((last_start + NOTE_SECONDS) * SAMPLE_RATE as f32) as usize;
    let mut samples = vec![0.0; length];
    for &(start, frequency) in notes {
        let first = (start * SAMPLE_RATE as f32) as usize;
        let count = (NOTE_SECONDS * SAMPLE_RATE as f32) as usize;
        for (i, sample) in samples[first..].iter_mut().take(count).enumerate() {
            let t = i as f32 / SAMPLE_RATE as f32;
            // Short fades at both ends avoid clicks.
            let edge = (t / 0.005).min((NOTE_SECONDS - t) / 0.1).clamp(0.0, 1.0);
            let tone: f32 = HARMONICS
                .iter()
                .map(|(multiple, level, decay)| {
                    level * (TAU * frequency * multiple * t).sin() * (-decay * t).exp()
                })
                .sum();
            *sample += tone * edge;
        }
    }

    let peak = samples.iter().fold(0.0, |max: f32, s| max.max(s.abs()));
    samples.iter().map(|s| s / peak * level).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chimes_are_audible_and_start_and_end_silently() {
        for notes in [WORK, BREAK, ALARM] {
            let samples = render(notes, 0.35);
            let peak = samples.iter().fold(0.0, |max: f32, s| max.max(s.abs()));
            assert!((peak - 0.35).abs() < 0.001);
            assert!(samples[0].abs() < 0.001);
            assert!(samples.last().unwrap().abs() < 0.001);
        }
    }

    #[test]
    fn reads_saved_settings() {
        let saved: ChimeSettings = serde_json::from_str(r#"{"break":false,"volume":80}"#).unwrap();
        assert!(saved.enabled(Phase::Work) && !saved.enabled(Phase::Break));
        assert!((saved.level() - 0.56).abs() < 0.001);
        assert_eq!(
            ChimeSettings {
                volume: 255,
                ..saved
            }
            .level(),
            MAX_LEVEL
        );
    }
}
