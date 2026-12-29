/**
 * =============================================================================
 * SERVICIO DE GENERACIÓN DE FOLIOS — UCQV
 * =============================================================================
 * Genera números de pedido secuenciales con el formato:
 * UCQV-001, UCQV-002, UCQV-003, ...
 *
 * Persistencia actual:
 * - Usa localStorage para mantener un consecutivo automático en el dispositivo.
 *
 * Preparado para escalar a base de datos:
 * - Si en el futuro conectas Supabase, Firebase o un backend propio, basta con
 *   reemplazar la implementación dentro de `generateNextFolio()` por una llamada
 *   a tu API o secuencia de base de datos, manteniendo exactamente la misma firma.
 */

const FOLIO_STORAGE_KEY = 'ucqv_folio_counter_v1';
const FOLIO_PREFIX = 'UCQV';
const FOLIO_PADDING = 3;

export function formatFolioNumber(sequenceNumber) {
  const padded = String(sequenceNumber).padStart(FOLIO_PADDING, '0');
  return `${FOLIO_PREFIX}-${padded}`;
}

export function getLastFolioSequence() {
  try {
    const raw = window.localStorage.getItem(FOLIO_STORAGE_KEY);
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function peekNextFolio() {
  return formatFolioNumber(getLastFolioSequence() + 1);
}

/**
 * Incrementa y persiste el consecutivo local y devuelve el nuevo folio.
 * Diseño asíncrono preparado para conectarse sin cambios a una base de datos.
 */
export async function generateNextFolio() {
  const nextSequence = getLastFolioSequence() + 1;
  try {
    window.localStorage.setItem(FOLIO_STORAGE_KEY, String(nextSequence));
  } catch {
    // Si localStorage no está disponible (modo privado estricto), aún devolvemos un folio válido.
  }
  return formatFolioNumber(nextSequence);
}
