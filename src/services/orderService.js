/**
 * =============================================================================
 * LÓGICA DE PEDIDO Y GENERACIÓN DE NOTAS — UCQV
 * =============================================================================
 * Calcula subtotales de productos (sin cobros, sin envío automático y sin
 * pasarelas de pago), construye o actualiza notas formales con folio y persiste
 * el borrador y las notas recientes en el navegador.
 */

import { CONTACT_CONFIG } from '../config/contact.js';
import { ORDER_STATUS_KEYS, getOrderStatusInfo } from '../data/orderStatuses.js';
import { generateNextFolio } from './folioService.js';

const DRAFT_STORAGE_KEY = 'ucqv_order_draft_v1';
const GENERATED_ORDERS_KEY = 'ucqv_generated_orders_v1';

function getApiBaseUrl() {
  try {
    if (import.meta && import.meta.env && import.meta.env.VITE_API_URL) {
      return String(import.meta.env.VITE_API_URL).replace(/\/$/, '');
    }
  } catch {
    // Ejecución fuera de Vite (ej. pruebas en Node)
  }
  return '';
}

export function formatCurrency(amount) {
  const numeric = Number(amount) || 0;
  return `${CONTACT_CONFIG.currencySymbol}${numeric.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatOrderDate(isoDate) {
  const date = isoDate ? new Date(isoDate) : new Date();
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatRequestedDate(ymdDate) {
  const str = String(ymdDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
  const [year, month, day] = str.split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

export function calculateOrderTotals(items) {
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  return {
    totalQuantity,
    subtotal,
    shipping: null, // Siempre por confirmar personalmente por UCQV
    finalTotal: null, // Siempre por confirmar personalmente por UCQV
  };
}

export function normalizeInstagramHandle(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

/**
 * Validación de datos de contacto del cliente.
 * Valida formato de correo electrónico, teléfono (10 dígitos o con lada) y usuario de Instagram.
 */
export function validateCustomerData(customer) {
  const errors = {};

  const name = (customer.name || '').trim();
  const email = (customer.email || '').trim();
  const phone = (customer.phone || '').trim();
  const instagram = (customer.instagram || '').trim();
  const city = (customer.city || '').trim();

  if (!name) {
    errors.name = 'Por favor escribe tu nombre para identificar tu nota.';
  } else if (name.length < 2) {
    errors.name = 'Escribe al menos 2 letras para tu nombre.';
  }

  // Validación estricta de teléfono (solo dígitos, espacios, +, -, paréntesis; 10 a 13 dígitos)
  if (!phone) {
    errors.phone = 'Ingresa un número de teléfono para poder contactarte.';
  } else if (/[a-zA-Z]/.test(phone) || !/^[+\d\s().-]+$/.test(phone)) {
    errors.phone = 'El teléfono solo debe contener números (sin letras ni símbolos inválidos).';
  } else {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      errors.phone = 'Ingresa un número válido de 10 dígitos (puedes incluir lada del país).';
    }
  }

  // Validación de correo electrónico
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!email) {
    errors.email = 'Ingresa tu correo electrónico de contacto.';
  } else if (!emailRegex.test(email)) {
    errors.email = 'Ingresa un correo electrónico válido (ejemplo: nombre@correo.com).';
  }

  // Validación de usuario de Instagram (si el cliente lo escribe)
  if (instagram) {
    const cleanIg = instagram.replace(/^@/, '');
    if (/\s/.test(cleanIg) || !/^[a-zA-Z0-9._]{1,30}$/.test(cleanIg)) {
      errors.instagram = 'Escribe un usuario de Instagram válido (sin espacios, ej. @tuusuario).';
    }
  }

  if (!city) {
    errors.city = 'Indica tu ciudad o estado para poder cotizar el envío después.';
  } else if (city.length < 3) {
    errors.city = 'Escribe el nombre completo de tu ciudad o estado.';
  }

  return errors;
}

/**
 * Construye una nueva nota de pedido con folio automático, o actualiza una nota
 * existente conservando exactamente su folio si se recibe `existingFolio`.
 * Intenta sincronizar primero con el backend privado (guardando el pedido en el
 * dashboard y disparando el aviso del bot de Telegram); si el backend no está
 * disponible, opera en modo local sin interrumpir la experiencia de la clienta.
 */
export async function createOrderNote({ items, customer, existingFolio = null }) {
  const normalizedItems = items.map((item) => ({
    id: item.id,
    lineKey: item.lineKey || item.id,
    code: item.code,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    lineSubtotal: item.price * item.quantity,
    image: item.image,
    variantChoice: item.variantChoice || null,
    customSelection: item.customSelection || null,
    pouchChoice: item.pouchChoice || null,
  }));

  const normalizedCustomer = {
    name: (customer.name || '').trim(),
    email: (customer.email || '').trim().toLowerCase(),
    phone: (customer.phone || '').trim(),
    instagram: normalizeInstagramHandle(customer.instagram),
    city: (customer.city || '').trim(),
    requestedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(customer.requestedDate || '').trim())
      ? String(customer.requestedDate).trim()
      : '',
    customization: (customer.customization || '').trim(),
    notes: (customer.notes || '').trim(),
  };

  // 1. Intentar registrar/actualizar en el backend privado (dashboard + bot de Telegram)
  if (typeof fetch === 'function') {
    try {
      const apiBase = getApiBaseUrl();
      const endpoint = existingFolio
        ? `${apiBase}/api/orders/${encodeURIComponent(existingFolio)}`
        : `${apiBase}/api/orders`;
      const method = existingFolio ? 'PUT' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: normalizedItems,
          customer: normalizedCustomer,
          existingFolio,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data && data.order) {
          saveGeneratedOrder(data.order);
          return data.order;
        }
      }
    } catch {
      // Si el backend no está encendido, continúa con modo local sin romper el flujo
    }
  }

  // 2. Respaldo local (generación de folio en el dispositivo)
  const folio = existingFolio || (await generateNextFolio());
  const nowIso = new Date().toISOString();
  const { subtotal, totalQuantity } = calculateOrderTotals(items);

  const orderNote = {
    folio,
    createdAt: nowIso,
    updatedAt: existingFolio ? nowIso : null,
    formattedDate: formatOrderDate(nowIso),
    status: ORDER_STATUS_KEYS.GENERATED,
    items: normalizedItems,
    totalQuantity,
    subtotal,
    shippingStatus: 'Por confirmar',
    finalTotalStatus: 'Por confirmar',
    customer: normalizedCustomer,
  };

  saveGeneratedOrder(orderNote);
  return orderNote;
}

export function loadDraftItems() {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDraftItems(items) {
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignorar silenciosamente si el almacenamiento está restringido
  }
}

export function loadGeneratedOrders() {
  try {
    const raw = window.localStorage.getItem(GENERATED_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function normalizeFolioQuery(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^\d+$/.test(cleaned)) {
    return `UCQV-${cleaned.padStart(3, '0')}`;
  }
  const match = cleaned.match(/^UCQV-?(\d+)$/);
  if (match) {
    return `UCQV-${match[1].padStart(3, '0')}`;
  }
  return cleaned;
}

/**
 * Consulta pública del estado de un pedido por folio (sin inicio de sesión).
 * Primero consulta al backend en vivo; si está sin conexión, busca en las notas
 * guardadas localmente en el dispositivo de la clienta.
 */
export async function trackOrderByFolio(rawFolio) {
  const folio = normalizeFolioQuery(rawFolio);
  if (!folio) {
    return { ok: false, error: 'Escribe tu número de folio (ejemplo: UCQV-001).' };
  }

  if (typeof fetch === 'function') {
    try {
      const apiBase = getApiBaseUrl();
      const res = await fetch(
        `${apiBase}/api/orders/track/${encodeURIComponent(folio)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        if (data && data.tracking) {
          return { ok: true, tracking: data.tracking, source: 'live' };
        }
      }
      if (res.status === 404) {
        const errData = await res.json().catch(() => ({}));
        // Antes de devolver 404, verificar si solo existe localmente en este dispositivo
        const localMatch = findLocalTrackingFallback(folio);
        if (localMatch) {
          return { ok: true, tracking: localMatch, source: 'local' };
        }
        return {
          ok: false,
          error:
            errData.error ||
            'No encontramos un pedido con ese folio. Revisa que esté escrito correctamente (ej. UCQV-001).',
        };
      }
    } catch {
      // Continuar con respaldo local
    }
  }

  const localMatch = findLocalTrackingFallback(folio);
  if (localMatch) {
    return { ok: true, tracking: localMatch, source: 'local' };
  }

  return {
    ok: false,
    error:
      'No encontramos ese folio en este momento. Verifica el número o consúltanos por Instagram.',
  };
}

