//! Versioned, length-delimited requests. The application can name a rendered
//! control but cannot pass raw property/service identifiers or credentials.
use crate::error::{AppError, Result};
use serde::Deserialize;
use serde_json::Value;
use std::{
    collections::HashMap,
    io,
    time::{SystemTime, UNIX_EPOCH},
};
use tokio::io::{AsyncRead, AsyncReadExt};

pub(super) fn nonce() -> String {
    uuid::Uuid::new_v4().simple().to_string()
}
pub(super) fn millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
pub(super) fn invalid() -> AppError {
    AppError::invalid("无效的客户端请求。")
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Request {
    pub v: u8,
    pub id: String,
    pub at: u64,
    pub session: Option<String>,
    pub command: Command,
}
#[derive(Debug, Deserialize)]
#[serde(
    tag = "op",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub(super) enum Command {
    Hello {},
    Homes {
        manual: bool,
    },
    Open {
        home_id: String,
        previous: Option<String>,
        manual: bool,
    },
    Cards {
        context: String,
    },
    Scenes {
        context: String,
    },
    Scene {
        context: String,
        scene_id: String,
    },
    Submit {
        context: String,
        did: String,
        edit: Edit,
    },
    Confirm {
        context: String,
        request_id: String,
    },
    StartLogin {
        region: String,
    },
    PollLogin {
        attempt_id: String,
    },
    CancelLogin {
        attempt_id: String,
    },
    Logout {},
    Quit {},
}

#[derive(Debug, Clone, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub(super) enum Edit {
    Power {
        on: bool,
    },
    Curtain {
        action: String,
    },
    Group {
        group_id: String,
        on: bool,
    },
    Template {
        template_id: String,
        control_id: String,
        value: Value,
    },
}
// A write must name a control that this home actually exposed. The cloud
// adapter still revalidates the current physical mode, access and value.
#[derive(Default)]
pub(super) struct Binding {
    shortcut: Option<EditRoute>,
    panel: Option<(String, Vec<String>)>,
}
enum EditRoute {
    Power,
    Group(String),
    Curtain(String),
}
impl Binding {
    pub fn from_card(card: &Value) -> Self {
        let q = &card["quick"];
        if q["modeAllowed"] == false {
            return Self::default();
        }
        let panel = &card["panel"];
        let fields = panel["controls"]
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or_default();
        let controls = panel["templateId"].as_str().map(|t| {
            let ids = fields
                .iter()
                .filter(|c| c["readBlocked"] != true && c["kind"] != "reading")
                .filter_map(|c| c["id"].as_str().map(str::to_string))
                .collect();
            (t.to_string(), ids)
        });
        let header = fields
            .iter()
            .any(|c| c["kind"] == "toggle" && c["id"] == panel["headerControl"]);
        let shortcut = if q["enabled"] != true {
            None
        } else if !q["group"].is_null() {
            let g = &q["group"];
            g["id"]
                .as_str()
                .filter(|s| {
                    !s.is_empty()
                        && g["members"].as_array().is_some_and(|members| {
                            !members.is_empty()
                                && members.iter().all(|m| m["selected"].is_boolean())
                        })
                })
                .map(|s| EditRoute::Group(s.to_string()))
        } else if q["kind"] == "curtain" {
            q["action"]
                .as_str()
                .filter(|a| matches!(*a, "open" | "close" | "pause"))
                .map(|a| EditRoute::Curtain(a.into()))
        } else if q["kind"] == "power" && q["selected"].is_boolean() && !header {
            Some(EditRoute::Power)
        } else {
            None
        };
        Self {
            shortcut,
            panel: controls,
        }
    }
    pub fn allows(&self, edit: &Edit) -> bool {
        match (edit, &self.shortcut) {
            (Edit::Power { .. }, Some(EditRoute::Power)) => true,
            (Edit::Group { group_id, .. }, Some(EditRoute::Group(id))) => group_id == id,
            (Edit::Curtain { action }, Some(EditRoute::Curtain(allowed))) => action == allowed,
            (
                Edit::Template {
                    template_id,
                    control_id,
                    ..
                },
                _,
            ) => self
                .panel
                .as_ref()
                .is_some_and(|(t, c)| template_id == t && c.contains(control_id)),
            _ => false,
        }
    }
}

