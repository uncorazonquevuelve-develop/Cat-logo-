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

function normalizeAdminPath(rawPath, isProduction) {
  const fallback = isProduction ? '' : '/admin';
  const value = String(rawPath || fallback).trim();
  if (!value) return '';
  const withSlash = value.startsWith('/') ? value : `/${value}`;
  return withSlash.replace(/\/+$/, '');
}

const isProduction = process.env.NODE_ENV === 'production';
const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
const adminSecretPath = normalizeAdminPath(
  process.env.ADMIN_SECRET_PATH,
  isProduction
);

// En producción, el panel privado SOLO se habilita si:
// 1) Tiene una ruta secreta personalizada distinta de "/admin", Y
// 2) Tiene una contraseña ADMIN_PASSWORD configurada.
// Así "/admin" SIEMPRE devuelve 404 en internet.
const enableAdminPanel = isProduction
  ? Boolean(adminSecretPath && adminSecretPath !== '/admin' && adminPassword)
  : process.env.ENABLE_ADMIN_PANEL !== 'false';

function normalizeSupabaseOrigin(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  try {
    return new URL(value).origin;
  } catch {
    return value.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '');
  }
}

export const SERVER_CONFIG = {
  port:
    Number.parseInt(process.env.PORT || process.env.ADMIN_PORT || '4000', 10) ||
    4000,
  host: (
    process.env.ADMIN_HOST || (isProduction ? '0.0.0.0' : '127.0.0.1')
  ).trim(),
  isProduction,
  adminPath: adminSecretPath || '/admin',
  enableAdminPanel,
  adminPassword,
  telegramTokenFromEnv: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
  telegramChatIdFromEnv: (process.env.TELEGRAM_CHAT_ID || '').trim(),
  supabaseUrl: normalizeSupabaseOrigin(process.env.SUPABASE_URL),
  supabaseServiceKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  supabaseBucket: (process.env.SUPABASE_MEDIA_BUCKET || 'ucqv-media').trim(),
  publicCatalogUrl: (
    process.env.PUBLIC_CATALOG_URL ||
    'https://uncorazonquevuelve-develop.github.io/Cat-logo-/'
  ).trim(),
  publicBackendUrl: (
    process.env.RENDER_EXTERNAL_URL ||
    process.env.PUBLIC_BACKEND_URL ||
    (isProduction ? 'https://ucqv-backend.onrender.com' : '')
  )
    .trim()
    .replace(/\/+$/, ''),
  cronSecret: (process.env.CRON_SECRET || '').trim(),
  timeZone: (process.env.UCQV_TIMEZONE || 'America/Mexico_City').trim(),
};
