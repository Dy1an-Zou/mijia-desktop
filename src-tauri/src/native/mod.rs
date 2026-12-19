//! Standalone Windows service. A UI may disconnect at any time. Only the live
//! variant owns an AppState; demo/testing cannot load credentials or bind MCP.
mod demo;
mod live;
mod pipe;
mod protocol;
#[cfg(test)]
mod tests;

use crate::error::{AppError, Result};
use demo::Demo;
use live::Live;
use protocol::{invalid, millis, nonce, Binding, Command, Ledger, Pending, Request};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io,
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::windows::named_pipe::NamedPipeServer,
    sync::{Mutex, RwLock, Semaphore},
    time::timeout,
};
use tokio_util::sync::CancellationToken;

struct Home {
    id: String,
    generation: u64,
    epoch: u64,
    context: String,
    devices: Vec<Value>,
    orders: Value,
    shortcuts: Value,
    bindings: RwLock<HashMap<String, Binding>>,
    pending: Mutex<HashMap<String, (Instant, Pending)>>,
}
impl Home {
    fn new(
        id: String,
        generation: u64,
        epoch: u64,
        devices: Vec<Value>,
        orders: Value,
        shortcuts: Value,
    ) -> Self {
        Self {
            id,
            generation,
            epoch,
            context: nonce(),
            devices,
            orders,
            shortcuts,
            bindings: RwLock::default(),
            pending: Mutex::default(),
        }
    }
    fn view(&self) -> Value {
        json!({"context":self.context,"homeId":self.id,"devices":self.devices,
            "roomOrders":self.orders,"shortcuts":self.shortcuts})
    }
    fn writable(&self, did: &str) -> bool {
        self.devices
            .iter()
            .any(|d| d["did"] == did && d["online"] == true && d["readOnly"] == false)
    }
}

enum Backend {
    Live(Live),
    Demo(Mutex<Demo>),
}
struct Session {
    id: String,
    home: Option<Home>,
}
impl Session {
    fn new() -> Self {
        Self {
            id: nonce(),
            home: None,
        }
    }
    fn authorize(&self, session: Option<&str>) -> Result<()> {
        if session != Some(self.id.as_str()) {
            return Err(AppError::stale());
        }
        Ok(())
    }
    fn selected(&self, context: &str) -> Result<&Home> {
        self.home
            .as_ref()
            .filter(|h| h.context == context)
            .ok_or_else(AppError::stale)
    }
}

struct Core {
    backend: Backend,
    session: RwLock<Session>,
    ledger: Mutex<Ledger>,
    closed: CancellationToken,
}

