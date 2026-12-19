use super::*;
use protocol::millis;

fn request(session: &str, cmd: Value) -> Request {
    serde_json::from_value(
        json!({"v":1,"id":nonce(),"at":millis(),"session":session,"command":cmd}),
    )
    .unwrap()
}
fn send<'a>(
    core: &'a Core,
    session: &str,
    cmd: Value,
) -> impl std::future::Future<Output = Result<Value>> + 'a {
    core.handle(request(session, cmd))
}
async fn connect(core: &Core) -> (String, String) {
    let hello = send(core, "", json!({"op":"hello"})).await.unwrap();
    let session = hello["session"].as_str().unwrap();
    assert_eq!(hello["demo"], true);
    let open = send(
        core,
        session,
        json!({"op":"open","homeId":"sample","manual":false}),
    )
    .await
    .unwrap();
    send(
        core,
        session,
        json!({"op":"cards","context":open["context"]}),
    )
    .await
    .unwrap();
    (session.into(), open["context"].as_str().unwrap().into())
}
fn set(context: &str, level: i32) -> Value {
    json!({"op":"submit","context":context,"did":"demo-0","edit":{"kind":"template","templateId":"light","controlId":"level","value":level}})
}

#[tokio::test]
async fn discarded_reply_does_not_replay_or_lose_a_write_on_reconnect() {
    let core = Core::demo();
    let (session, context) = connect(&core).await;
    let r = request(&session, set(&context, 32));
    let id = r.id.clone();
    core.handle(r).await.unwrap();
    let reattached = send(&core, "", json!({"op":"hello"})).await.unwrap();
    assert_eq!(reattached["active"]["context"], context);
    let mut duplicate = request(&session, set(&context, 57));
    duplicate.id = id.clone();
    assert!(core.handle(duplicate).await.is_err());
    let confirm = send(
        &core,
        &session,
        json!({"op":"confirm","context":context,"requestId":id}),
    )
    .await
    .unwrap();
    assert_eq!(confirm["verified"], true);
    let cards = send(&core, &session, json!({"op":"cards","context":context}))
        .await
        .unwrap();
    assert_eq!(cards[0]["panel"]["controls"][1]["value"], 32);
    assert_eq!(core.demo_writes().await, 1);
}

#[tokio::test]
async fn old_session_home_and_confirmations_are_not_portable() {
    let core = Core::demo();
    let (session, context) = connect(&core).await;
    let r = request(&session, set(&context, 50));
    let id = r.id.clone();
    core.handle(r).await.unwrap();
    let stale_open = json!({"op":"open","homeId":"quiet","manual":false,"previous":"unknown"});
    assert!(send(&core, &session, stale_open).await.is_err());
    send(
        &core,
        &session,
        json!({"op":"open","homeId":"quiet","manual":false,"previous":context}),
    )
    .await
    .unwrap();
    assert!(send(&core, &session, set(&context, 100)).await.is_err());
    assert!(send(
        &core,
        &session,
        json!({"op":"confirm","context":context,"requestId":id})
    )
    .await
    .is_err());
    let other = Core::demo();
    let (_, new_context) = connect(&other).await;
    assert!(send(&other, &session, set(&new_context, 1)).await.is_err());
    assert!(send(&other, &session, json!({"op":"quit"})).await.is_err());
    assert_eq!(core.demo_writes().await, 1);
    assert_eq!(other.demo_writes().await, 0);
}

#[tokio::test]
async fn rejected_controls_cannot_change_a_device() {
    let core = Core::demo();
    let (session, ctx) = connect(&core).await;
    for command in [
        set(&ctx, -1),
        set(&ctx, 101),
        json!({"op":"submit","context":ctx,"did":"demo-9","edit":{"kind":"power","on":true}}),
        json!({"op":"submit","context":ctx,"did":"demo-16","edit":{"kind":"power","on":true}}),
        json!({"op":"submit","context":ctx,"did":"demo-5","edit":{"kind":"group","groupId":"nonrelay","on":true}}),
        json!({"op":"submit","context":ctx,"did":"demo-5","edit":{"kind":"power","on":true}}),
        json!({"op":"scene","context":ctx,"sceneId":"not-a-scene"}),
        json!({"op":"startLogin","region":"cn"}),
        json!({"op":"logout"}),
    ] {
        assert!(send(&core, &session, command).await.is_err());
    }
    assert_eq!(core.demo_writes().await, 0);
}

#[tokio::test]
async fn an_old_successful_read_can_be_a_mismatch_without_an_extra_write() {
    let core = Core::demo();
    let (session, ctx) = connect(&core).await;
    let first = request(&session, set(&ctx, 30));
    let id = first.id.clone();
    core.handle(first).await.unwrap();
    send(&core, &session, set(&ctx, 70)).await.unwrap();
    let cmd = json!({"op":"confirm","requestId":id,"context":ctx});
    assert_eq!(send(&core, &session, cmd).await.unwrap()["verified"], false);
    assert_eq!(core.demo_writes().await, 2);
}

