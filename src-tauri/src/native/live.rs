//! The only production adapter. Keep the account, grants, cloud session,
//! request journal and raw device routing in the service.
use super::{
    protocol::{invalid, Edit, Pending},
    Home,
};
use crate::{
    app_settings::Store,
    error::{AppError, Result},
    home_cards::{presentation::CardControlChange, HomeCardEntry, HomeCardStatus},
    mcp::transport::Manager,
    models::Device,
    preferences::PreferenceView,
    state::AppState,
};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

pub(super) struct Live {
    pub state: Arc<AppState>,
    pub mcp: Arc<Manager>,
}

impl Live {
    pub async fn new() -> Result<Self> {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let store = Arc::new(Store::new()?);
        let state = Arc::new(AppState::new()?);
        let mcp = Manager::for_native(state.clone(), store);
        mcp.apply().await;
        Ok(Self { state, mcp })
    }
    pub async fn homes(&self, manual: bool) -> Result<Value> {
        let homes = crate::cloud_backoff::inventory(Some(manual), self.state.list_homes()).await?;
        Ok(Value::Array(
            homes
                .iter()
                .map(|h| json!({"id":h.id,"name":h.name,"rooms":h.rooms}))
                .collect(),
        ))
    }
    pub async fn open(&self, id: String, manual: bool) -> Result<Home> {
        let epoch = self.state.assistant_identity().await?.1;
        let snap = crate::cloud_backoff::inventory(
            Some(manual),
            Box::pin(self.state.select_home(id.clone())),
        )
        .await?;
        let prefs = self
            .state
            .home_preferences(id.clone(), snap.generation, None)
            .await?;
        let mut devices = visible(&snap.devices, &prefs);
        if let Some(order) = &snap.order {
            let ranks: HashMap<_, _> = order
                .front_devices
                .iter()
                .enumerate()
                .map(|(i, s)| (s.as_str(), i))
                .collect();
            devices.sort_by_key(|d| {
                ranks
                    .get(d["did"].as_str().unwrap_or_default())
                    .copied()
                    .unwrap_or(usize::MAX)
            });
        }
        if self.state.assistant_identity().await?.1 != epoch {
            return Err(AppError::stale());
        }
        Ok(Home::new(
            id,
            snap.generation,
            epoch,
            devices,
            json!(prefs.room_orders),
            json!(prefs.scene_shortcuts),
        ))
    }

    pub async fn check(&self, home: &Home) -> Result<()> {
        if self.state.assistant_identity().await?.1 != home.epoch {
            return Err(AppError::stale());
        }
        Ok(())
    }

    pub async fn cards(&self, home: &Home) -> Result<Value> {
        let report = Box::pin(self.state.home_cards(home.id.clone(), home.generation)).await?;
        let quick: HashMap<_, _> = report.cards.iter().map(|c| (c.did.as_str(), c)).collect();
        let status: HashMap<_, _> = report
            .statuses
            .iter()
            .map(|s| (s.did.as_str(), s))
            .collect();
        let mut panels = HashMap::new();
        // Keep large layouts out of the compact refresh path. Only request
        // supported dashboard layouts; quick controls still work if unavailable.
        let ids: Vec<String> = home
            .devices
            .iter()
            .filter(|d| {
                d["online"] == true
                    && matches!(
                        d["kind"].as_str(),
                        Some("light" | "climate" | "curtain" | "fan" | "switch" | "airer")
                    )
            })
            .filter_map(|d| d["did"].as_str().map(str::to_string))
            .collect();
        for batch in ids.chunks(64) {
            let updates = Box::pin(self.state.home_card_presentations(
                home.id.clone(),
                home.generation,
                batch.to_vec(),
                true,
            ))
            .await;
            match updates {
                Ok(list) => {
                    for update in list {
                        if let Some(p) = update.presentation {
                            panels.insert(update.did, p);
                        }
                    }
                }
                Err(e) if matches!(e.kind.as_str(), "staleContext" | "authExpired") => {
                    return Err(e)
                }
                Err(_) => {}
            }
        }
        self.check(home).await?;
        Ok(Value::Array(
            home.devices
                .iter()
                .map(|d| {
                    let did = d["did"].as_str().unwrap_or_default();
                    let card = quick.get(did).copied();
                    let current = status.get(did).copied();
                    let (temperature, humidity) = if d["kind"] == "sensor" && d["online"] == true {
                        environment(current)
                    } else {
                        (None, None)
                    };
                    let opening = panels.get(did).and_then(|panel| {
                        let target = panel.controls.iter().find(|c|c.appearance==Some("curtain-position"))?;
                        current_opening(current?, &target.field_id)
                    });
                    json!({"did":did,"quick":card.map(shortcut),"panel":panels.get(did),
                        "caption":current.map(|s|&s.text),"temperature":temperature,"humidity":humidity,"currentOpening":opening})
                })
                .collect(),
        ))
    }

