import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '../..');

/**
 * Carga variables desde `.env` (si existe) sin depender de librerías externas.
 */
export function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

export const SERVER_CONFIG = {
  port: Number.parseInt(process.env.ADMIN_PORT || '4000', 10) || 4000,
  host: (process.env.ADMIN_HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')).trim(),
  isProduction: process.env.NODE_ENV === 'production',
  // En producción el panel /admin queda DESACTIVADO por defecto (devuelve 404)
  // para que nadie pueda abrirlo entrando a /admin en la URL pública.
  enableAdminPanel:
    process.env.NODE_ENV === 'production'
      ? process.env.ENABLE_ADMIN_PANEL === 'true' && Boolean((process.env.ADMIN_PASSWORD || '').trim())
      : process.env.ENABLE_ADMIN_PANEL !== 'false',
  adminPassword: (process.env.ADMIN_PASSWORD || '').trim(),
  telegramTokenFromEnv: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
  telegramChatIdFromEnv: (process.env.TELEGRAM_CHAT_ID || '').trim(),
};
