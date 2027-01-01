import { defineConfig } from '@playwright/test';

// The game needs two processes: the static page and the Rust room server.
// Both are started here unless they are already running locally.
export default defineConfig({
  testDir: './tests',
  // Generous, because a machine with no graphics card draws the cave in software.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'python3 -m http.server 3000 --bind 127.0.0.1',
      port: 3000,
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'bash -c \'export PATH="$HOME/.cargo/bin:$PATH"; if [ ! -x ./target/debug/fatebinder-server ]; then (cd server && cargo build --quiet); fi; exec ./target/debug/fatebinder-server\'',
      port: 4000,
      reuseExistingServer: true,
      timeout: 240_000,
    },
  ],
});