    pub async fn scenes(&self, home: &Home) -> Result<Value> {
        let scenes = Box::pin(self.state.home_scenes(home.id.clone(), home.generation))
            .await?
            .scenes;
        Ok(Value::Array(
            scenes
                .iter()
                .map(|s| json!({"id":s.id,"name":s.name,"roomIds":s.room_ids,"common":s.common}))
                .collect(),
        ))
    }

    pub async fn edit(&self, h: &Home, p: &Pending, read: bool) -> Result<Value> {
        let state = &self.state;
        let home = &h.id;
        let generation = h.generation;
        let did = &p.did;
        let verified = match &p.edit {
            Edit::Power { .. } | Edit::Curtain { .. } => {
                let intent = match &p.edit {
                    Edit::Power { on: true } => "on",
                    Edit::Power { on: false } => "off",
                    Edit::Curtain { action } => action.as_str(),
                    _ => return Err(invalid()),
                };
                let op = Box::pin(state.change_home_card(
                    home.clone(),
                    generation,
                    did.clone(),
                    intent.into(),
                    read,
                ));
                let r = if read {
                    op.await?
                } else {
                    state
                        .with_ui_control_key(
                            home,
                            generation,
                            did,
                            matches!(&p.edit, Edit::Power { .. }).then(|| "shortcut:power".into()),
                            op,
                        )
                        .await?
                };
                r.verified
            }
            Edit::Group { group_id, on } => {
                let r = Box::pin(state.control_switch_group(
                    home.clone(),
                    generation,
                    did.clone(),
                    group_id.clone(),
                    *on,
                    p.id.clone(),
                    read,
                ))
                .await?;
                if !r.failed.is_empty() {
                    return Err(AppError::new("readbackFailed", "", true));
                }
                r.readback
                    && r.card.group.is_some_and(|g| {
                        !g.members.is_empty() && g.members.iter().all(|m| m.selected == Some(*on))
                    })
            }
            Edit::Template {
                template_id,
                control_id,
                value,
            } => {
                if !matches!(value, Value::Bool(_) | Value::Number(_) | Value::String(_)) {
                    return Err(invalid());
                }
                let change = CardControlChange {
                    template_id: template_id.clone(),
                    control_id: control_id.clone(),
                    value: value.clone(),
                    request_id: p.id.clone(),
                    confirm_only: read,
                };
                let r =
                    Box::pin(state.submit_home_card(home.clone(), generation, did.clone(), change))
                        .await?;
                if read && r.confirmation.is_none() {
                    return Err(AppError::new("readbackFailed", "", true));
                }
                r.verified
            }
        };
        Ok(json!({"verified":read&&verified}))
    }
}

fn shortcut(c: &HomeCardEntry) -> Value {
    json!({"selected":c.selected,"kind":c.kind,"enabled":c.visible&&c.enabled,"modeAllowed":c.mode_allowed,
        "action":c.action,"group":c.group})
}

// A setpoint alone is never evidence of a curtain's physical position.
fn current_opening(status: &HomeCardStatus, target: &str) -> Option<f64> {
    let (service, property) = target.split_once(':')?;
    service.parse::<u32>().ok()?;
    property.parse::<u32>().ok()?;
    let mut matches = status.fields.iter().filter(|f| {
        f.format.kind == "position"
            && f.id != target
            && f.id.split_once(':').is_some_and(|(id, _)| id == service)
    });
    let field = matches.next()?;
    if matches.next().is_some() || !field.live || !field.visible || field.writable {
        return None;
    }
    let n = field.value.as_ref()?.as_f64()?;
    ((0.0..=100.0).contains(&n)
        && field.format.min.is_none_or(|min| n >= min)
        && field.format.max.is_none_or(|max| n <= max)
        && (!field.format.integral || n.fract() == 0.))
        .then_some(n)
}

