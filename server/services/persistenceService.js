import { SERVER_CONFIG } from '../config/env.js';

/**
 * Persistencia opcional en la nube con Supabase (PostgreSQL + Storage) sin
 * dependencias externas. Cuando SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY están
 * configurados en Render/Railway, todos los pedidos, productos, precios, stock,
 * fechas de calendario y fotografías sobreviven reinicios 24/7 gratis.
 */

export function isSupabaseConfigured() {
  return Boolean(SERVER_CONFIG.supabaseUrl && SERVER_CONFIG.supabaseServiceKey);
}

function getSupabaseHeaders(extra = {}) {
  const key = SERVER_CONFIG.supabaseServiceKey;
  const headers = {
    apikey: key,
    ...extra,
  };
  // Las claves modernas sb_secret_... solo usan el header `apikey`;
  // las claves JWT legacy (eyJ...) requieren también Authorization: Bearer.
  if (!key.startsWith('sb_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function loadStoreFromSupabase() {
  if (!isSupabaseConfigured()) return null;
  try {
    const res = await fetch(
      `${SERVER_CONFIG.supabaseUrl}/rest/v1/ucqv_state?id=eq.main&select=payload`,
      {
        headers: getSupabaseHeaders({ Accept: 'application/json' }),
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0 && rows[0].payload) {
      return rows[0].payload;
    }
    return null;
  } catch (err) {
    console.warn('[UCQV] No se pudo leer estado desde Supabase:', err.message);
    return null;
  }
}

export async function saveStoreToSupabase(storePayload) {
  if (!isSupabaseConfigured()) return false;
  try {
    const res = await fetch(
      `${SERVER_CONFIG.supabaseUrl}/rest/v1/ucqv_state?on_conflict=id`,
      {
        method: 'POST',
        headers: getSupabaseHeaders({
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        }),
        body: JSON.stringify([
          {
            id: 'main',
            payload: storePayload,
            updated_at: new Date().toISOString(),
          },
        ]),
      }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      console.warn('[UCQV] Error guardando estado en Supabase:', res.status, txt);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[UCQV] Error de red con Supabase:', err.message);
    return false;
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
    headers: getSupabaseHeaders({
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
