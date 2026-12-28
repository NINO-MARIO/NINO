use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};

use futures_util::StreamExt;
use reqwest::{
    header::{HeaderName, HeaderValue},
    redirect::Policy,
    Client, Method, Url,
};
use serde_json::Value;
use tokio::{
    net::lookup_host,
    runtime::{Builder, Runtime},
};
use tokio_util::sync::CancellationToken;

#[cfg(target_os = "android")]
use std::sync::atomic::{AtomicBool, Ordering};

#[cfg(target_os = "android")]
use jni::{
    objects::{GlobalRef, JObject, JValue},
    vm::JavaVM,
};

const MAX_CHUNK_BYTES: usize = 8 * 1024;
const DEFAULT_MAX_RESPONSE_BYTES: u64 = 32 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS: u64 = 90_000;
const MAX_CACHED_CLIENTS: usize = 16;

#[derive(Debug)]
struct RequestState {
    cancellation: CancellationToken,
}

static TOKENS: OnceLock<Mutex<HashMap<String, Arc<RequestState>>>> = OnceLock::new();
static CLIENTS: OnceLock<Mutex<HashMap<String, Client>>> = OnceLock::new();
static RUNTIME: OnceLock<Result<Runtime, String>> = OnceLock::new();
#[cfg(target_os = "android")]
static JAVA_VM: OnceLock<Arc<JavaVM>> = OnceLock::new();
#[cfg(target_os = "android")]
static READY: AtomicBool = AtomicBool::new(false);

fn token_map() -> &'static Mutex<HashMap<String, Arc<RequestState>>> {
    TOKENS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn client_map() -> &'static Mutex<HashMap<String, Client>> {
    CLIENTS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn runtime() -> Result<&'static Runtime, String> {
    RUNTIME
        .get_or_init(|| {
            Builder::new_multi_thread()
                .worker_threads(2)
                .enable_all()
                .build()
                .map_err(|error| format!("Tokio runtime initialization failed: {error}"))
        })
        .as_ref()
        .map_err(Clone::clone)
}

fn is_local_address(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(ip) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
        IpAddr::V6(ip) => ip.is_loopback() || ip.is_unique_local() || ip.is_unicast_link_local(),
    }
}

fn validate_url(url: &Url) -> Result<(), String> {
    if url.username().len() > 0 || url.password().is_some() || url.fragment().is_some() {
        return Err("URL credentials and fragments are not allowed".to_owned());
    }
    match url.scheme() {
        "https" | "http" => Ok(()),
        _ => Err("only HTTP and HTTPS are supported".to_owned()),
    }
}

async fn client_for(url: &Url) -> Result<Client, String> {
    validate_url(url)?;
    let host = url
        .host_str()
        .ok_or_else(|| "URL host is missing".to_owned())?;
    if url.scheme() == "https" {
        return cached_client("https:system".to_owned(), None);
    }

    let port = url.port_or_known_default().unwrap_or(80);
    let addresses: Vec<SocketAddr> = lookup_host((host, port))
        .await
        .map_err(|error| format!("HTTP host lookup failed: {error}"))?
        .collect();
    if addresses.is_empty()
        || addresses
            .iter()
            .any(|address| !is_local_address(address.ip()))
    {
        return Err("plain HTTP is limited to loopback and private-network addresses".to_owned());
    }

    let mut normalized = addresses.clone();
    normalized.sort();
    normalized.dedup();
    let key = format!(
        "http:{host}:{port}:{}",
        normalized
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(",")
    );
    cached_client(key, Some((host.to_owned(), normalized)))
}

fn cached_client(key: String, pinned: Option<(String, Vec<SocketAddr>)>) -> Result<Client, String> {
    if let Some(client) = client_map()
        .lock()
        .map_err(|_| "HTTP client cache is unavailable".to_owned())?
        .get(&key)
        .cloned()
    {
        return Ok(client);
    }

    let mut builder = Client::builder()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(15))
        .pool_max_idle_per_host(6)
        .pool_idle_timeout(Duration::from_secs(90));

    if let Some((host, addresses)) = pinned {
        // Private-network HTTP must never leak through a configured system proxy.
        builder = builder.no_proxy().resolve_to_addrs(&host, &addresses);
    }

    let client = builder
        .build()
        .map_err(|error| format!("HTTP client initialization failed: {error}"))?;
    let mut clients = client_map()
        .lock()
        .map_err(|_| "HTTP client cache is unavailable".to_owned())?;
    if clients.len() >= MAX_CACHED_CLIENTS {
        clients.clear();
    }
    Ok(clients.entry(key).or_insert_with(|| client.clone()).clone())
}