#[test]
fn only_explicit_live_mode_can_load_a_session() {
    assert!(mode(&[]).is_err());
    assert!(mode(&["--fixture".into(), "live".into()]).is_err());
    assert!(mode(&["--demo".into(), "--live".into()]).is_err());
    assert_eq!(mode(&["--demo".into()]).unwrap(), "demo");
    assert_eq!(mode(&["--live".into()]).unwrap(), "live");
}

#[tokio::test]
async fn only_displayed_bindings_in_the_same_home_can_be_submitted() {
    let core = Core::demo();
    let (session, ctx) = connect(&core).await;
    let replace = send(
        &core,
        &session,
        json!({"op":"open","homeId":"sample","manual":false,"previous":ctx}),
    )
    .await
    .unwrap();
    let new = replace["context"].as_str().unwrap();
    assert!(send(&core, &session, set(new, 54)).await.is_err());
    send(&core, &session, json!({"op":"cards","context":new}))
        .await
        .unwrap();
    let submit =
        |did: &str, edit: Value| json!({"op":"submit","context":new,"did":did,"edit":edit});
    // A group, a lamp with its own template, and a motor each have a
    // distinct route. A generic power intent is never a fallback for them.
    for did in ["demo-0", "demo-2", "demo-5"] {
        assert!(send(
            &core,
            &session,
            submit(did, json!({"kind":"power","on":true}))
        )
        .await
        .is_err());
    }
    assert!(send(
        &core,
        &session,
        submit("demo-2", json!({"kind":"curtain","action":"open"}))
    )
    .await
    .is_err());
    assert_eq!(core.demo_writes().await, 0);
    send(
        &core,
        &session,
        submit("demo-2", json!({"kind":"curtain","action":"close"})),
    )
    .await
    .unwrap();
    send(
        &core,
        &session,
        submit(
            "demo-5",
            json!({"kind":"group","groupId":"relays","on":false}),
        ),
    )
    .await
    .unwrap();
    send(
        &core,
        &session,
        submit("demo-3", json!({"kind":"power","on":false})),
    )
    .await
    .unwrap();
    assert_eq!(core.demo_writes().await, 3);
}

#[test]
fn a_disabled_quick_control_or_unknown_relay_cannot_authorize_a_write() {
    use protocol::Edit;
    let mut card = json!({"quick":{"kind":"power","enabled":true,"selected":true}});
    let power = Edit::Power { on: false };
    assert!(Binding::from_card(&card).allows(&power));
    card["quick"]["modeAllowed"] = json!(false);
    assert!(!Binding::from_card(&card).allows(&power));
    card["quick"]["modeAllowed"] = json!(true);
    card["quick"]["enabled"] = json!(false);
    assert!(!Binding::from_card(&card).allows(&power));
    card["quick"]["enabled"] = json!(true);
    card["quick"]["group"] = json!({"id":"relay","members":[{"id":"a","selected":null}]});
    let group = Edit::Group {
        group_id: "relay".into(),
        on: true,
    };
    assert!(!Binding::from_card(&card).allows(&group));
    card["quick"]["group"]["members"][0]["selected"] = json!(false);
    assert!(Binding::from_card(&card).allows(&group));
    assert!(!Binding::from_card(&card).allows(&power));
    assert!(!Binding::from_card(&card).allows(&Edit::Group {
        group_id: "other".into(),
        on: true
    }));
}

#[tokio::test]
async fn changing_one_permission_invalidates_an_otherwise_valid_control() {
    let core = Core::demo();
    let (session, ctx) = connect(&core).await;
    for (property, denied) in [("readOnly", true), ("online", false)] {
        {
            let mut s = core.session.write().await;
            s.home.as_mut().unwrap().devices[0][property] = json!(denied);
        }
        assert!(send(&core, &session, set(&ctx, 38)).await.is_err());
        let mut s = core.session.write().await;
        s.home.as_mut().unwrap().devices[0][property] = json!(!denied);
    }
    assert_eq!(core.demo_writes().await, 0);
    send(&core, &session, set(&ctx, 38)).await.unwrap();
    assert_eq!(core.demo_writes().await, 1);
}

#[tokio::test]
async fn stale_home_cannot_write_to_the_same_reopened_device() {
    let core = Core::demo();
    let (session, ctx) = connect(&core).await;
    let home = send(
        &core,
        &session,
        json!({"op":"open","homeId":"sample","previous":ctx,"manual":false}),
    )
    .await
    .unwrap();
    let new = home["context"].as_str().unwrap();
    send(&core, &session, json!({"op":"cards","context":new}))
        .await
        .unwrap();
    assert_ne!(ctx, new);
    assert!(send(&core, &session, set(&ctx, 24)).await.is_err());
    assert!(send(&core, "previous-session", set(new, 24)).await.is_err());
    assert_eq!(core.demo_writes().await, 0);
    send(&core, &session, set(new, 24)).await.unwrap();
    assert_eq!(core.demo_writes().await, 1);
}
