import { SERVER_CONFIG } from '../config/env.js';

/**
 * Persistencia en la nube con Supabase (PostgreSQL + Storage) sin dependencias
 * externas. Incluye diagnóstico explícito para nunca fallar en silencio ni
 * sobrescribir datos guardados cuando haya un error temporal de red.
 */

const cloudHealth = {
  connected: false,
  lastLoadedAt: null,
  lastSavedAt: null,
  lastError: null,
};

export function isSupabaseConfigured() {
  return Boolean(SERVER_CONFIG.supabaseUrl && SERVER_CONFIG.supabaseServiceKey);
}

export function getCloudHealth() {
  return {
    configured: isSupabaseConfigured(),
    ...cloudHealth,
  };
}

function getPostgrestHeaders(extra = {}, forceBearer = false) {
  const key = SERVER_CONFIG.supabaseServiceKey;
  const headers = {
    apikey: key,
    ...extra,
  };
  if (forceBearer || !key.startsWith('sb_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function getStorageHeaders(extra = {}) {
  const key = SERVER_CONFIG.supabaseServiceKey;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...extra,
  };
}

async function fetchPostgrest(pathAndQuery, options = {}) {
  const url = `${SERVER_CONFIG.supabaseUrl}${pathAndQuery}`;
  const extraHeaders = options.headers || {};

  let res = await fetch(url, {
    ...options,
    headers: getPostgrestHeaders(extraHeaders, false),
  });

  // Si devuelve 401 con clave moderna/legacy, reintentar una vez con Authorization: Bearer
  if (res.status === 401 && SERVER_CONFIG.supabaseServiceKey.startsWith('sb_')) {
    res = await fetch(url, {
      ...options,
      headers: getPostgrestHeaders(extraHeaders, true),
    });
  }

  return res;
}

/**
 * Devuelve { ok, found, payload, status, error } para distinguir claramente
 * entre "tabla vacía (primera vez)" y "error de conexión / permisos" (en cuyo
 * caso JAMÁS sobrescribimos Supabase).
 */
export async function loadStoreFromSupabase() {
  if (!isSupabaseConfigured()) {
    return { ok: false, found: false, error: 'not_configured' };
  }

  try {
    const res = await fetchPostgrest(
      '/rest/v1/ucqv_state?id=eq.main&select=payload',
      { headers: { Accept: 'application/json' } }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const msg = `HTTP ${res.status}: ${body.slice(0, 220)}`;
      cloudHealth.connected = false;
      cloudHealth.lastError = `Error leyendo Supabase (${msg})`;
      console.error('[UCQV]', cloudHealth.lastError);
      return { ok: false, found: false, status: res.status, error: msg };
    }

    const rows = await res.json();
    cloudHealth.connected = true;
    cloudHealth.lastLoadedAt = new Date().toISOString();
    cloudHealth.lastError = null;

    if (Array.isArray(rows) && rows.length > 0 && rows[0].payload) {
      return { ok: true, found: true, payload: rows[0].payload };
    }
    return { ok: true, found: false, payload: null };
  } catch (err) {
    cloudHealth.connected = false;
    cloudHealth.lastError = `Error de red leyendo Supabase: ${err.message}`;
    console.error('[UCQV]', cloudHealth.lastError);
    return { ok: false, found: false, error: err.message };
  }
}

export async function saveStoreToSupabase(storePayload) {
  if (!isSupabaseConfigured()) {
    return { ok: true, skipped: true };
  }

  try {
    const res = await fetchPostgrest('/rest/v1/ucqv_state?on_conflict=id', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify([
        {
          id: 'main',
          payload: storePayload,
          updated_at: new Date().toISOString(),
        },
      ]),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const msg = `HTTP ${res.status}: ${txt.slice(0, 220)}`;
      cloudHealth.connected = false;
      cloudHealth.lastError = `No se pudo guardar en Supabase (${msg})`;
      console.error('[UCQV]', cloudHealth.lastError);
      return { ok: false, status: res.status, error: msg };
    }

    cloudHealth.connected = true;
    cloudHealth.lastSavedAt = new Date().toISOString();
    cloudHealth.lastError = null;
    return { ok: true };
  } catch (err) {
    cloudHealth.connected = false;
    cloudHealth.lastError = `Error de red guardando en Supabase: ${err.message}`;
    console.error('[UCQV]', cloudHealth.lastError);
    return { ok: false, error: err.message };
  }
}

export async function uploadImageToSupabase({ uniqueName, buffer, mimeType }) {
  if (!isSupabaseConfigured()) return null;
  const bucket = SERVER_CONFIG.supabaseBucket;
  const uploadUrl = `${SERVER_CONFIG.supabaseUrl}/storage/v1/object/${encodeURIComponent(
    bucket
  )}/${encodeURIComponent(uniqueName)}`;

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: getStorageHeaders({
      'Content-Type': mimeType,
      'x-upsert': 'true',
    }),
    body: buffer,
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(
      `No se pudo subir la foto a Supabase Storage (${res.status}): ${txt}`
    );
  }

  return `${SERVER_CONFIG.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(
    bucket
  )}/${encodeURIComponent(uniqueName)}`;
}