impl Core {
    fn new(backend: Backend) -> Self {
        Self {
            backend,
            session: RwLock::new(Session::new()),
            ledger: Mutex::default(),
            closed: CancellationToken::new(),
        }
    }
    fn demo() -> Self {
        Self::new(Backend::Demo(Mutex::default()))
    }
    #[cfg(test)]
    async fn demo_writes(&self) -> u32 {
        let Backend::Demo(demo) = &self.backend else {
            panic!()
        };
        demo.lock().await.writes
    }
    async fn hello(&self, s: &Session) -> Result<Value> {
        let (logged_in, region, mcp) = match &self.backend {
            Backend::Demo(_) => (true, "cn".to_string(), json!("demo")),
            Backend::Live(live) => {
                let state = live.state.session().await?;
                (
                    state.logged_in,
                    state.region,
                    live.mcp.status()["state"].clone(),
                )
            }
        };
        let active = if logged_in {
            s.home.as_ref().map(Home::view)
        } else {
            None
        };
        Ok(
            json!({"session":s.id,"demo":matches!(self.backend,Backend::Demo(_)),
            "loggedIn":logged_in,"region":region,"mcp":mcp,"active":active}),
        )
    }
    async fn transition(&self, r: Request) -> Result<Value> {
        // Account and home changes wait for admitted operations. A detached UI
        // cannot later select a different home using its expired context.
        let mut s = self.session.write().await;
        s.authorize(r.session.as_deref())?;
        if self.closed.is_cancelled() || millis() > r.at.saturating_add(30_000) {
            return Err(AppError::stale());
        }
        match r.command {
            Command::Quit {} => {
                self.closed.cancel();
                return Ok(json!({}));
            }
            Command::Open {
                home_id,
                previous,
                manual,
            } => {
                if s.home.as_ref().map(|h| &h.context) != previous.as_ref() {
                    return Err(AppError::stale());
                }
                s.home = None;
                let next = match &self.backend {
                    Backend::Live(live) => Box::pin(live.open(home_id, manual)).await?,
                    Backend::Demo(_) => Demo::open(home_id)?,
                };
                let view = next.view();
                s.home = Some(next);
                return Ok(view);
            }
            Command::Homes { manual } => {
                let homes = match &self.backend {
                    Backend::Live(live) => Box::pin(live.homes(manual)).await?,
                    Backend::Demo(_) => Demo::homes(),
                };
                if s.home.as_ref().is_some_and(|h| {
                    !homes
                        .as_array()
                        .is_some_and(|v| v.iter().any(|d| d["id"] == h.id))
                }) {
                    s.home = None;
                }
                return Ok(homes);
            }
            _ => {}
        }
        let Backend::Live(live) = &self.backend else {
            return Err(invalid());
        };
        match r.command {
            Command::StartLogin { region } if !live.state.session().await?.logged_in => {
                let qr = Box::pin(live.state.start_login(region)).await?;
                Ok(
                    json!({"attemptId":qr.attempt_id,"qrDataUrl":qr.qr_data_url,"expiresAt":qr.expires_at}),
                )
            }
            Command::PollLogin { attempt_id } => {
                let poll = Box::pin(live.state.poll_login(attempt_id)).await?;
                if poll.status == "success" {
                    *s = Session::new();
                    live.mcp.engine.watch_account().await;
                }
                Ok(json!({"status":poll.status}))
            }
            Command::CancelLogin { attempt_id } => {
                live.state.cancel_login(attempt_id).await?;
                Ok(json!({}))
            }
            Command::Logout {} => {
                *s = Session::new();
                live.mcp.engine.stop().await;
                let result = Box::pin(live.state.logout()).await;
                live.mcp.engine.watch_account().await;
                result?;
                Ok(json!({}))
            }
            _ => Err(invalid()),
        }
    }

    async fn edit(&self, h: &Home, p: &Pending, read: bool) -> Result<Value> {
        if !h.writable(&p.did)
            || (!read
                && !h
                    .bindings
                    .read()
                    .await
                    .get(&p.did)
                    .is_some_and(|b| b.allows(&p.edit)))
        {
            return Err(invalid());
        }
        match &self.backend {
            Backend::Live(l) => Box::pin(l.edit(h, p, read)).await,
            Backend::Demo(d) => d.lock().await.edit(h, p, read),
        }
    }
    async fn handle(&self, r: Request) -> Result<Value> {
        self.ledger.lock().await.admit(&r, millis())?;
        let context = match &r.command {
            Command::Hello {} => {
                let s = self.session.read().await;
                return self.hello(&s).await;
            }
            Command::Cards { context }
            | Command::Scenes { context }
            | Command::Scene { context, .. }
            | Command::Submit { context, .. }
            | Command::Confirm { context, .. } => context,
            _ => return Box::pin(self.transition(r)).await,
        };
        let s = self.session.read().await;
        s.authorize(r.session.as_deref())?;
        if self.closed.is_cancelled() || millis() > r.at.saturating_add(30_000) {
            return Err(AppError::stale());
        }
        let h = s.selected(context)?;
        if let Backend::Live(l) = &self.backend {
            l.check(h).await?
        }
        let data = match r.command {
            Command::Cards { .. } => {
                let cards = match &self.backend {
                    Backend::Live(l) => Box::pin(l.cards(h)).await?,
                    Backend::Demo(d) => d.lock().await.cards(h),
                };
                let bindings = cards
                    .as_array()
                    .ok_or_else(invalid)?
                    .iter()
                    .filter_map(|c| Some((c["did"].as_str()?.to_string(), Binding::from_card(c))))
                    .collect();
                *h.bindings.write().await = bindings;
                cards
            }
            Command::Scenes { .. } => match &self.backend {
                Backend::Live(l) => Box::pin(l.scenes(h)).await?,
                Backend::Demo(_) => Demo::scenes(h),
            },
            Command::Scene { scene_id, .. } => {
                match &self.backend {
                    Backend::Live(l) => {
                        Box::pin(
                            l.state
                                .run_home_scene(h.id.clone(), h.generation, scene_id, r.id),
                        )
                        .await?
                    }
                    Backend::Demo(d) => d.lock().await.run(h, &scene_id)?,
                }
                json!({})
            }
            Command::Submit { did, edit, .. } => {
                let p = Pending {
                    id: r.id,
                    did,
                    edit,
                };
                let at = Instant::now();
                let result = Box::pin(self.edit(h, &p, false)).await?;
                let mut queue = h.pending.lock().await;
                queue.retain(|_, (t, _)| t.elapsed() < Duration::from_secs(30));
                queue.insert(p.id.clone(), (at, p));
                result
            }
            Command::Confirm { request_id, .. } => {
                let entry = h
                    .pending
                    .lock()
                    .await
                    .get(&request_id)
                    .cloned()
                    .filter(|(t, _)| t.elapsed() < Duration::from_secs(30))
                    .ok_or_else(AppError::stale)?;
                // Read the original target. A confirmation has no edit payload.
                let result = Box::pin(self.edit(h, &entry.1, true)).await;
                if !result.as_ref().is_ok_and(|d| d["verified"] != true) {
                    h.pending.lock().await.remove(&request_id);
                }
                result?
            }
            _ => return Err(invalid()),
        };
        Ok(data)
    }
}

