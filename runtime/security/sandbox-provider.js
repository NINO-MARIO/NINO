'use strict';

// Portable local Docker adapter. Commands run inside a disposable container;
// the host process only invokes Docker with an argv array (never a host shell).
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const DEFAULTS = Object.freeze({
  image: 'node:22-bookworm-slim',
  timeoutMs: 30000,
  memory: '512m',
  cpus: 1,
  pidsLimit: 128,
  outputLimitBytes: 65536,
});

function validateCommand(command) {
  if (!command || typeof command !== 'object' || Array.isArray(command)) throw new Error('command must be an object');
  const keys = Object.keys(command);
  const structured = typeof command.executable === 'string' && Array.isArray(command.argv);
  const shell = typeof command.shell === 'string';
  if (keys.some(key => !['executable', 'argv', 'shell'].includes(key)) || structured === shell) {
    throw new Error('provide exactly one of executable+argv or explicit shell script');
  }
  if (structured) {
    if (!/^[A-Za-z0-9_./+-]{1,200}$/.test(command.executable) ||
        command.argv.length > 128 ||
        command.argv.some(arg => typeof arg !== 'string' || arg.length > 4096 || arg.includes('\0'))) {
      throw new Error('invalid executable or argv');
    }
    return [command.executable, ...command.argv];
  }
  if (command.shell.length < 1 || command.shell.length > 16384 || command.shell.includes('\0')) {
    throw new Error('shell script is empty or too large');
  }
  // Shell compatibility is explicitly requested and stays inside the container.
  return ['/bin/sh', '-lc', command.shell];
}

function resolveWorkspace(workspaceRoot, workspacePath) {
  if (typeof workspaceRoot !== 'string' || !path.isAbsolute(workspaceRoot) ||
      typeof workspacePath !== 'string' || !path.isAbsolute(workspacePath)) {
    throw new Error('absolute configured workspaceRoot and task workspacePath are required');
  }
  const root = fs.realpathSync(workspaceRoot);
  const rootStat = fs.statSync(root);
  if (!rootStat.isDirectory()) throw new Error('configured workspaceRoot must be a directory');
  const stat = fs.lstatSync(workspacePath);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('workspace must be a real directory, not a symlink');
  const workspace = fs.realpathSync(workspacePath);
  const relative = path.relative(root, workspace);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('workspace must be a child directory inside the configured workspaceRoot');
  }
  if (workspace.includes(',')) throw new Error('workspace path cannot contain a comma for Docker mount syntax');
  return workspace;
}

function dockerRunArgs(options, workspace, command, name) {
  const args = [
    'run', '--rm', '--name', name,
    '--pull=never',
    '--network=none',
    '--read-only',
    '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,size=64m',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges:true',
    '--pids-limit', String(options.pidsLimit),
    '--memory', options.memory,
    '--memory-swap', options.memory,
    '--cpus', String(options.cpus),
    '--user', '1000:1000',
    '--workdir', '/workspace',
    '--mount', 'type=bind,src=' + workspace + ',dst=/workspace,rw',
    '--env', 'HOME=/tmp',
    '--env', 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    options.image,
  ];
  return args.concat(command);
}