fn register_request(id: &str) -> bool {
    if id.is_empty()
        || id.len() > 128
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b':' | b'-'))
    {
        return false;
    }
    let Ok(mut tokens) = token_map().lock() else {
        return false;
    };
    if tokens.contains_key(id) {
        return false;
    }
    tokens.insert(
        id.to_owned(),
        Arc::new(RequestState {
            cancellation: CancellationToken::new(),
        }),
    );
    true
}

fn cancel_request(id: &str) {
    if let Ok(mut tokens) = token_map().lock() {
        if let Some(state) = tokens.remove(id) {
            state.cancellation.cancel();
        }
    }
}

fn cancel_all_requests() {
    if let Ok(mut tokens) = token_map().lock() {
        for (_, state) in tokens.drain() {
            state.cancellation.cancel();
        }
    }
}

struct RequestGuard {
    id: String,
    state: Arc<RequestState>,
}

impl Drop for RequestGuard {
    fn drop(&mut self) {
        if let Ok(mut tokens) = token_map().lock() {
            let owns_current = tokens
                .get(&self.id)
                .is_some_and(|current| Arc::ptr_eq(current, &self.state));
            if owns_current {
                tokens.remove(&self.id);
            }
        }
    }
}

fn parse_headers(raw: &str) -> Result<Vec<(HeaderName, HeaderValue)>, String> {
    if raw.len() > 64 * 1024 {
        return Err("request headers exceed the configured size limit".to_owned());
    }
    let value: Value =
        serde_json::from_str(raw).map_err(|_| "request headers are not valid JSON".to_owned())?;
    let object = value
        .as_object()
        .ok_or_else(|| "request headers must be an object".to_owned())?;
    if object.len() > 64 {
        return Err("request contains too many headers".to_owned());
    }

    let mut headers = Vec::with_capacity(object.len());
    for (name, value) in object {
        let lower = name.to_ascii_lowercase();
        if matches!(
            lower.as_str(),
            "host"
                | "connection"
                | "transfer-encoding"
                | "content-length"
                | "proxy-authorization"
                | "proxy-connection"
        ) {
            continue;
        }
        let text = value
            .as_str()
            .ok_or_else(|| format!("header {name} must be a string"))?;
        let header_name = HeaderName::from_bytes(name.as_bytes())
            .map_err(|_| format!("invalid header name: {name}"))?;
        let header_value =
            HeaderValue::from_str(text).map_err(|_| format!("invalid value for header: {name}"))?;
        headers.push((header_name, header_value));
    }
    Ok(headers)
}

#[cfg(target_os = "android")]
fn notify_response(vm: &JavaVM, sink: &GlobalRef, status: i32) -> Result<(), String> {
    vm.attach_current_thread(|env| {
        env.with_local_frame(4, |env| {
            env.call_method(sink.as_obj(), "onResponse", "(I)V", &[JValue::Int(status)])?;
            Ok::<(), jni::errors::Error>(())
        })
    })
    .map_err(|error| error.to_string())
}

#[cfg(target_os = "android")]
fn notify_chunk(vm: &JavaVM, sink: &GlobalRef, bytes: &[u8]) -> Result<(), String> {
    vm.attach_current_thread(|env| {
        env.with_local_frame(4, |env| {
            let byte_array = env.byte_array_from_slice(bytes)?;
            let byte_object = JObject::from(byte_array);
            env.call_method(
                sink.as_obj(),
                "onChunk",
                "([B)V",
                &[JValue::Object(&byte_object)],
            )?;
            Ok::<(), jni::errors::Error>(())
        })
    })
    .map_err(|error| error.to_string())
}

