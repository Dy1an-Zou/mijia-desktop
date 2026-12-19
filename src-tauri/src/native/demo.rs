//! Deterministic offline home. There is no AppState, disk store, account or
//! network client on this path, including the in-process verification fixtures.
use super::{
    protocol::{invalid, Edit, Pending},
    Home,
};
use crate::error::Result;
use serde_json::{json, Value};
use std::collections::HashMap;

const ROOMS: [&str; 8] = [
    "客厅",
    "卧室",
    "书房",
    "玄关",
    "生活阳台",
    "庭院",
    "厨房",
    "车库",
];
const ITEMS: [(&str, &str, usize); 17] = [
    ("客厅主灯", "light", 0),
    ("客厅空调", "climate", 0),
    ("客厅窗帘", "curtain", 0),
    ("空气循环扇", "fan", 1),
    ("书房台灯", "light", 2),
    ("书房开关", "switch", 2),
    ("玄关摄像机", "camera", 3),
    ("庭院摄像机", "camera", 5),
    ("工作间摄像机", "camera", 2),
    ("温湿度计", "sensor", 0),
    ("电视", "tv", 0),
    ("床头灯", "light", 1),
    ("加湿器", "device", 1),
    ("卧室空调", "climate", 1),
    ("走廊灯", "light", 3),
    ("洗衣机", "washer", 4),
    ("晾衣架", "airer", 4),
];
const SCENES: [&str; 5] = ["回家", "离家", "观影", "睡眠", "阅读"];
#[derive(Default)]
pub(super) struct Demo {
    values: HashMap<(usize, String), Value>,
    pub writes: u32,
}
impl Demo {
    pub fn homes() -> Value {
        let rooms: Vec<_> = ROOMS
            .iter()
            .enumerate()
            .map(|(i, name)| json!({"id":i.to_string(),"name":name}))
            .collect();
        json!([{"id":"sample","name":"示例之家","rooms":rooms},{"id":"quiet","name":"第二个示例家庭","rooms":[]}])
    }
    pub fn open(id: String) -> Result<Home> {
        let devices=match id.as_str(){
            "sample"=>ITEMS.iter().enumerate().map(|(i,(name,kind,r))|json!({
                "did":format!("demo-{i}"),"name":name,"kind":kind,"roomId":r.to_string(),"roomName":ROOMS[*r],
                "online":i!=16,"readOnly":(6..=9).contains(&i),"homeHidden":false
            })).collect(),
            "quiet"=>vec![],
            _=>return Err(invalid()),
        };
        Ok(Home::new(
            id,
            1,
            0,
            devices,
            json!({}),
            json!({"0":{"sceneIds":["2"],"hiddenSceneIds":[]}}),
        ))
    }
    pub fn scenes(home: &Home) -> Value {
        if home.id != "sample" {
            return json!([]);
        }
        Value::Array(SCENES.iter().enumerate().map(|(i,name)|json!({
            "id":i.to_string(),"name":name,"common":i<4,"roomIds":if i==4{vec!["2"]}else{vec!["0"]}
        })).collect())
    }
    pub fn run(&mut self, home: &Home, id: &str) -> Result<()> {
        if home.id != "sample" {
            return Err(invalid());
        }
        let states = match id {
            "0" => [true, true, true],
            "1" | "3" => [false, false, false],
            "2" => [false, true, false],
            "4" => [true, false, true],
            _ => return Err(invalid()),
        };
        for (i, v) in [0, 1, 4].into_iter().zip(states) {
            self.values.insert((i, "power".into()), json!(v));
        }
        self.writes += 1;
        Ok(())
    }
    fn get(&self, i: usize, id: &str, default: Value) -> Value {
        self.values
            .get(&(i, id.to_string()))
            .cloned()
            .unwrap_or(default)
    }
    fn card(&self, i: usize) -> Value {
        let (_, kind, _) = ITEMS[i];
        let did = format!("demo-{i}");
        let on = self
            .get(i, "power", json!(i < 6))
            .as_bool()
            .unwrap_or(false);
        let mut panel = Value::Null;
        let mut quick = json!({"kind":"power","selected":on,"enabled":true});
        let mut caption = if on { "已开启" } else { "已关闭" }.to_string();
        if matches!(kind, "light" | "climate" | "curtain") {
            let curtain = kind == "curtain";
            let mut controls = vec![];
            if !curtain {
                controls.push(
                    json!({"kind":"toggle","label":"电源","id":"power","value":on,"enabled":true}),
                );
            }
            match kind {
                "light" => {
                    let bright = self.get(i, "level", json!(if i == 4 { 60 } else { 75 }));
                    let kelvin = self.get(i, "tone", json!(if i == 4 { 4600 } else { 2700 }));
                    controls.push(json!({"kind":"slider","label":"亮度","id":"level","value":bright,"enabled":on,"range":{"min":1,"max":100,"step":1,"unit":"%"}}));
                    controls.push(json!({"kind":"slider","label":"色温","id":"tone","value":kelvin,"enabled":on,"range":{"min":2700,"max":6500,"step":100,"unit":"K"}}));
                    if on {
                        caption = if kelvin == 2700 {
                            "暖光"
                        } else if kelvin == 6500 {
                            "冷白"
                        } else {
                            "自然光"
                        }
                        .into();
                    }
                }
                "climate" => {
                    controls.push(json!({"kind":"stepper","label":"目标温度","id":"temp","value":self.get(i,"temp",json!(24)),"enabled":on,"range":{"min":16,"max":30,"step":1,"unit":"°C"}}));
                    controls.push(json!({"kind":"choices","label":"模式","id":"mode","value":self.get(i,"mode",json!(1)),"enabled":on,
                        "options":[{"label":"制冷","value":1},{"label":"制热","value":2},{"label":"除湿","value":3},{"label":"送风","value":4}]}));
                    if on {
                        caption = "室温 26.1°".into();
                    }
                }
                _ => {
                    let p = self.get(i, "position", json!(100));
                    let actual = self.get(i, "position", json!(99));
                    quick = json!({"kind":"curtain","selected":actual!=0,"enabled":true,
                        "action":if actual!=0{"close"}else{"open"}});
                    controls.push(json!({"kind":"slider","appearance":"curtain-position","curtainOpening":"double","label":"目标位置",
                        "id":"position","value":p,"enabled":true,"range":{"min":0,"max":100,"step":1,"unit":"%"}}));
                    controls.push(json!({"kind":"choices","label":"开合","id":"move","value":self.get(i,"move",json!(1)),"enabled":true,
                        "options":[{"label":"打开","value":1},{"label":"暂停","value":2},{"label":"关闭","value":3}]}));
                    caption = format!("打开{actual}%");
                }
            }
            let projections: Vec<_> = if curtain {
                vec![]
            } else {
                [true,false].into_iter().map(|on|json!({"controlId":"power","value":on,
                "controls":controls.iter().skip(1).map(|c|json!({"id":c["id"],"enabled":on})).collect::<Vec<_>>()})).collect()
            };
            panel = json!({"did":did,"templateId":kind,"headerControl":if curtain{None}else{Some("power")},
                "controls":controls,"projections":projections});
        } else if i == 5 {
            let count = if !on {
                0
            } else if self.values.contains_key(&(i, "power".into())) {
                3
            } else {
                2
            };
            quick = json!({"kind":"power","selected":on,"enabled":true,"group":{"id":"relays","members":
                (0..3).map(|k|json!({"id":k.to_string(),"selected":k<count})).collect::<Vec<_>>()}});
            caption = format!("3 路中 {count} 路开");
        } else if i == 3 && on {
            caption = "2 档 · 摇头".into();
        } else if (6..=9).contains(&i) || i == 16 {
            quick = Value::Null;
            caption = match i {
                9 => "24.6° · 48%",
                16 => "离线",
                _ => "在线",
            }
            .into();
        }
        let mut card = json!({"did":did,"quick":quick,"panel":panel,"caption":caption});
        if i == 2 {
            card["currentOpening"] = self.get(i, "position", json!(99));
        }
        if i == 9 {
            card["temperature"] = json!(24.6);
            card["humidity"] = json!(48);
        }
        card
    }
    pub fn cards(&self, h: &Home) -> Value {
        Value::Array((0..h.devices.len()).map(|i| self.card(i)).collect())
    }
    pub fn edit(&mut self, h: &Home, p: &Pending, read: bool) -> Result<Value> {
        let i = h
            .devices
            .iter()
            .position(|d| d["did"] == p.did)
            .ok_or_else(invalid)?;
        let card = self.card(i);
        let (key, val) = match &p.edit {
            Edit::Power { on }
                if card["quick"]["kind"] == "power"
                    && card["quick"]["group"].is_null()
                    && card["panel"].is_null() =>
            {
                ("power", json!(on))
            }
            Edit::Curtain { action } if card["quick"]["kind"] == "curtain" => (
                "move",
                match action.as_str() {
                    "open" => json!(1),
                    "close" => json!(0),
                    "pause" => json!(2),
                    _ => return Err(invalid()),
                },
            ),
            Edit::Group { group_id, on } if card["quick"]["group"]["id"] == *group_id => {
                ("power", json!(on))
            }
            Edit::Template {
                template_id,
                control_id,
                value,
            } if card["panel"]["templateId"] == *template_id => {
                let control = card["panel"]["controls"]
                    .as_array()
                    .and_then(|c| c.iter().find(|c| c["id"] == *control_id))
                    .ok_or_else(invalid)?;
                if !read && control["enabled"] != true {
                    return Err(invalid());
                }
                let valid = match control["kind"].as_str() {
                    Some("slider" | "stepper") => value.as_i64().is_some_and(|n| {
                        let r = &control["range"];
                        let min = r["min"].as_i64().unwrap();
                        (min..=r["max"].as_i64().unwrap()).contains(&n)
                            && (n - min) % r["step"].as_i64().unwrap() == 0
                    }),
                    Some("toggle") => value.is_boolean(),
                    Some("choices") => control["options"]
                        .as_array()
                        .is_some_and(|opts| opts.iter().any(|o| o["value"] == *value)),
                    _ => false,
                };
                if !valid {
                    return Err(invalid());
                }
                (control_id.as_str(), value.clone())
            }
            _ => return Err(invalid()),
        };
        if read {
            return Ok(json!({"verified":self.values.get(&(i,key.into()))==Some(&val)}));
        }
        if key == "move" && val != 2 {
            self.values.insert(
                (i, "position".into()),
                json!(if val == 1 { 100 } else { 0 }),
            );
        }
        self.values.insert((i, key.into()), val);
        self.writes += 1;
        Ok(json!({"verified":false}))
    }
}