fn mode(args: &[String]) -> io::Result<&str> {
    match args {
        [flag] if flag == "--live" => Ok("live"),
        [flag] if flag == "--demo" => Ok("demo"),
        [flag, id]
            if flag == "--fixture"
                && id.len() == 32
                && id.bytes().all(|b| b.is_ascii_hexdigit()) =>
        {
            Ok(id)
        }
        _ => Err(io::ErrorKind::InvalidInput.into()),
    }
}

async fn respond(mut stream: NamedPipeServer, core: Arc<Core>) -> io::Result<()> {
    let request = timeout(Duration::from_secs(4), protocol::read_request(&mut stream)).await??;
    let id = request.id.clone();
    // A disconnected scan must not complete a sign-in after its QR page
    // has closed. In contrast admitted device writes always finish once.
    let polling = matches!(&request.command, Command::PollLogin { .. });
    let work = Box::pin(core.handle(request));
    let result = if polling {
        tokio::select! {
            biased;
            _=stream.read_u8()=>return Ok(()),
            result=work=>result,
        }
    } else {
        work.await
    };
    let answer = match result {
        Ok(data) => json!({"v":1,"id":id,"data":data}),
        Err(error) => json!({"v":1,"id":id,"error":error.kind}),
    };
    let bytes = serde_json::to_vec(&answer)?;
    if bytes.len() > 16 * 1024 * 1024 {
        return Err(io::ErrorKind::InvalidData.into());
    }
    timeout(Duration::from_secs(6), async {
        stream.write_u32_le(bytes.len() as u32).await?;
        stream.write_all(&bytes).await?;
        stream.flush().await?;
        // Give the client time to drain the reply before closing the pipe.
        let _ = stream.read_u8().await;
        Ok::<_, io::Error>(())
    })
    .await??;
    Ok(())
}

pub async fn serve() -> io::Result<()> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    let mode = mode(&args)?;
    let _guard = if mode == "live" {
        Some(pipe::exclusive()?)
    } else {
        None
    };
    let endpoint = pipe::Endpoint::new(mode)?;
    let mut server = endpoint.create(true)?;
    let core = Arc::new(if mode == "live" {
        Core::new(Backend::Live(
            Live::new().await.map_err(|_| io::ErrorKind::Other)?,
        ))
    } else {
        Core::demo()
    });
    let permits = Arc::new(Semaphore::new(24));
    let mut workers = tokio::task::JoinSet::new();
    let mut tick = tokio::time::interval(Duration::from_secs(1));
    let mut last = Instant::now();
    loop {
        tokio::select! {
            _=core.closed.cancelled()=>break,
            _=tick.tick()=>{
                if let Backend::Live(l)=&core.backend{l.mcp.engine.watch_account().await}
                else if last.elapsed().as_secs()>180 && workers.is_empty(){break}
            }
            Some(_)=workers.join_next(),if !workers.is_empty()=>{},
            ready=server.connect()=>{
                ready?;
                let stream=std::mem::replace(&mut server,endpoint.create(false)?);
                if !endpoint.authorized(&stream){continue}
                let Ok(token)=permits.clone().try_acquire_owned() else{continue};
                last=Instant::now();
                let core=core.clone();
                workers.spawn(async move{
                    let _permit=token;
                    let _=Box::pin(respond(stream,core)).await;
                });
            }
        }
    }
    drop(server);
    while workers.join_next().await.is_some() {}
    if let Backend::Live(l) = &core.backend {
        l.mcp.stop().await
    }
    Ok(())
}