#[cfg(target_os = "android")]
async fn perform_request(
    url: String,
    method: String,
    headers_json: String,
    body: Vec<u8>,
    max_bytes: u64,
    timeout_ms: u64,
    token: CancellationToken,
    vm: Arc<JavaVM>,
    sink: GlobalRef,
) -> Result<(), String> {
    const MAX_REQUEST_BYTES: usize = 8 * 1024 * 1024;
    if body.len() > MAX_REQUEST_BYTES {
        return Err("request body exceeds the configured size limit".to_owned());
    }

    if url.len() > 8 * 1024 {
        return Err("request URL exceeds the configured size limit".to_owned());
    }
    let parsed = Url::parse(&url).map_err(|_| "request URL is invalid".to_owned())?;
    let client = tokio::select! {
        _ = token.cancelled() => return Err("cancelled".to_owned()),
        result = client_for(&parsed) => result?,
    };
    let method = match method.as_str() {
        "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS" => {
            Method::from_bytes(method.as_bytes())
                .map_err(|_| "HTTP method is invalid".to_owned())?
        }
        _ => return Err("HTTP method is not allowed".to_owned()),
    };
    let headers = parse_headers(&headers_json)?;

    let mut request = client.request(method, parsed);
    for (name, value) in headers {
        request = request.header(name, value);
    }
    if !body.is_empty() {
        request = request.body(body);
    }
    request = request.timeout(Duration::from_millis(timeout_ms.clamp(1_000, 240_000)));

    let response = tokio::select! {
        _ = token.cancelled() => return Err("cancelled".to_owned()),
        result = request.send() => result.map_err(|error| error.to_string())?,
    };

    if response
        .content_length()
        .is_some_and(|length| length > max_bytes)
    {
        return Err("response exceeds the configured size limit".to_owned());
    }

    let status = response.status().as_u16() as i32;
    notify_response(&vm, &sink, status)?;

    let mut stream = response.bytes_stream();
    let mut received = 0u64;
    loop {
        let next = tokio::select! {
            _ = token.cancelled() => return Err("cancelled".to_owned()),
            item = stream.next() => item,
        };
        let Some(next) = next else { break };
        let chunk = next.map_err(|error| error.to_string())?;
        received = received.saturating_add(chunk.len() as u64);
        if received > max_bytes {
            return Err("response exceeds the configured size limit".to_owned());
        }

        for part in chunk.chunks(MAX_CHUNK_BYTES) {
            if token.is_cancelled() {
                return Err("cancelled".to_owned());
            }
            notify_chunk(&vm, &sink, part)?;
        }
    }
    Ok(())
}

#[cfg(target_os = "android")]
mod android_jni {
    use super::*;
    use jni::{
        errors::ThrowRuntimeExAndDefault,
        jni_mangle,
        objects::{JByteArray, JObject, JString},
        sys::jboolean,
        EnvUnowned,
    };

