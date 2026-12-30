//! A single synchronous request from the browser. Storage and entropy belong to
//! the host. Only this local adapter returns the full event for persistence.
use super::*;
use serde::de::DeserializeOwned;
use std::{
    cell::RefCell,
    pin::pin,
    task::{Context, Poll, Waker},
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request {
    method: String,
    url: String,
    #[serde(default)]
    body: Value,
    id: Option<String>,
    token: Option<String>,
    new_token: Option<String>,
    #[serde(default)]
    created: u64,
    event: Option<Event>,
}

fn parse<T: DeserializeOwned>(body: Value) -> Api<T> {
    serde_json::from_value(body).map_err(|_| bad("Check the values entered and try again."))
}

async fn dispatch(req: Request) -> Api<Value> {
    let method = req.method.as_str();
    let path = req.url.split('/').collect::<Vec<_>>();
    let id = req.id.as_deref().unwrap_or_default();
    let token = req.new_token.as_deref().unwrap_or_default();
    let credentials = || {
        if id.is_empty() || token.is_empty() {
            return Err(bad("Could not create a local participant."));
        }
        Ok(json!({"id":id,"token":token}))
    };
    let missing = Error(StatusCode::NOT_FOUND, "Event not found in this browser.");
    let route = match (method, path.as_slice()) {
        ("POST", ["quick"]) => {
            let draft = crate::quick::suggest(parse(req.body)?)?;
            return Ok(json!({"data":draft}));
        }
        ("POST", ["fair-chores"]) => {
            #[derive(Deserialize)]
            #[serde(deny_unknown_fields)]
            struct Sheet {
                burdens: [[i64; 3]; 2],
            }
            let sheet: Sheet = parse(req.body)?;
            let result = crate::mechanisms::fair_chores(sheet.burdens)
                .ok_or_else(|| bad("Each chore's burden must be 1 or 2."))?;
            return Ok(json!({"data":result}));
        }
        ("POST", ["suggest"]) => {
            let draft = crate::suggest(parse(req.body)?).await?;
            return Ok(json!({"data":draft}));
        }
        ("GET" | "POST", ["examples", kind]) => {
            let rows = if method == "POST" {
                Some(parse(req.body)?)
            } else {
                None
            };
            return Ok(json!({"data":crate::examples::evaluate(kind, rows)?}));
        }
        ("POST", ["events" | "guided"]) => {
            let event = if req.url == "guided" {
                guided::start(parse(req.body)?, token, req.created)?
            } else {
                manual(parse(req.body)?, token, req.created)?
            };
            return Ok(json!({"data":credentials()?, "event":event}));
        }
        (_, ["events", key, rest @ ..]) if *key == id => rest,
        _ => return Err(missing),
    };
    let mut event = req.event.ok_or(missing)?;
    if matches!((method, route), ("POST", ["join"])) {
        event.join(parse(req.body)?, token)?;
        return Ok(json!({"data":credentials()?, "event":event}));
    }
    let viewer = req.token.as_deref().map(|t| event.index(t)).transpose()?;
    if method == "GET" && route.is_empty() {
        return Ok(json!({"data":event.view(id, viewer)}));
    }
    let index = viewer.ok_or(UNAUTHORIZED)?;
    match (method, route) {
        ("POST", ["extract"]) => {
            let draft = event.extract(parse(req.body)?).await?;
            return Ok(json!({"data":draft}));
        }
        ("PUT", ["report"]) => {
            event.require_manual()?;
            event.submit(index, parse(req.body)?)?;
        }
        ("POST", ["guide"]) => {
            let change: guided::Change = parse(req.body)?;
            let update = change.prepare(&event, index).await?;
            update(&mut event)?;
        }
        _ => return Err(bad("This action is unavailable in the local edition.")),
    }
    Ok(json!({"data":event.view(id, viewer), "event":event}))
}

fn handle(bytes: &[u8]) -> Api<Value> {
    let request =
        serde_json::from_slice(bytes).map_err(|_| bad("Cannot read this local request."))?;
    // The browser build only has local drafts. Every future must finish on
    // the first poll, without an executor, timers or any I/O.
    match pin!(dispatch(request)).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(response) => response,
        Poll::Pending => Err(bad("Cannot run this action locally.")),
    }
}

// One in-flight call per WebAssembly instance. The host fills the buffer
// returned by alloc, calls run and copies result_len bytes before free.
// Rust retains ownership so an invalid pointer is never dereferenced.
thread_local! {
    static BUFFER: RefCell<Vec<u8>> = const {RefCell::new(Vec::new())};
}

#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    BUFFER.with_borrow_mut(|buf| {
        buf.resize(len, 0);
        buf.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn run(ptr: *const u8, len: usize) -> *const u8 {
    BUFFER.with_borrow_mut(|buf| {
        let result = if buf.as_ptr() == ptr && buf.len() == len {
            handle(buf)
        } else {
            Err(bad("Invalid browser input."))
        };
        let response = result.unwrap_or_else(
            |Error(status, message)| json!({"error":message,"status":status.as_u16()}),
        );
        *buf = serde_json::to_vec(&response).unwrap();
        buf.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn result_len() -> usize {
    BUFFER.with_borrow(Vec::len)
}

#[unsafe(no_mangle)]
pub extern "C" fn free(ptr: *const u8, len: usize) {
    BUFFER.with_borrow_mut(|buf| {
        if buf.as_ptr() == ptr && buf.len() == len {
            *buf = Vec::new();
        }
    })
}
