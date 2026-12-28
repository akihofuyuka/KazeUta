use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const REFERER: &str = "https://music.163.com/";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricWord {
    pub start_ms: i64,
    pub duration_ms: i64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub start_ms: i64,
    pub end_ms: i64,
    pub text: String,
    pub words: Vec<LyricWord>,
    pub translation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LyricPayload {
    pub track_key: String,
    pub title: String,
    pub artist: String,
    pub song_id: Option<u64>,
    /// "yrc" | "lrc" | "none"
    pub format: String,
    pub lines: Vec<LyricLine>,
    pub from_cache: bool,
}

impl LyricPayload {
    pub fn empty(track_key: String, title: String, artist: String) -> Self {
        Self {
            track_key,
            title,
            artist,
            song_id: None,
            format: "none".to_string(),
            lines: Vec::new(),
            from_cache: false,
        }
    }

    pub fn has_lyrics(&self) -> bool {
        self.format != "none" && !self.lines.is_empty()
    }
}

pub type LyricCache = Mutex<HashMap<String, LyricPayload>>;

fn fnv1a_64_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in input.as_bytes() {
        hash ^= u64::from(*b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn cache_dir() -> Option<PathBuf> {
    let dir = crate::config::app_data_dir()?.join("cache");
    let _ = fs::create_dir_all(&dir);
    Some(dir)
}

fn cache_file_path(track_key: &str) -> Option<PathBuf> {
    Some(cache_dir()?.join(format!("v2_{}.json", fnv1a_64_hex(track_key))))
}

fn load_from_disk(track_key: &str) -> Option<LyricPayload> {
    let path = cache_file_path(track_key)?;
    let content = fs::read_to_string(path).ok()?;
    let mut payload: LyricPayload = serde_json::from_str(&content).ok()?;
    if !payload.has_lyrics() {
        return None;
    }
    payload.from_cache = true;
    Some(payload)
}

fn save_to_disk(payload: &LyricPayload) {
    if !payload.has_lyrics() {
        return;
    }
    if let Some(path) = cache_file_path(&payload.track_key) {
        if let Ok(json) = serde_json::to_string(payload) {
            let _ = fs::write(path, json);
        }
    }
}

pub fn build_http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .user_agent(USER_AGENT)
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

pub async fn fetch_or_load_lyrics(
    client: &reqwest::Client,
    cache: &LyricCache,
    track_key: &str,
    title: &str,
    artist: &str,
    duration_ms: i64,
    force_refresh: bool,
) -> LyricPayload {
    if !force_refresh {
        if let Ok(guard) = cache.lock() {
            if let Some(cached) = guard.get(track_key) {
                let mut hit = cached.clone();
                hit.from_cache = true;
                crate::log_line(&format!(
                    "lyrics: memory cache hit for '{title}' ({} lines, format={})",
                    hit.lines.len(),
                    hit.format
                ));
                return hit;
            }
        }
        if let Some(disk_hit) = load_from_disk(track_key) {
            if let Ok(mut guard) = cache.lock() {
                guard.insert(track_key.to_string(), disk_hit.clone());
            }
            crate::log_line(&format!(
                "lyrics: disk cache hit for '{title}' ({} lines, format={})",
                disk_hit.lines.len(),
                disk_hit.format
            ));
            return disk_hit;
        }
    }

    let result = fetch_from_netease(client, track_key, title, artist, duration_ms).await;
    match result {
        Ok(payload) => {
            crate::log_line(&format!(
                "lyrics: fetched '{title}' song_id={:?} format={} lines={}",
                payload.song_id,
                payload.format,
                payload.lines.len()
            ));
            if payload.has_lyrics() {
                save_to_disk(&payload);
                if let Ok(mut guard) = cache.lock() {
                    guard.insert(track_key.to_string(), payload.clone());
                }
            }
            payload
        }
        Err(err) => {
            crate::log_line(&format!("lyrics: fetch failed for '{title}': {err}"));
            LyricPayload::empty(track_key.to_string(), title.to_string(), artist.to_string())
        }
    }
}

async fn fetch_from_netease(
    client: &reqwest::Client,
    track_key: &str,
    title: &str,
    artist: &str,
    duration_ms: i64,
) -> Result<LyricPayload, String> {
    let trimmed_title = title.trim();
    if trimmed_title.is_empty() {
        return Ok(LyricPayload::empty(
            track_key.to_string(),
            title.to_string(),
            artist.to_string(),
        ));
    }

    let primary_query = if artist.trim().is_empty() {
        trimmed_title.to_string()
    } else {
        format!("{trimmed_title} {}", artist.trim())
    };

    let mut song_id = search_best_song_id(client, &primary_query, trimmed_title, artist, duration_ms).await?;
    if song_id.is_none() && primary_query != trimmed_title {
        song_id = search_best_song_id(client, trimmed_title, trimmed_title, artist, duration_ms).await?;
    }

    let Some(song_id) = song_id else {
        return Ok(LyricPayload::empty(
            track_key.to_string(),
            title.to_string(),
            artist.to_string(),
        ));
    };

    let url = format!("https://music.163.com/api/song/lyric?id={song_id}&lv=-1&kv=-1&tv=-1&yv=1&ytv=1");
    let resp = client
        .get(&url)
        .header("Referer", REFERER)
        .send()
        .await
        .map_err(|e| format!("lyric request error: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("lyric HTTP {}", resp.status()));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("lyric json parse error: {e}"))?;

    let code = json.get("code").and_then(Value::as_i64).unwrap_or(-1);
    if code != 200 {
        return Err(format!("lyric api code={code}"));
    }

    let yrc_raw = json
        .pointer("/yrc/lyric")
        .and_then(Value::as_str)
        .unwrap_or("");
    let lrc_raw = json
        .pointer("/lrc/lyric")
        .and_then(Value::as_str)
        .unwrap_or("");
    let ytlrc_raw = json
        .pointer("/ytlrc/lyric")
        .and_then(Value::as_str)
        .unwrap_or("");
    let tlyric_raw = json
        .pointer("/tlyric/lyric")
        .and_then(Value::as_str)
        .unwrap_or("");

    let mut format = "none";
    let mut lines = parse_yrc(yrc_raw);
    if !lines.is_empty() {
        format = "yrc";
    } else {
        lines = parse_lrc(lrc_raw);
        if !lines.is_empty() {
            format = "lrc";
        }
    }

    if !lines.is_empty() {
        if format == "yrc" && !ytlrc_raw.trim().is_empty() {
            let trans = parse_lrc(ytlrc_raw);
            attach_translations(&mut lines, &trans, 250);
        } else if !tlyric_raw.trim().is_empty() {
            let trans = parse_lrc(tlyric_raw);
            let tolerance_ms = if format == "yrc" { 650 } else { 250 };
            attach_translations(&mut lines, &trans, tolerance_ms);
        }
    }

    Ok(LyricPayload {
        track_key: track_key.to_string(),
        title: title.to_string(),
        artist: artist.to_string(),
        song_id: Some(song_id),
        format: format.to_string(),
        lines,
        from_cache: false,
    })
}

async fn search_best_song_id(
    client: &reqwest::Client,
    query: &str,
    target_title: &str,
    target_artist: &str,
    target_duration_ms: i64,
) -> Result<Option<u64>, String> {
    let encoded = urlencoding::encode(query);
    let url = format!("https://music.163.com/api/cloudsearch/pc?s={encoded}&type=1&limit=10");

    let resp = client
        .get(&url)
        .header("Referer", REFERER)
        .send()
        .await
        .map_err(|e| format!("search request error: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("search HTTP {}", resp.status()));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("search json error: {e}"))?;

    let Some(songs) = json.pointer("/result/songs").and_then(Value::as_array) else {
        return Ok(None);
    };
    if songs.is_empty() {
        return Ok(None);
    }

    let target_title_norm = normalize_cmp(target_title);
    let target_artist_tokens: Vec<String> = split_artists(target_artist);
    let target_wants_inst = contains_any(&target_title_norm, &["伴奏", "instrumental", "inst.", "off vocal", "纯音乐"]);
    let target_wants_live = contains_any(&target_title_norm, &["live", "现场", "演唱会"]);
    let target_wants_cover = contains_any(&target_title_norm, &["cover", "翻唱"]);

    let mut best_id: Option<u64> = None;
    let mut best_score: i64 = i64::MIN;

    for (idx, song) in songs.iter().enumerate() {
        let Some(id) = song.get("id").and_then(Value::as_u64) else {
            continue;
        };
        let name = song.get("name").and_then(Value::as_str).unwrap_or("");
        let name_norm = normalize_cmp(name);
        let duration = song.get("dt").and_then(Value::as_i64).unwrap_or(0);
        let artists: Vec<String> = song
            .get("ar")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|a| a.get("name").and_then(Value::as_str))
                    .map(normalize_cmp)
                    .collect()
            })
            .unwrap_or_default();

        // Slight tie-breaker favoring NetEase top relevance
        let mut score: i64 = 10 - (idx as i64);

        if name_norm == target_title_norm {
            score += 80;
        } else if !target_title_norm.is_empty() && name_norm.contains(&target_title_norm) {
            score += 45;
        } else if !name_norm.is_empty() && target_title_norm.contains(&name_norm) {
            score += 35;
        }

        if !target_artist_tokens.is_empty() {
            let mut matched = 0i64;
            for ta in &target_artist_tokens {
                if artists.iter().any(|ca| ca == ta || ca.contains(ta) || ta.contains(ca)) {
                    matched += 1;
                }
            }
            if matched > 0 {
                score += 40 + matched * 15;
            }
        }

        if target_duration_ms > 5_000 && duration > 5_000 {
            let diff = (duration - target_duration_ms).abs();
            if diff <= 1_500 {
                score += 45;
            } else if diff <= 3_500 {
                score += 25;
            } else if diff <= 8_000 {
                score += 5;
            } else if diff > 25_000 {
                score -= 25;
            }
        }

        if !target_wants_inst && contains_any(&name_norm, &["伴奏", "instrumental", "off vocal", "karaoke"]) {
            score -= 100;
        }
        if !target_wants_live && contains_any(&name_norm, &["live", "现场"]) {
            score -= 30;
        }
        if !target_wants_cover && contains_any(&name_norm, &["cover", "翻唱"]) {
            score -= 40;
        }

        if score > best_score {
            best_score = score;
            best_id = Some(id);
        }
    }

    Ok(best_id)
}

fn normalize_cmp(s: &str) -> String {
    s.trim()
        .to_lowercase()
        .replace('（', "(")
        .replace('）', ")")
        .replace('　', " ")
}

fn split_artists(s: &str) -> Vec<String> {
    s.split(&['/', ',', '，', '、', '&', ';', '；'][..])
        .map(normalize_cmp)
        .filter(|part| !part.is_empty())
        .collect()
}

fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    needles.iter().any(|n| haystack.contains(n))
}

fn yrc_line_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^\[(\d+),(\d+)\](.*)$").unwrap())
}

fn yrc_word_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\((\d+),(\d+),\d+\)([^\(]*)").unwrap())
}

fn lrc_tag_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?(?:-\d+)?\]").unwrap())
}