#[derive(Clone)]
pub(super) struct Pending {
    pub id: String,
    pub did: String,
    pub edit: Edit,
}

#[derive(Default)]
pub(super) struct Ledger {
    seen: HashMap<String, u64>,
}
// No eviction of unexpired IDs even under pressure. An accepted mutation
// keeps its reservation if its peer disappears before receiving the reply.
impl Ledger {
    pub fn admit(&mut self, req: &Request, now: u64) -> Result<()> {
        if req.v != 1
            || req.at > now.saturating_add(5000)
            || now > req.at.saturating_add(30_000)
            || req.id.len() != 32
            || !req
                .id
                .bytes()
                .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
        {
            return Err(invalid());
        }
        if matches!(
            req.command,
            Command::Hello {}
                | Command::Cards { .. }
                | Command::Scenes { .. }
                | Command::Confirm { .. }
        ) {
            return Ok(());
        }
        self.seen.retain(|_, expiry| *expiry >= now);
        if self.seen.len() >= 4096 || self.seen.contains_key(&req.id) {
            return Err(invalid());
        }
        self.seen
            .insert(req.id.clone(), req.at.saturating_add(30_000));
        Ok(())
    }
}

pub(super) async fn read_request(reader: &mut (impl AsyncRead + Unpin)) -> io::Result<Request> {
    let len = reader.read_u32_le().await? as usize;
    if !(2..=65536).contains(&len) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut data = vec![0; len];
    reader.read_exact(&mut data).await?;
    serde_json::from_slice(&data).map_err(|_| io::ErrorKind::InvalidData.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn request(cmd: Value) -> Request {
        serde_json::from_value(
            json!({"v":1,"id":nonce(),"at":millis(),"session":"demo","command":cmd}),
        )
        .unwrap()
    }

    #[test]
    fn strict_envelope_has_no_raw_route_or_implicit_defaults() {
        for cmd in [
            json!({"op":"writeProperty","siid":2,"piid":1,"value":true}),
            json!({"op":"submit","context":"x","did":"d","edit":{"kind":"power","on":true,"siid":2}}),
            json!({"op":"confirm","context":"x","requestId":"a","value":true}),
            json!({"op":"open","homeId":"other","owner":"spoof"}),
        ] {
            assert!(serde_json::from_value::<Command>(cmd).is_err());
        }
        let bad = json!({"id":nonce(),"at":millis(),"command":{"op":"quit"}});
        assert!(serde_json::from_value::<Request>(bad).is_err());
    }

    #[test]
    fn duplicate_submissions_and_expired_or_future_requests_cannot_run() {
        let mut guard = Ledger::default();
        let mut r = request(json!({"op":"scene","context":"ctx","sceneId":"s"}));
        let now = r.at;
        guard.admit(&r, now).unwrap();
        assert!(guard.admit(&r, now).is_err());
        r.id = nonce();
        assert!(guard.admit(&r, now + 30_001).is_err());
        assert!(guard.admit(&r, now - 5001).is_err());
        r.id = "not-a-uuid".to_string();
        assert!(guard.admit(&r, now).is_err());
        r.id = "A".repeat(32);
        assert!(guard.admit(&r, now).is_err());
        r.id = nonce();
        r.v = 2;
        assert!(guard.admit(&r, now).is_err());
    }

    #[tokio::test]
    async fn refuse_oversized_truncated_and_invalid_json_frames_before_dispatch() {
        let mut bytes = &[0u8, 0, 8, 0][..];
        assert_eq!(
            read_request(&mut bytes).await.unwrap_err().kind(),
            io::ErrorKind::InvalidData
        );
        for mut bytes in [
            &[2u8, 0, 0, 0, b'{'][..],
            &[2u8, 0, 0, 0, b'{', b'}'][..],
            &[0u8, 0, 0, 0][..],
        ] {
            assert!(read_request(&mut bytes).await.is_err());
        }
    }
}
