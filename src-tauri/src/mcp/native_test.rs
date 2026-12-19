use super::*;

// Stateful MCP sessions return SSE frames even when JSON is preferred.
async fn rpc(mut response: reqwest::Response) -> Value {
    assert_eq!(response.status(), 200);
    if response.headers()["content-type"]
        .to_str()
        .unwrap()
        .starts_with("application/json")
    {
        return response.json().await.unwrap();
    }
    let mut data = Vec::new();
    while let Some(bytes) = response.chunk().await.unwrap() {
        data.extend_from_slice(&bytes);
        assert!(data.len() < 1024 * 1024);
        for line in data.split(|b| *b == b'\n') {
            if let Some(json) = line.strip_prefix(b"data:") {
                if let Ok(value) = serde_json::from_slice::<Value>(json) {
                    if value.get("id").is_some() {
                        return value;
                    }
                }
            }
        }
    }
    panic!("MCP returned no JSON-RPC result")
}

#[tokio::test]
async fn standalone_mcp_lists_its_seven_tools_and_rejects_revoked_keys() {
    let dir = tempfile::tempdir().unwrap();
    let store = Arc::new(Store::open(dir.path().join("fixture.json")).unwrap());
    let mut options = store.get();
    options.mcp.enabled = true;
    store.save(options).unwrap();
    let state = Arc::new(crate::state::AppState::with_session(None, None).unwrap());
    let manager = Manager::for_native(state, store);
    let key = uuid::Uuid::new_v4().simple().to_string();
    let cancel = CancellationToken::new();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let app = router(manager.engine.clone(), key.clone(), address, cancel.clone());
    let task = tokio::spawn(async move {
        axum::serve(listener, app)
            .with_graceful_shutdown(cancel.cancelled_owned())
            .await
            .unwrap()
    });
    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .unwrap();
    let request = || {
        client
            .post(format!("http://{address}/mcp"))
            .header("Accept", "application/json, text/event-stream")
    };
    assert_eq!(request().send().await.unwrap().status(), 401);
    let init=request().bearer_auth(&key)
            .json(&json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{
                "protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"fixture","version":"1"}}}))
            .send().await.unwrap();
    assert_eq!(init.status(), 200);
    let session = init.headers().get("mcp-session-id").unwrap().clone();
    let init = rpc(init).await;
    assert!(init["result"]["serverInfo"].is_object());
    let send = |data: Value| {
        request()
            .bearer_auth(&key)
            .header("mcp-session-id", session.clone())
            .json(&data)
            .send()
    };
    let ready = send(json!({"jsonrpc":"2.0","method":"notifications/initialized"}))
        .await
        .unwrap();
    assert!(ready.status().is_success());
    let list = send(json!({"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}))
        .await
        .unwrap();
    let response = rpc(list).await;
    assert_eq!(response["result"]["tools"].as_array().unwrap().len(), 7);
    let state=send(json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_status","arguments":{}}})).await.unwrap();
    let data = rpc(state).await;
    assert!(data["result"]["content"].is_array());
    assert_ne!(data["result"]["isError"], true);
    assert!(!data.to_string().contains(&key));
    assert!(dir.path().join("mcp/requests-v1.jsonl").exists());
    manager.stop().await;
    assert_eq!(
        request().bearer_auth(&key).send().await.unwrap().status(),
        503
    );
    task.abort();
    let _ = task.await;
}
