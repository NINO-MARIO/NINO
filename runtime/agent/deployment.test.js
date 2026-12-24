'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
const compose = fs.readFileSync(path.join(root, 'compose.yaml'), 'utf8');
const browserCompose = fs.readFileSync(path.join(root, 'compose.cloud-browser.yaml'), 'utf8');
const service = fs.readFileSync(path.join(root, 'nino-runtime.service'), 'utf8');
const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');

assert.match(dockerfile, /^FROM node:22-/m);
assert.match(dockerfile, /^COPY --chown=node:node runtime\/agent\/ \/app\/$/m);
assert.match(dockerfile, /^COPY --chown=node:node runtime\/security\/ \/security\/$/m);
assert.match(compose, /context:\s*\.\.\/\.\./);
assert.match(compose, /dockerfile:\s*runtime\/agent\/Dockerfile/);
assert.match(dockerfile, /^USER node$/m);
assert.match(dockerfile, /HEALTHCHECK/);
assert.match(dockerfile, /CMD \["node", "worker\.js"\]/);
assert.match(compose, /restart: unless-stopped/);
assert.match(compose, /max-size:\s*"10m"/);
assert.match(compose, /max-file:\s*"3"/);
assert.match(compose, /read_only: true/);
assert.match(compose, /cap_drop:\s*\n\s*- ALL/);
assert.match(compose, /no-new-privileges:true/);
assert.match(compose, /127\.0\.0\.1:\$\{NINO_RUNTIME_PORT/);
assert.match(compose, /nino-runtime-data:\/data/);
assert.match(compose, /NINO_RUNTIME_API_TOKEN:\s*\$\{NINO_RUNTIME_API_TOKEN:\?/);
assert.doesNotMatch(compose, /nino-browserless:/, 'default Runtime Compose file must not activate or require Browserless');

assert.match(browserCompose, /ghcr\.io\/browserless\/chromium:v2\.67\.0/);
assert.match(browserCompose, /profiles:\s*\n\s*- cloud-browser/);
assert.match(browserCompose, /nino-runtime:\s*\n\s+depends_on:\s*\n\s+nino-browserless:\s*\n\s+condition: service_healthy/);
assert.match(browserCompose, /shm_size:\s*"2gb"/);
assert.match(browserCompose, /cpus:\s*2\.0/);
assert.match(browserCompose, /mem_limit:\s*4g/);
assert.match(browserCompose, /mem_reservation:\s*2g/);
assert.match(browserCompose, /pids_limit:\s*256/);
assert.match(browserCompose, /TOKEN:\s*\$\{NINO_BROWSERLESS_TOKEN:\?/);
assert.match(browserCompose, /CONCURRENT:\s*\$\{NINO_BROWSERLESS_CONCURRENT:-1\}/);
assert.match(browserCompose, /QUEUED:\s*\$\{NINO_BROWSERLESS_QUEUED:-2\}/);
assert.match(browserCompose, /TIMEOUT:\s*\$\{NINO_BROWSERLESS_TIMEOUT_MS:-300000\}/);
assert.match(browserCompose, /HEALTH:\s*"true"/);
assert.match(browserCompose, /MAX_CPU_PERCENT:\s*"80"/);
assert.match(browserCompose, /MAX_MEMORY_PERCENT:\s*"80"/);
assert.match(browserCompose, /ENABLE_CORS:\s*"false"/);
assert.match(browserCompose, /ALLOW_GET:\s*"false"/);
assert.match(browserCompose, /ALLOW_FILE_PROTOCOL:\s*"false"/);
assert.match(browserCompose, /DEBUG:\s*"-\*"/);
assert.match(browserCompose, /pressure\?token=/);
assert.match(browserCompose, /max-size:\s*"10m"/);
assert.match(browserCompose, /max-file:\s*"3"/);
assert.doesNotMatch(browserCompose, /\n\s+ports:/, 'Browserless must not publish a host port');

assert.match(service, /^User=nino-runtime$/m);
assert.match(service, /^Restart=on-failure$/m);
assert.match(service, /^NoNewPrivileges=true$/m);
assert.match(service, /^ProtectSystem=strict$/m);
assert.match(service, /^StateDirectory=nino-runtime$/m);
assert.match(service, /^Environment=NINO_RUNTIME_HOST=127\.0\.0\.1$/m);
assert.match(envExample, /REPLACE_WITH_AT_LEAST_32_RANDOM_BYTES/);
assert.match(envExample, /^NINO_RUNTIME_BROWSERLESS_URL=$/m);
assert.match(envExample, /^NINO_BROWSERLESS_TOKEN=$/m);
assert.match(envExample, /^NINO_BROWSERLESS_CONCURRENT=1$/m);
assert.doesNotMatch(envExample, /(?:gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/);

require('node:child_process').execFileSync(process.execPath, [
  path.join(root, 'cloud-browser-provider.test.js'),
], { stdio: 'inherit' });
require('node:child_process').execFileSync(process.execPath, [
  path.join(root, 'browserless-session-broker.test.js'),
], { stdio: 'inherit' });

console.log('persistent runtime deployment hardening: regression assertions passed');