pub fn parse_yrc(raw: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    let line_re = yrc_line_re();
    let word_re = yrc_word_re();

    for raw_line in raw.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('{') {
            continue;
        }

        let Some(caps) = line_re.captures(trimmed) else {
            continue;
        };

        let start_ms: i64 = match caps[1].parse() {
            Ok(v) => v,
            Err(_) => continue,
        };
        let duration_ms: i64 = match caps[2].parse() {
            Ok(v) => v,
            Err(_) => continue,
        };
        let body = &caps[3];

        let mut words = Vec::new();
        let mut full_text = String::new();
        for wcap in word_re.captures_iter(body) {
            let w_start: i64 = wcap[1].parse().unwrap_or(start_ms);
            let w_dur: i64 = wcap[2].parse().unwrap_or(0);
            let w_text = &wcap[3];
            if w_text.is_empty() {
                continue;
            }
            full_text.push_str(w_text);
            words.push(LyricWord {
                start_ms: w_start,
                duration_ms: w_dur,
                text: w_text.to_string(),
            });
        }

        if full_text.trim().is_empty() {
            continue;
        }

        lines.push(LyricLine {
            start_ms,
            end_ms: start_ms + duration_ms.max(0),
            text: full_text,
            words,
            translation: None,
        });
    }

    lines.sort_by_key(|l| l.start_ms);
    for i in 0..lines.len() {
        if lines[i].end_ms <= lines[i].start_ms {
            lines[i].end_ms = if i + 1 < lines.len() {
                lines[i + 1].start_ms
            } else {
                lines[i].start_ms + 5_000
            };
        }
    }
    lines
}