    #[jni_mangle("app.nino.RustHttpTransport")]
    pub extern "system" fn native_init<'local>(
        mut unowned_env: EnvUnowned<'local>,
        _this: JObject<'local>,
        context: JObject<'local>,
    ) -> jboolean {
        let initialized = unowned_env.with_env(|env| {
            let vm = env.get_java_vm()?;
            rustls_platform_verifier::android::init_with_env(env, context)?;
            JAVA_VM.get_or_init(|| Arc::new(vm));
            Ok::<(), jni::errors::Error>(())
        });
        match initialized {
            Ok(Ok(())) => {
                READY.store(true, Ordering::Release);
                1
            }
            _ => 0,
        }
    }

    #[jni_mangle("app.nino.RustHttpTransport")]
    pub extern "system" fn native_register<'local>(
        mut unowned_env: EnvUnowned<'local>,
        _this: JObject<'local>,
        request_id: JString<'local>,
    ) -> jboolean {
        unowned_env
            .with_env(|env| {
                let id = env.get_string(&request_id)?.to_string_lossy().into_owned();
                Ok::<jboolean, jni::errors::Error>(if register_request(&id) { 1 } else { 0 })
            })
            .resolve::<ThrowRuntimeExAndDefault>()
    }

    #[jni_mangle("app.nino.RustHttpTransport")]
    pub extern "system" fn native_cancel<'local>(
        mut unowned_env: EnvUnowned<'local>,
        _this: JObject<'local>,
        request_id: JString<'local>,
    ) {
        let _ = unowned_env.with_env(|env| {
            let id = env.get_string(&request_id)?.to_string_lossy().into_owned();
            cancel_request(&id);
            Ok::<(), jni::errors::Error>(())
        });
    }

    #[jni_mangle("app.nino.RustHttpTransport")]
    pub extern "system" fn native_cancel_all<'local>(
        _unowned_env: EnvUnowned<'local>,
        _this: JObject<'local>,
    ) {
        cancel_all_requests();
    }

    #[jni_mangle("app.nino.RustHttpTransport")]
    pub extern "system" fn native_request<'local>(
        mut unowned_env: EnvUnowned<'local>,
        _this: JObject<'local>,
        request_id: JString<'local>,
        url: JString<'local>,
        method: JString<'local>,
        headers_json: JString<'local>,
        body: JByteArray<'local>,
        max_bytes: jni::sys::jlong,
        timeout_ms: jni::sys::jlong,
        sink: JObject<'local>,
    ) -> JString<'local> {
        unowned_env
            .with_env(|env| {
                let id = env.get_string(&request_id)?.to_string_lossy().into_owned();
                let url = env.get_string(&url)?.to_string_lossy().into_owned();
                let method = env.get_string(&method)?.to_string_lossy().into_owned();
                let headers_json = env
                    .get_string(&headers_json)?
                    .to_string_lossy()
                    .into_owned();
                let body = env.convert_byte_array(&body)?;
                if body.len() > 8 * 1024 * 1024 {
                    return env.new_string("request body exceeds the configured size limit");
                }
                if !READY.load(Ordering::Acquire) {
                    return env.new_string("Rust HTTP is not initialized");
                }
                let Some(vm) = JAVA_VM.get().cloned() else {
                    return env.new_string("Rust HTTP JVM is not initialized");
                };
                let sink = env.new_global_ref(&sink)?;
                let state = token_map()
                    .lock()
                    .ok()
                    .and_then(|tokens| tokens.get(&id).cloned());
                let Some(state) = state else {
                    return env.new_string("cancelled");
                };
                let _guard = RequestGuard {
                    id: id.clone(),
                    state: state.clone(),
                };
                let token = state.cancellation.clone();
                let max_bytes = if max_bytes <= 0 {
                    DEFAULT_MAX_RESPONSE_BYTES
                } else {
                    (max_bytes as u64).min(DEFAULT_MAX_RESPONSE_BYTES)
                };
                let timeout_ms = if timeout_ms <= 0 {
                    DEFAULT_TIMEOUT_MS
                } else {
                    timeout_ms as u64
                };
                let result = runtime().and_then(|rt| {
                    rt.block_on(async move {
                        tokio::spawn(perform_request(
                            url,
                            method,
                            headers_json,
                            body,
                            max_bytes,
                            timeout_ms,
                            token,
                            vm,
                            sink,
                        ))
                        .await
                        .map_err(|error| format!("Rust HTTP task failed: {error}"))?
                    })
                });
                env.new_string(result.err().unwrap_or_default())
            })
            .resolve::<ThrowRuntimeExAndDefault>()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_only_local_plain_http_addresses() {
        assert!(is_local_address("127.0.0.1".parse().unwrap()));
        assert!(is_local_address("192.168.1.20".parse().unwrap()));
        assert!(is_local_address("10.2.3.4".parse().unwrap()));
        assert!(is_local_address("169.254.2.9".parse().unwrap()));
        assert!(is_local_address("fd00::1".parse().unwrap()));
        assert!(is_local_address("fe80::1".parse().unwrap()));
        assert!(!is_local_address("8.8.8.8".parse().unwrap()));
        assert!(!is_local_address("2606:4700:4700::1111".parse().unwrap()));
    }

    #[test]
    fn accepts_only_http_or_https_url_schemes_without_userinfo() {
        let https = Url::parse("https://example.com/v1/chat").unwrap();
        assert!(validate_url(&https).is_ok());
        let credentials = Url::parse("https://user:secret@example.com/").unwrap();
        assert!(validate_url(&credentials).is_err());
        let ftp = Url::parse("ftp://example.com/file").unwrap();
        assert!(validate_url(&ftp).is_err());
    }

    #[test]
    fn request_ids_are_bounded_ascii_routing_keys() {
        assert!(register_request("bridge.1"));
        assert!(!register_request("bridge.1"));
        assert!(!register_request("bad id"));
        cancel_request("bridge.1");
    }

    #[test]
    fn stale_request_guard_cannot_remove_a_replacement_request() {
        assert!(register_request("bridge.reused"));
        let first_state = token_map()
            .lock()
            .unwrap()
            .get("bridge.reused")
            .unwrap()
            .clone();
        let first_guard = RequestGuard {
            id: "bridge.reused".to_owned(),
            state: first_state,
        };

        cancel_request("bridge.reused");
        assert!(register_request("bridge.reused"));
        let replacement = token_map()
            .lock()
            .unwrap()
            .get("bridge.reused")
            .unwrap()
            .clone();

        drop(first_guard);
        let current = token_map()
            .lock()
            .unwrap()
            .get("bridge.reused")
            .unwrap()
            .clone();
        assert!(Arc::ptr_eq(&current, &replacement));
        cancel_request("bridge.reused");
    }
}
