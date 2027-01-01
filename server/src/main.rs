// Entry point: start logging, then the game server.
use anyhow::Result;

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt::init();
    fatebinder_server::server::run().await
}
