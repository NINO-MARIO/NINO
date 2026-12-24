'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
const compose = fs.readFileSync(path.join(root, 'compose.yaml'), 'utf8');
const browserCompose = fs.readFileSync(path.join(root, 'compose.cloud-browser.yaml'), 'utf8');
const cloudCompose = compose + '\\n' + browserCompose;
const service = fs.readFileSync(path.join(root, 'nino-runtime.service'), 'utf8');
const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');

assert.match(dockerfile, /^FROM node:20-/m);
assert.match(dockerfile, /^USER node$/m);
assert.match(dockerfile, /HEALTHCHECK/);
assert.match(dockerfile, /CMD \["node", "worker\.js"\]/);
assert.match(compose, /restart: unless-stopped/);
assert.match(compose, /read_only: true/);
assert.match(compose, /cap_drop:\s*\n\s*- ALL/);
assert.match(compose, /no-new-privileges:true/);
assert.match(compose, /127\.0\.0\.1:\$\{NINO_RUNTIME_PORT/);
assert.match(compose, /nino-runtime-data:\/data/);
assert.match(compose, /NINO_RUNTIME_API_TOKEN:\s*\$\{NINO_RUNTIME_API_TOKEN:\?/);
assert.match(compose, /ghcr\.io\/browserless\/chromium:v2\.67\.0/);
assert.match(compose, /profiles:\s*\n\s*- cloud-browser/);
assert.match(compose, /shm_size:\s*"2gb"/);
assert.match(compose, /TOKEN:\s*\$\{NINO_BROWSERLESS_TOKEN:\?/);
assert.doesNotMatch(compose.slice(compose.indexOf('  nino-browserless:'), compose.indexOf('\nvolumes:')), /ports:/);
assert.match(service, /^User=nino-runtime$/m);
assert.match(service, /^Restart=on-failure$/m);
assert.match(service, /^NoNewPrivileges=true$/m);
assert.match(service, /^ProtectSystem=strict$/m);
assert.match(service, /^StateDirectory=nino-runtime$/m);
assert.match(service, /^Environment=NINO_RUNTIME_HOST=127\.0\.0\.1$/m);
assert.match(envExample, /REPLACE_WITH_AT_LEAST_32_RANDOM_BYTES/);
assert.doesNotMatch(envExample, /(?:gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/);

require('node:child_process').execFileSync(process.execPath, [
  path.join(root, 'cloud-browser-provider.test.js'),
], { stdio: 'inherit' });

console.log('persistent runtime deployment hardening: regression assertions passed');