function createDockerSandboxProvider(options = {}) {
  const config = Object.assign({}, DEFAULTS, options);
  const spawnProcess = options.spawn || spawn;
  const allowedImages = new Set(options.allowedImages || [DEFAULTS.image]);
  if (typeof config.workspaceRoot !== 'string' || !path.isAbsolute(config.workspaceRoot)) {
    throw new Error('an absolute task workspaceRoot is required');
  }
  if (!allowedImages.has(config.image)) throw new Error('sandbox image is not in the configured image allowlist');
  if (!Number.isInteger(config.timeoutMs) || config.timeoutMs < 100 || config.timeoutMs > 600000 ||
      !Number.isInteger(config.outputLimitBytes) || config.outputLimitBytes < 1024 ||
      config.outputLimitBytes > 1048576 || !Number.isInteger(config.pidsLimit) ||
      config.pidsLimit < 16 || config.pidsLimit > 1024) {
    throw new Error('sandbox resource configuration is invalid');
  }
  if (!/^[1-9][0-9]*(?:m|g)$/.test(config.memory) ||
      !(typeof config.cpus === 'number' && config.cpus > 0 && config.cpus <= 4)) {
    throw new Error('sandbox memory or CPU limit is invalid');
  }

  async function execute(request) {
    if (!request || typeof request !== 'object' || Object.keys(request).some(k => !['command', 'workspacePath', 'timeoutMs', 'signal'].includes(k))) {
      throw new Error('sandbox request contains unsupported fields');
    }
    const command = validateCommand(request.command);
    if (typeof request.workspacePath !== 'string' || !path.isAbsolute(request.workspacePath)) {
      throw new Error('an absolute task workspace path is required');
    }
    const workspace = resolveWorkspace(config.workspaceRoot, request.workspacePath);
    const signal = request.signal;
    if (signal !== undefined && (!signal || typeof signal.addEventListener !== 'function' || typeof signal.aborted !== 'boolean')) {
      throw new Error('signal must be an AbortSignal');
    }
    if (signal && signal.aborted) throw new Error('sandbox task was cancelled before start');
    const timeoutMs = request.timeoutMs === undefined ? config.timeoutMs : request.timeoutMs;
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > config.timeoutMs) {
      throw new Error('task timeout exceeds configured sandbox bounds');
    }
    const name = 'nino-task-' + crypto.randomUUID().replace(/-/g, '').slice(0, 24);
    const args = dockerRunArgs(config, workspace, command, name);
    const startedAt = Date.now();
    const stdout = [], stderr = [];
    let outputBytes = 0, truncated = false, settled = false, timedOut = false, cancelled = false;
    let child, timer, forceTimer, onAbort = () => {};
    const result = await new Promise((resolve, reject) => {
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(forceTimer);
        if (signal) signal.removeEventListener('abort', onAbort);
        if (error) reject(error); else resolve(value);
      };
      try { child = spawnProcess('docker', args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
      catch (error) { finish(error); return; }
      const collect = (target, stream) => chunk => {
        const data = Buffer.from(chunk);
        const remaining = Math.max(0, config.outputLimitBytes - outputBytes);
        if (remaining) {
          const kept = data.subarray(0, remaining);
          target.push(kept);
          outputBytes += kept.length;
        }
        if (data.length > remaining) {
          truncated = true;
          if (child && child.exitCode === null && child.signalCode === null) {
            child.kill('SIGTERM');
            forceTimer = setTimeout(() => {
              if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
            }, 1500);
            forceTimer.unref();
          }
        }
      };
      child.stdout.on('data', collect(stdout, 'stdout'));
      child.stderr.on('data', collect(stderr, 'stderr'));
      child.on('error', error => finish(error));
      const terminate = () => {
        if (child && child.exitCode === null && child.signalCode === null) {
          child.kill('SIGTERM');
          forceTimer = setTimeout(() => {
            if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
          }, 1500);
          forceTimer.unref();
        }
      };
      onAbort = () => { cancelled = true; terminate(); };
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
        if (signal.aborted) onAbort();
      }
      child.on('close', code => finish(null, {
        exitCode: code,
        timedOut,
        cancelled,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        outputTruncated: truncated,
        durationMs: Date.now() - startedAt,
        sandbox: { backend: 'docker', network: 'none', readOnlyRoot: true, nonRoot: true },
        evidence: { containerName: name, commandDigest: crypto.createHash('sha256').update(JSON.stringify(command)).digest('hex') },
      }));
      timer = setTimeout(() => {
        timedOut = true;
        if (child && child.exitCode === null && child.signalCode === null) {
          child.kill('SIGTERM');
          forceTimer = setTimeout(() => {
            if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
          }, 1500);
          forceTimer.unref();
        }
      }, timeoutMs);
    });
    // --rm cleans up after normal exit. On client timeout/stream interruption,
    // best-effort explicit removal prevents orphaned named containers.
    if (timedOut || truncated || cancelled || result.exitCode === null) {
      await new Promise(resolve => {
        let cleanup;
        try {
          cleanup = spawnProcess('docker', ['rm', '-f', name], { shell: false, windowsHide: true, stdio: 'ignore' });
          cleanup.on('close', resolve); cleanup.on('error', resolve);
          setTimeout(resolve, 3000).unref();
        } catch (_) { resolve(); }
      });
    }
    return result;
  }

  return Object.freeze({ backend: 'docker', execute });
}

module.exports = { DEFAULTS, validateCommand, resolveWorkspace, dockerRunArgs, createDockerSandboxProvider };
