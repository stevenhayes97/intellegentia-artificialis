#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(3000);
    // `::` takes IPv4 and IPv6 (Railway's private network can be IPv6 only), as Node's default does;
    // fall back to IPv4 where the host has no IPv6.
    let listener = match tokio::net::TcpListener::bind(("::", port)).await {
        Ok(listener) => listener,
        Err(_) => tokio::net::TcpListener::bind(("0.0.0.0", port)).await.expect("bind port"),
    };
    println!("api-rs listening on http://localhost:{port}");
    // Build the inflected-form index now, as the TypeScript server does, so the first search does not wait for it.
    std::thread::spawn(api_rs::dictionary::form_index::warm_form_index);
    axum::serve(listener, api_rs::server::app().into_make_service_with_connect_info::<std::net::SocketAddr>())
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
        .expect("server");
}