pub fn parse_lrc(raw: &str) -> Vec<LyricLine> {
    let mut entries: Vec<(i64, String)> = Vec::new();
    let tag_re = lrc_tag_re();

    for raw_line in raw.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('{') {
            continue;
        }

        let mut timestamps = Vec::new();
        let mut last_end = 0usize;
        for caps in tag_re.captures_iter(trimmed) {
            let Some(mat) = caps.get(0) else {
                break;
            };
            if mat.start() != last_end {
                break;
            }
            last_end = mat.end();
            let mins: i64 = caps[1].parse().unwrap_or(0);
            let secs: i64 = caps[2].parse().unwrap_or(0);
            let frac_ms: i64 = match caps.get(3).map(|m| m.as_str()) {
                Some(f) if f.len() == 1 => f.parse::<i64>().unwrap_or(0) * 100,
                Some(f) if f.len() == 2 => f.parse::<i64>().unwrap_or(0) * 10,
                Some(f) if f.len() >= 3 => f[..3].parse::<i64>().unwrap_or(0),
                _ => 0,
            };
            timestamps.push(mins * 60_000 + secs * 1_000 + frac_ms);
        }

        if timestamps.is_empty() {
            continue;
        }

        let text = trimmed[last_end..].trim().to_string();
        if text.is_empty() {
            continue;
        }

        for ts in timestamps {
            entries.push((ts, text.clone()));
        }
    }

    entries.sort_by_key(|(ts, _)| *ts);

    let mut lines = Vec::with_capacity(entries.len());
    let mut iter = entries.into_iter().peekable();
    while let Some((start_ms, text)) = iter.next() {
        let end_ms = match iter.peek() {
            Some((next_ms, _)) if *next_ms > start_ms => *next_ms,
            _ => start_ms + 5_000,
        };
        lines.push(LyricLine {
            start_ms,
            end_ms,
            text,
            words: Vec::new(),
            translation: None,
        });
    }
    lines
}