function findLocalTrackingFallback(folio) {
  const localOrders = loadGeneratedOrders();
  const match = localOrders.find(
    (entry) => String(entry.folio || '').toUpperCase() === folio
  );
  if (!match) return null;

  const statusInfo = getOrderStatusInfo(match.status);
  const firstName =
    String(match.customer?.name || '')
      .trim()
      .split(/\s+/)[0] || '';

  return {
    folio: match.folio,
    createdDate: match.formattedDate,
    customerFirstName: firstName,
    statusKey: match.status,
    statusLabel: statusInfo.label,
    statusDescription: statusInfo.description,
    calendarGroup: statusInfo.calendarGroup || 'unconfirmed',
    items: (match.items || []).map((item) => ({
      name: item.name,
      quantity: item.quantity,
      lineSubtotal: item.lineSubtotal,
    })),
    totalQuantity: match.totalQuantity,
    subtotal: match.subtotal,
    shippingCost: null,
    finalTotal: null,
    requestedDate: match.customer?.requestedDate || '',
    deliveryDate: '',
    deliveryTime: '',
    deliveryMethodLabel: 'Por confirmar',
    hasCustomization: Boolean(match.customer?.customization),
    updatedAt: match.updatedAt || match.createdAt,
  };
}

export function saveGeneratedOrder(orderNote) {
  try {
    const existing = loadGeneratedOrders();
    const withoutSameFolio = existing.filter(
      (entry) => entry.folio !== orderNote.folio
    );
    const updated = [orderNote, ...withoutSameFolio].slice(0, 15);
    window.localStorage.setItem(GENERATED_ORDERS_KEY, JSON.stringify(updated));
  } catch {
    // Ignorar silenciosamente si el almacenamiento está restringido
  }
}
