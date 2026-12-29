import { spawn } from 'node:child_process';

/**
 * Arranca en paralelo el catálogo público (Vite :5173) y el panel/backend privado (:4000).
 */
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const backend = spawn(process.execPath, ['server/index.js'], {
  stdio: 'inherit',
});

const frontend = spawn(npmCmd, ['run', 'dev'], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