pub fn attach_translations(
    lines: &mut [LyricLine],
    translations: &[LyricLine],
    max_tolerance_ms: i64,
) {
    let starts: Vec<i64> = lines.iter().map(|l| l.start_ms).collect();
    for (i, line) in lines.iter_mut().enumerate() {
        let cur_start = starts[i];
        let prev_start = i.checked_sub(1).map(|p| starts[p]);
        let next_start = starts.get(i + 1).copied();

        let mut best: Option<(i64, &str)> = None;
        for tr in translations {
            let diff = (tr.start_ms - cur_start).abs();
            if diff > max_tolerance_ms {
                continue;
            }
            if prev_start.is_some_and(|p| (tr.start_ms - p).abs() < diff)
                || next_start.is_some_and(|n| (tr.start_ms - n).abs() < diff)
            {
                continue;
            }
            match best {
                Some((best_diff, _)) if diff >= best_diff => {}
                _ => best = Some((diff, tr.text.as_str())),
            }
        }
        if let Some((_, txt)) = best {
            let trimmed = txt.trim();
            if !trimmed.is_empty() && trimmed != "//" {
                line.translation = Some(trimmed.to_string());
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_yrc_multilingual_and_skip_json() {
        let sample = r#"{"t":0,"c":[{"tx":"作词: "},{"tx":"TetraCalyx"}]}
[16580,9960](16580,2940,0)Say (19520,360,0)my (19880,2100,0)name
[27000,3200](27000,800,0)因(27800,800,0)你(28600,1600,0)而在
[31000,2400](31000,600,0)君(31600,600,0)の(32200,1200,0)声
[35000,1000](35000,1000,0)   
"#;
        let lines = parse_yrc(sample);
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].start_ms, 16580);
        assert_eq!(lines[0].end_ms, 26540);
        assert_eq!(lines[0].text, "Say my name");
        assert_eq!(lines[0].words.len(), 3);
        assert_eq!(lines[0].words[0].text, "Say ");
        assert_eq!(lines[0].words[1].start_ms, 19520);
        assert_eq!(lines[1].text, "因你而在");
        assert_eq!(lines[2].text, "君の声");
    }

    #[test]
    fn test_parse_lrc_multi_timestamps_and_edge_cases() {
        let sample = r#"[ar:Artist]
[00:00.00-1] 作词 : Tester
[00:12.58]第一句歌词
[00:18.125][01:05.50]重复副歌
[00:25.00]
"#;
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 4);
        assert_eq!(lines[0].start_ms, 0);
        assert_eq!(lines[0].text, "作词 : Tester");
        assert_eq!(lines[1].start_ms, 12_580);
        assert_eq!(lines[1].end_ms, 18_125);
        assert_eq!(lines[2].start_ms, 18_125);
        assert_eq!(lines[2].text, "重复副歌");
        assert_eq!(lines[3].start_ms, 65_500);
        assert_eq!(lines[3].end_ms, 70_500);
    }

    #[test]
    fn test_attach_translations_within_tolerance() {
        let mut main_lines = parse_yrc("[10000,3000](10000,1500,0)Hello (11500,1500,0)world");
        let trans = parse_lrc("[00:10.12]你好世界\n[00:20.00]无关翻译");
        attach_translations(&mut main_lines, &trans, 250);
        assert_eq!(main_lines[0].translation.as_deref(), Some("你好世界"));
    }

    #[test]
    fn test_attach_translations_relaxed_fallback_respects_neighbors() {
        let mut main_lines = parse_yrc(
            "[10000,1000](10000,1000,0)LineA\n[11000,1000](11000,1000,0)LineB",
        );
        let trans = parse_lrc("[00:10.55]翻译A\n[00:10.90]翻译B");
        attach_translations(&mut main_lines, &trans, 650);
        assert_eq!(main_lines[0].translation.as_deref(), None);
        assert_eq!(main_lines[1].translation.as_deref(), Some("翻译B"));

        let mut single_line = parse_yrc("[10000,2000](10000,2000,0)Solo");
        let solo_trans = parse_lrc("[00:10.55]单句偏移翻译");
        attach_translations(&mut single_line, &solo_trans, 650);
        assert_eq!(single_line[0].translation.as_deref(), Some("单句偏移翻译"));
    }
}