fn art(d: &Device) -> &'static str {
    match d
        .spec_type
        .as_deref()
        .and_then(|s| s.split(':').nth(3))
        .or_else(|| d.model.split('.').nth(1))
        .unwrap_or_default()
    {
        "camera" | "ipc" | "video-doorbell" | "doorbell" => "camera",
        "temperature-humidity-sensor"
        | "temperature-sensor"
        | "humidity-sensor"
        | "sensor-ht"
        | "sensor_ht"
        | "weather"
        | "air-monitor" => "sensor",
        "light" | "lamp" | "ceiling-light" | "bulb" => "light",
        "air-conditioner" | "air-condition-outlet" | "acpartner" | "aircondition" => "climate",
        "curtain" | "roller-shutter" => "curtain",
        "fan" | "ceiling-fan" => "fan",
        "switch" | "relay" | "control-panel" | "outlet" => "switch",
        "television" | "tv" => "tv",
        "washer" | "washer-dryer" => "washer",
        "airer" => "airer",
        _ => "device",
    }
}

fn visible(devices: &[Device], prefs: &PreferenceView) -> Vec<Value> {
    let parents: HashMap<_, _> = devices
        .iter()
        .filter(|d| d.control_service_id.is_none())
        .filter_map(|d| Some((d.control_group.as_deref()?, d)))
        .collect();
    let grouped: HashSet<_> = devices
        .iter()
        .filter(|d| !d.hidden_on_home)
        .filter_map(|d| d.group_members.as_ref())
        .flatten()
        .map(String::as_str)
        .collect();
    let split = |d: &Device| {
        prefs.split_switches
            && d.control_service_id.is_some()
            && (!d.hidden_on_home || d.split_display_available)
            && d.unsupported_reason.is_none()
            && d.control_group
                .as_deref()
                .and_then(|k| parents.get(k))
                .is_some_and(|p| {
                    !p.hidden_on_home && art(p) == "switch" && !grouped.contains(p.did.as_str())
                })
    };
    let expanded: HashSet<_> = devices
        .iter()
        .filter(|d| split(d))
        .filter_map(|d| d.control_group.as_deref())
        .collect();
    devices.iter().filter_map(|d|{
        let parent=d.control_group.as_deref().and_then(|k|parents.get(k));
        if (d.hidden_on_home&&!split(d)) || grouped.contains(d.did.as_str())
            || (d.control_service_id.is_some()&&parent.is_some()&&!split(d))
            || (d.control_service_id.is_none()&&d.control_group.as_deref().is_some_and(|k|expanded.contains(k)))
            || (prefs.hide_offline&&!d.online){return None}
        let hidden=|ids:&[String]|ids.contains(&d.did)||parent.is_some_and(|p|ids.contains(&p.did));
        if hidden(&prefs.hidden_device_ids){return None}
        Some(json!({"did":d.did,"name":d.name,"kind":art(d),"roomId":d.room_id,"roomName":d.room_name,
            "online":d.online,"readOnly":d.shared_read_only,"homeHidden":hidden(&prefs.home_hidden_device_ids)}))
    }).collect()
}

fn environment(status: Option<&HomeCardStatus>) -> (Option<f64>, Option<f64>) {
    let (mut temp, mut humidity) = (None, None);
    for field in status
        .into_iter()
        .flat_map(|s| &s.fields)
        .filter(|f| f.live && f.visible && !f.writable)
    {
        let Some(value) = field.value.as_ref().and_then(Value::as_f64) else {
            continue;
        };
        let fmt = &field.format;
        let divisor = fmt.divisor.unwrap_or(1.);
        if !divisor.is_finite() || divisor <= 0. {
            continue;
        }
        let n = value / divisor;
        if (fmt.binding.contains(":temperature:")
            || matches!(
                fmt.label.as_str(),
                "温度" | "室内温度" | "环境温度" | "当前温度"
            ))
            && matches!(fmt.unit.as_str(), "℃" | "°C" | "celsius")
            && (-60.0..=100.0).contains(&n)
        {
            temp.get_or_insert(n);
        }
        if (fmt.binding.contains(":relative-humidity:")
            || matches!(
                fmt.label.as_str(),
                "湿度" | "相对湿度" | "环境湿度" | "室内湿度"
            ))
            && fmt.unit == "%"
            && (0.0..=100.0).contains(&n)
        {
            humidity.get_or_insert(n);
        }
    }
    (temp, humidity)
}
