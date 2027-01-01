import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from '../config/env.js';
import { PRODUCTS as DEFAULT_PRODUCTS } from '../../src/data/products.js';
import { CATEGORIES as DEFAULT_CATEGORIES } from '../../src/data/categories.js';
import { BRAND_CONFIG } from '../../src/config/brand.js';
import { ORDER_STATUSES, ORDER_STATUS_KEYS } from '../../src/data/orderStatuses.js';
import { compareProductsBySalesAndCode } from '../../src/utils/productSort.js';
import {
  getCloudHealth,
  isSupabaseConfigured,
  loadStoreFromSupabase,
  saveStoreToSupabase,
} from './persistenceService.js';

let cachedCloudStore = null;
let pendingCloudWrite = Promise.resolve({ ok: true });
let lastCloudWriteResult = { ok: true };

const DATA_DIR = path.join(ROOT_DIR, 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const PUBLIC_SNAPSHOT_PATH = path.join(ROOT_DIR, 'public', 'catalog-data.json');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'public', 'assets', 'uploads');

const REVENUE_STATUSES = new Set([
  ORDER_STATUS_KEYS.PARTIALLY_PAID,
  ORDER_STATUS_KEYS.PAID,
  ORDER_STATUS_KEYS.IN_PREPARATION,
  ORDER_STATUS_KEYS.SHIPPED,
  ORDER_STATUS_KEYS.DELIVERED,
]);

const PENDING_STATUSES = new Set([
  ORDER_STATUS_KEYS.GENERATED,
  ORDER_STATUS_KEYS.RECEIVED,
  ORDER_STATUS_KEYS.AVAILABILITY_CONFIRMED,
  ORDER_STATUS_KEYS.PENDING_PAYMENT,
]);

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function buildInitialStore() {
  return {
    folioCounter: 0,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    products: DEFAULT_PRODUCTS.map((p) => ({
      stock: p.available ? 5 : 0,
      ...p,
    })),
    hero: {
      ...BRAND_CONFIG.hero,
      quietPhrase: BRAND_CONFIG.quietPhrase,
    },
    showcase: {
      triptych: [
        { productId: '', image: '', caption: '' },
        { productId: '', image: '', caption: '' },
        { productId: '', image: '', caption: '' },
      ],
      bannerTitle: 'Colección de Fe',
      bannerLeftImage: '',
      bannerRightImage: '',
    },
    about: {
      ...BRAND_CONFIG.about,
      paragraphs: [...BRAND_CONFIG.about.paragraphs],
      pillars: BRAND_CONFIG.about.pillars.map((item) => ({ ...item })),
    },
    events: {
      ...BRAND_CONFIG.events,
    },
    upcomingEvents: [],
    specialOrders: {
      ...BRAND_CONFIG.specialOrders,
      occasions: [...BRAND_CONFIG.specialOrders.occasions],
    },
    inquiries: [],
    orders: [],
    sentReminders: {},
    telegramSettings: {
      botToken: '',
      chatId: '',
      enabled: true,
    },
  };
}

export async function initStore() {
  ensureDirs();
  if (isSupabaseConfigured()) {
    const result = await loadStoreFromSupabase();
    if (result.ok && result.found && result.payload) {
      cachedCloudStore = {
        ...buildInitialStore(),
        ...result.payload,
      };
      fs.writeFileSync(STORE_PATH, JSON.stringify(cachedCloudStore, null, 2), 'utf8');
      syncPublicCatalogSnapshot(cachedCloudStore);
      return cachedCloudStore;
    }

    // SOLO inicializar Supabase si la tabla respondió HTTP 200 vacía (primera vez).
    // Si hubo error de red/permisos, JAMÁS sobrescribir Supabase con datos por defecto.
    if (result.ok && !result.found) {
      const localOrInitial = readStore();
      cachedCloudStore = localOrInitial;
      await saveStoreToSupabase(localOrInitial);
      return localOrInitial;
    }

    // Hubo error al conectar con Supabase: trabajar en caché temporal sin borrar nube
    const fallback = readStore();
    cachedCloudStore = fallback;
    return fallback;
  }
  return readStore();
}

export async function ensureCloudLoaded() {
  if (!isSupabaseConfigured()) return;
  const health = getCloudHealth();
  if (!health.connected && !health.lastLoadedAt) {
    const result = await loadStoreFromSupabase();
    if (result.ok && result.found && result.payload) {
      cachedCloudStore = {
        ...buildInitialStore(),
        ...result.payload,
      };
    }
  }
}

export async function flushCloudPersistence() {
  lastCloudWriteResult = await pendingCloudWrite;
  if (isSupabaseConfigured() && lastCloudWriteResult && !lastCloudWriteResult.ok) {
    throw new Error(
      `Tus cambios no se pudieron guardar en Supabase (${lastCloudWriteResult.error || 'revisa SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en Render'}).`
    );
  }
  return lastCloudWriteResult;
}

export function readStore() {
  ensureDirs();
  if (cachedCloudStore) {
    return JSON.parse(JSON.stringify(cachedCloudStore));
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = buildInitialStore();
    writeStore(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...buildInitialStore(),
      ...parsed,
    };
  } catch {
    const fallback = buildInitialStore();
    writeStore(fallback);
    return fallback;
  }
}

export function writeStore(store) {
  ensureDirs();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  syncPublicCatalogSnapshot(store);
  if (isSupabaseConfigured()) {
    cachedCloudStore = JSON.parse(JSON.stringify(store));
    const snapshotToPush = cachedCloudStore;
    pendingCloudWrite = pendingCloudWrite
      .catch(() => ({ ok: false }))
      .then(() => saveStoreToSupabase(snapshotToPush));
  }
}

function normalizeCodeKey(code) {
  return String(code || '').trim().toUpperCase();
}

/**
 * Calcula cuántas unidades confirmadas/vendidas acumula cada producto del catálogo.
 * Cuenta únicamente pedidos con estatus de venta confirmada (pagado parcialmente,
 * pagado, en preparación, enviado o entregado) para que notas abandonadas no alteren el orden.
 */
export function computeConfirmedProductSales(products = [], orders = []) {
  const salesByProductId = new Map();
  const idByCode = new Map();

  for (const product of Array.isArray(products) ? products : []) {
    if (!product?.id) continue;
    salesByProductId.set(product.id, 0);
    const normCode = normalizeCodeKey(product.code);
    if (normCode && !idByCode.has(normCode)) {
      idByCode.set(normCode, product.id);
    }
  }

  for (const order of Array.isArray(orders) ? orders : []) {
    if (!REVENUE_STATUSES.has(order?.status)) continue;

    for (const item of Array.isArray(order.items) ? order.items : []) {
      const qty = Math.max(0, Number(item?.quantity) || 0);
      if (qty <= 0) continue;

      let matchedId = null;
      if (item.id && salesByProductId.has(item.id)) {
        matchedId = item.id;
      } else {
        const normCode = normalizeCodeKey(item.code);
        if (normCode && normCode !== 'PERSONALIZADO' && idByCode.has(normCode)) {
          matchedId = idByCode.get(normCode);
        }
      }

      if (matchedId) {
        salesByProductId.set(matchedId, (salesByProductId.get(matchedId) || 0) + qty);
      }

      // Si el pedido incluyó un monedero adicional de pago, también cuenta como venta de ese monedero
      if (
        item.pouchChoice?.id &&
        !item.pouchChoice.included &&
        salesByProductId.has(item.pouchChoice.id)
      ) {
        salesByProductId.set(
          item.pouchChoice.id,
          (salesByProductId.get(item.pouchChoice.id) || 0) + qty
        );
      }
    }
  }

  return salesByProductId;
}

/**
 * Devuelve los productos enriquecidos con `salesCount` y ordenados:
 * primero los más vendidos confirmados, y en empate por código interno ascendente.
 */
export function getSortedProducts(store, { includeHidden = false } = {}) {
  const allProducts = Array.isArray(store?.products) ? store.products : [];
  const salesMap = computeConfirmedProductSales(allProducts, store?.orders || []);

  const enriched = allProducts
    .filter((p) => includeHidden || !p.hiddenFromCatalog)
    .map((p) => ({
      ...p,
      salesCount: salesMap.get(p.id) || 0,
    }));

  return enriched.sort(compareProductsBySalesAndCode);
}

/**
 * Genera el snapshot público (`public/catalog-data.json`) SOLO con productos,
 * categorías, portada, Nosotros y Eventos — NUNCA incluye pedidos ni secretos.
 */
export function syncPublicCatalogSnapshot(store) {
  const visibleProducts = getSortedProducts(store, { includeHidden: false });
  const visibleEvents = (Array.isArray(store.upcomingEvents) ? store.upcomingEvents : [])
    .filter((ev) => ev.visible !== false);
  const publicPayload = {
    updatedAt: new Date().toISOString(),
    categories: store.categories,
    products: visibleProducts,
    hero: store.hero,
    showcase: store.showcase || buildInitialStore().showcase,
    about: store.about,
    events: store.events,
    upcomingEvents: visibleEvents,
    specialOrders: store.specialOrders || BRAND_CONFIG.specialOrders,
  };
  fs.writeFileSync(
    PUBLIC_SNAPSHOT_PATH,
    JSON.stringify(publicPayload, null, 2),
    'utf8'
  );
}

export function getPublicCatalog() {
  const store = readStore();
  const visibleProducts = getSortedProducts(store, { includeHidden: false });
  const visibleEvents = (Array.isArray(store.upcomingEvents) ? store.upcomingEvents : [])
    .filter((ev) => ev.visible !== false);
  return {
    categories: store.categories,
    products: visibleProducts,
    hero: store.hero,
    showcase: store.showcase || buildInitialStore().showcase,
    about: store.about,
    events: store.events,
    upcomingEvents: visibleEvents,
    specialOrders: store.specialOrders || BRAND_CONFIG.specialOrders,
  };
}

export function getAdminCatalog() {
  const store = readStore();
  return {
    ...getPublicCatalog(),
    products: getSortedProducts(store, { includeHidden: true }),
    upcomingEvents: Array.isArray(store.upcomingEvents) ? store.upcomingEvents : [],
  };
}

function formatFolio(seq) {
  return `UCQV-${String(seq).padStart(3, '0')}`;
}

function formatOrderDate(iso) {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

function normalizeHandle(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

export const DELIVERY_METHODS = [
  { key: 'por_confirmar', label: 'Por confirmar' },
  { key: 'envio', label: 'Envío por paquetería' },
  { key: 'entrega_personal', label: 'Entrega personal' },
  { key: 'punto_entrega', label: 'Punto de entrega' },
];

export const ORDER_SOURCES = [
  { key: 'catalogo', label: 'Catálogo web' },
  { key: 'instagram', label: 'Instagram DM' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'presencial', label: 'En persona / Evento' },
];

function sanitizeDateString(value) {
  const str = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : '';
}

export function createOrUpdateOrder({
  items,
  customer,
  existingFolio = null,
  source = 'catalogo',
  status = ORDER_STATUS_KEYS.GENERATED,
  shippingCost = null,
  productionDate = '',
  deliveryDate = '',
  deliveryTime = '',
  deliveryMethod = 'por_confirmar',
  ownerNotes = '',
}) {
  const store = readStore();
  const nowIso = new Date().toISOString();

  const normalizedItems = (Array.isArray(items) ? items : []).map((item) => {
    const qty = Math.max(1, Number.parseInt(item.quantity, 10) || 1);
    const price = Math.max(0, Number(item.price) || 0);
    const pouchChoice =
      item.pouchChoice && item.pouchChoice.name
        ? {
            id: String(item.pouchChoice.id || ''),
            name: String(item.pouchChoice.name).trim(),
            image: String(item.pouchChoice.image || ''),
            included: Boolean(item.pouchChoice.included),
          }
        : null;
    const variantChoice =
      item.variantChoice && item.variantChoice.name
        ? {
            id: String(item.variantChoice.id || ''),
            name: String(item.variantChoice.name).trim(),
            image: String(item.variantChoice.image || ''),
          }
        : null;
    const customSelection =
      item.customSelection && typeof item.customSelection === 'object'
        ? {
            mode:
              item.customSelection.mode === 'in_stock_photo'
                ? 'in_stock_photo'
                : 'custom',
            madeToOrder: Boolean(item.customSelection.madeToOrder),
            beadColor: String(item.customSelection.beadColor || '').trim(),
            wristSize: String(item.customSelection.wristSize || '').trim(),
            fields: Array.isArray(item.customSelection.fields)
              ? item.customSelection.fields
                  .map((f) => ({
                    label: String(f?.label || '').trim(),
                    value: String(f?.value || '').trim(),
                  }))
                  .filter((f) => f.label && f.value)
              : [],
            referenceLabel: String(item.customSelection.referenceLabel || '').trim(),
            referenceImage: String(item.customSelection.referenceImage || '').trim(),
            notes: String(item.customSelection.notes || '').trim(),
          }
        : null;
    return {
      id: String(item.id || `custom-${Date.now().toString(36)}`),
      lineKey: String(item.lineKey || item.id || `custom-${Date.now().toString(36)}`),
      code: String(item.code || 'PERSONALIZADO').trim(),
      name: String(item.name || 'Producto').trim(),
      price,
      quantity: qty,
      lineSubtotal: price * qty,
      image: String(item.image || ''),
      variantChoice,
      pouchChoice,
      customSelection,
    };
  });

  const totalQuantity = normalizedItems.reduce((s, i) => s + i.quantity, 0);
  const subtotal = normalizedItems.reduce((s, i) => s + i.lineSubtotal, 0);

  const normalizedCustomer = {
    name: String(customer?.name || '').trim(),
    email: String(customer?.email || '').trim().toLowerCase(),
    phone: String(customer?.phone || customer?.whatsapp || '').trim(),
    instagram: normalizeHandle(customer?.instagram),
    city: String(customer?.city || '').trim(),
    requestedDate: sanitizeDateString(customer?.requestedDate),
    customization: String(customer?.customization || '').trim(),
    notes: String(customer?.notes || '').trim(),
  };

  if (existingFolio) {
    const existingIndex = store.orders.findIndex(
      (order) => order.folio === existingFolio
    );
    if (existingIndex !== -1) {
      const current = store.orders[existingIndex];
      const updated = {
        ...current,
        updatedAt: nowIso,
        formattedDate: formatOrderDate(nowIso),
        items: normalizedItems,
        totalQuantity,
        subtotal,
        finalTotal:
          current.shippingCost !== null && current.shippingCost !== undefined
            ? subtotal + current.shippingCost
            : current.finalTotal,
        customer: normalizedCustomer,
      };
      store.orders[existingIndex] = updated;
      writeStore(store);
      return { order: updated, isUpdate: true };
    }
  }

  // Generar siguiente folio secuencial centralizado
  const nextCounter = (Number(store.folioCounter) || 0) + 1;
  store.folioCounter = nextCounter;
  const folio = formatFolio(nextCounter);

  const validStatusKeys = new Set(ORDER_STATUSES.map((s) => s.key));
  const safeStatus = validStatusKeys.has(status)
    ? status
    : ORDER_STATUS_KEYS.GENERATED;

  const parsedShipping =
    shippingCost === '' || shippingCost === null || shippingCost === undefined
      ? null
      : Number(shippingCost);
  const safeShipping = Number.isFinite(parsedShipping) ? parsedShipping : null;

  const newOrder = {
    folio,
    source: ORDER_SOURCES.some((s) => s.key === source) ? source : 'catalogo',
    createdAt: nowIso,
    updatedAt: null,
    formattedDate: formatOrderDate(nowIso),
    status: safeStatus,
    items: normalizedItems,
    totalQuantity,
    subtotal,
    shippingStatus: safeShipping !== null ? `$${safeShipping}` : 'Por confirmar',
    finalTotalStatus:
      safeShipping !== null ? `$${subtotal + safeShipping}` : 'Por confirmar',
    shippingCost: safeShipping,
    finalTotal: safeShipping !== null ? subtotal + safeShipping : null,
    productionDate: sanitizeDateString(productionDate),
    productionDone: false,
    productionDoneAt: null,
    deliveryDate: sanitizeDateString(deliveryDate),
    deliveryTime: String(deliveryTime || '').trim(),
    deliveryMethod: DELIVERY_METHODS.some((m) => m.key === deliveryMethod)
      ? deliveryMethod
      : 'por_confirmar',
    ownerNotes: String(ownerNotes || '').trim(),
    customer: normalizedCustomer,
  };

  store.orders.unshift(newOrder);
  writeStore(store);
  return { order: newOrder, isUpdate: false };
}

export function updateOrderAdmin(folio, patch) {
  const store = readStore();
  const idx = store.orders.findIndex((o) => o.folio === folio);
  if (idx === -1) return null;

  const validStatusKeys = new Set(ORDER_STATUSES.map((s) => s.key));
  const current = store.orders[idx];

  const nextStatus =
    patch.status && validStatusKeys.has(patch.status)
      ? patch.status
      : current.status;

  let nextShippingCost = current.shippingCost;
  if ('shippingCost' in patch) {
    if (patch.shippingCost === '' || patch.shippingCost === null) {
      nextShippingCost = null;
    } else if (Number.isFinite(Number(patch.shippingCost))) {
      nextShippingCost = Number(patch.shippingCost);
    }
  }

  const computedFinalTotal =
    nextShippingCost !== null && nextShippingCost !== undefined
      ? current.subtotal + nextShippingCost
      : null;

  const updated = {
    ...current,
    status: nextStatus,
    source:
      patch.source && ORDER_SOURCES.some((s) => s.key === patch.source)
        ? patch.source
        : current.source || 'catalogo',
    shippingCost: nextShippingCost,
    finalTotal:
      patch.finalTotal !== undefined &&
      patch.finalTotal !== '' &&
      patch.finalTotal !== null &&
      Number.isFinite(Number(patch.finalTotal))
        ? Number(patch.finalTotal)
        : computedFinalTotal,
    productionDate:
      patch.productionDate !== undefined
        ? sanitizeDateString(patch.productionDate)
        : current.productionDate || '',
    productionDone:
      patch.productionDone !== undefined
        ? Boolean(patch.productionDone)
        : Boolean(current.productionDone),
    productionDoneAt:
      patch.productionDone !== undefined
        ? patch.productionDone
          ? new Date().toISOString()
          : null
        : current.productionDoneAt || null,
    deliveryDate:
      patch.deliveryDate !== undefined
        ? sanitizeDateString(patch.deliveryDate)
        : current.deliveryDate || '',
    deliveryTime:
      patch.deliveryTime !== undefined
        ? String(patch.deliveryTime || '').trim()
        : current.deliveryTime || '',
    deliveryMethod:
      patch.deliveryMethod &&
      DELIVERY_METHODS.some((m) => m.key === patch.deliveryMethod)
        ? patch.deliveryMethod
        : current.deliveryMethod || 'por_confirmar',
    ownerNotes:
      patch.ownerNotes !== undefined
        ? String(patch.ownerNotes)
        : current.ownerNotes || '',
    updatedAt: new Date().toISOString(),
  };

  store.orders[idx] = updated;
  writeStore(store);
  return updated;
}

export function normalizeFolioInput(raw) {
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
 * Devuelve únicamente información pública y segura para seguimiento por folio
 * (SIN teléfono, SIN correo, SIN usuario de Instagram, SIN ciudad ni notas internas).
 */
export function getPublicOrderTracking(rawFolio) {
  const folio = normalizeFolioInput(rawFolio);
  if (!folio) return null;

  const store = readStore();
  const order = (store.orders || []).find(
    (entry) => String(entry.folio || '').toUpperCase() === folio
  );
  if (!order) return null;

  const statusInfo =
    ORDER_STATUSES.find((s) => s.key === order.status) || ORDER_STATUSES[0];
  const deliveryMethodLabel =
    DELIVERY_METHODS.find((m) => m.key === order.deliveryMethod)?.label ||
    'Por confirmar';
  const firstName = String(order.customer?.name || '')
    .trim()
    .split(/\s+/)[0] || '';

  return {
    folio: order.folio,
    createdDate: order.formattedDate,
    customerFirstName: firstName,
    statusKey: order.status,
    statusLabel: statusInfo.label,
    statusDescription: statusInfo.description,
    calendarGroup: statusInfo.calendarGroup || 'unconfirmed',
    items: (order.items || []).map((item) => ({
      name: item.name,
      quantity: item.quantity,
      lineSubtotal: item.lineSubtotal,
    })),
    totalQuantity: order.totalQuantity,
    subtotal: order.subtotal,
    shippingCost:
      order.shippingCost !== null && order.shippingCost !== undefined
        ? order.shippingCost
        : null,
    finalTotal:
      order.finalTotal !== null && order.finalTotal !== undefined
        ? order.finalTotal
        : null,
    requestedDate: order.customer?.requestedDate || '',
    deliveryDate: order.deliveryDate || '',
    deliveryTime: order.deliveryTime || '',
    deliveryMethodLabel,
    hasCustomization: Boolean(order.customer?.customization),
    updatedAt: order.updatedAt || order.createdAt,
  };
}

export function deleteOrderAdmin(folio) {
  const store = readStore();
  const before = store.orders.length;
  store.orders = store.orders.filter((o) => o.folio !== folio);
  if (store.orders.length === before) return false;
  writeStore(store);
  return true;
}

export function upsertProduct(productInput, existingId = null) {
  const store = readStore();
  const stockNum = Math.max(0, Number.parseInt(productInput.stock, 10) || 0);
  const priceNum = Math.max(0, Number(productInput.price) || 0);
  const allowMadeToOrder = Boolean(productInput.allowMadeToOrder);
  const explicitAvailable =
    typeof productInput.available === 'boolean'
      ? productInput.available
      : stockNum > 0 || allowMadeToOrder;

  const slugBase = String(productInput.code || productInput.name || 'producto')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const id = existingId || productInput.id || `${slugBase}-${Date.now().toString(36)}`;

  const rawImages = Array.isArray(productInput.images)
    ? productInput.images.map((url) => String(url || '').trim()).filter(Boolean)
    : [];
  const primaryImage =
    rawImages[0] ||
    String(productInput.image || '').trim();
  const normalizedImages =
    rawImages.length > 0
      ? Array.from(new Set(rawImages))
      : primaryImage
        ? [primaryImage]
        : [];

  const normalizedCustomImages = Array.isArray(productInput.customizationImages)
    ? productInput.customizationImages
        .map((entry) => {
          if (typeof entry === 'string') {
            const url = entry.trim();
            return url ? { url, label: '', inStock: false, stock: 0 } : null;
          }
          if (entry && typeof entry === 'object' && entry.url) {
            const cStock = Math.max(0, Number.parseInt(entry.stock, 10) || 0);
            const cInStock = Boolean(entry.inStock) && cStock > 0;
            return {
              url: String(entry.url).trim(),
              label: String(entry.label || '').trim(),
              inStock: cInStock,
              stock: cInStock ? cStock : 0,
            };
          }
          return null;
        })
        .filter(Boolean)
    : [];

  const normalizedVariants = Array.isArray(productInput.variants)
    ? productInput.variants
        .map((v, idx) => {
          if (!v || !String(v.name || '').trim()) return null;
          const vStock = Math.max(0, Number.parseInt(v.stock, 10) || 0);
          const vPrice =
            v.price !== undefined && v.price !== '' && v.price !== null
              ? Math.max(0, Number(v.price) || 0)
              : priceNum;
          const vExplicitAvail =
            typeof v.available === 'boolean' ? v.available : vStock > 0;
          const vAvailable = vStock === 0 ? false : vExplicitAvail;
          return {
            id: String(v.id || `var-${idx + 1}-${Date.now().toString(36)}`),
            name: String(v.name).trim(),
            stock: vStock,
            price: vPrice,
            image: String(v.image || '').trim(),
            available: vAvailable,
          };
        })
        .filter(Boolean)
    : [];

  const hasVariants = normalizedVariants.length > 0;
  const effectiveStock = hasVariants
    ? normalizedVariants.reduce((sum, v) => sum + v.stock, 0)
    : stockNum;
  const hasAnyAvailableVariant = hasVariants
    ? normalizedVariants.some((v) => v.available && v.stock > 0)
    : false;
  const hasInStockCustomPhoto =
    Boolean(productInput.customizable) &&
    normalizedCustomImages.some((img) => img.inStock && img.stock > 0);
  const canOrderOnRequest = explicitAvailable && allowMadeToOrder;
  const effectiveAvailable = hasVariants
    ? (hasAnyAvailableVariant || hasInStockCustomPhoto || allowMadeToOrder) && explicitAvailable
    : (stockNum > 0 || hasInStockCustomPhoto || allowMadeToOrder) && explicitAvailable;
  const effectivePrice = hasVariants
    ? Math.min(...normalizedVariants.map((v) => v.price))
    : priceNum;
  const isCustomEnabled = Boolean(productInput.customizable);
  const validFieldTypes = new Set(['text', 'choice', 'wrist_size', 'checkbox']);
  const normalizedCustomFields =
    isCustomEnabled && Array.isArray(productInput.customFields)
      ? productInput.customFields
          .map((f, idx) => {
            if (!f || !String(f.label || '').trim()) return null;
            const rawType = String(f.type || 'text').trim();
            const type = validFieldTypes.has(rawType) ? rawType : 'text';
            const options = Array.isArray(f.options)
              ? f.options.map((o) => String(o || '').trim()).filter(Boolean)
              : typeof f.options === 'string'
                ? f.options
                    .split(',')
                    .map((o) => o.trim())
                    .filter(Boolean)
                : [];
            return {
              id: String(f.id || `cf-${idx + 1}-${Date.now().toString(36)}`),
              label: String(f.label).trim(),
              type,
              required: Boolean(f.required),
              placeholder: String(f.placeholder || '').trim(),
              options,
            };
          })
          .filter(Boolean)
      : [];

  const hasExplicitCustomFields = Array.isArray(productInput.customFields);
  const customRequireBeadColor = isCustomEnabled
    ? hasExplicitCustomFields
      ? normalizedCustomFields.some((f) =>
          /cuenta|color/i.test(f.label)
        )
      : productInput.customRequireBeadColor !== undefined
        ? Boolean(productInput.customRequireBeadColor)
        : true
    : false;
  const customRequireWristSize = isCustomEnabled
    ? hasExplicitCustomFields
      ? normalizedCustomFields.some(
          (f) => f.type === 'wrist_size' || /canilla|muneca|muñeca/i.test(f.label)
        )
      : Boolean(productInput.customRequireWristSize)
    : false;

  const computedAvailabilityLabel = (() => {
    const manual = String(productInput.availabilityLabel || '').trim();
    if (!effectiveAvailable) return 'Agotado';
    if (effectiveStock === 0 && !hasInStockCustomPhoto && canOrderOnRequest) {
      if (!manual || manual.toLowerCase() === 'disponible' || manual.toLowerCase() === 'agotado') {
        return 'Sobre pedido';
      }
    }
    return manual || 'Disponible';
  })();

  const record = {
    id,
    code: String(productInput.code || id.toUpperCase()).trim(),
    name: String(productInput.name || '').trim(),
    category: String(productInput.category || 'rosarios').trim(),
    description: String(productInput.description || '').trim(),
    details: String(productInput.details || '').trim(),
    price: effectivePrice,
    stock: effectiveStock,
    image: primaryImage,
    images: normalizedImages,
    variants: normalizedVariants,
    available: effectiveAvailable,
    allowMadeToOrder,
    madeToOrderNote: String(productInput.madeToOrderNote || '').trim(),
    availabilityLabel: computedAvailabilityLabel,
    includesPouch: Boolean(productInput.includesPouch),
    pouchNote: String(productInput.pouchNote || '').trim(),
    customizable: isCustomEnabled,
    customFields: normalizedCustomFields,
    customRequireBeadColor,
    customRequireWristSize,
    customizationOptions: String(productInput.customizationOptions || '').trim(),
    customizationImages: isCustomEnabled ? normalizedCustomImages : [],
    hiddenFromCatalog: Boolean(productInput.hiddenFromCatalog),
    isExample: false,
  };

  const idx = store.products.findIndex((p) => p.id === id);
  if (idx !== -1) {
    store.products[idx] = record;
  } else {
    store.products.push(record);
  }

  writeStore(store);
  return record;
}

/**
 * Crea múltiples productos de golpe dentro de una categoría (carga masiva de fotos)
 * realizando una sola escritura atómica en Supabase/disco.
 */
export function bulkCreateProducts(itemsList = []) {
  const store = readStore();
  const created = [];

  for (let i = 0; i < itemsList.length; i += 1) {
    const input = itemsList[i];
    if (!input || !input.image) continue;
    const stockNum = Math.max(0, Number.parseInt(input.stock, 10) || 0);
    const priceNum = Math.max(0, Number(input.price) || 0);
    const available = stockNum > 0 && input.available !== false;

    const slugBase = String(input.code || input.name || 'producto')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    const id = `${slugBase || 'prod'}-${Date.now().toString(36)}-${i}`;
    const imageUrl = String(input.image).trim();

    const record = {
      id,
      code: String(input.code || `UCQV-${store.products.length + 1}`).trim(),
      name: String(input.name || `Producto ${store.products.length + 1}`).trim(),
      category: String(input.category || 'rosarios').trim(),
      description: String(input.description || '').trim(),
      details: String(input.details || '').trim(),
      price: priceNum,
      stock: stockNum,
      image: imageUrl,
      images: [imageUrl],
      variants: [],
      available,
      availabilityLabel: available ? 'Disponible' : 'Agotado',
      includesPouch: Boolean(input.includesPouch),
      pouchNote: String(input.pouchNote || '').trim(),
      customizable: Boolean(input.customizable),
      customizationOptions: '',
      customizationImages: [],
      hiddenFromCatalog: Boolean(input.hiddenFromCatalog),
      isExample: false,
    };

    store.products.push(record);
    created.push(record);
  }

  if (created.length > 0) {
    writeStore(store);
  }
  return created;
}

export function deleteProduct(productId) {
  const store = readStore();
  const before = store.products.length;
  store.products = store.products.filter((p) => p.id !== productId);
  if (store.products.length === before) return false;
  writeStore(store);
  return true;
}

export function saveCategories(categoriesList) {
  const store = readStore();
  const sanitized = (Array.isArray(categoriesList) ? categoriesList : [])
    .map((cat) => {
      const label = String(cat.label || '').trim();
      const rawId = String(cat.id || label)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      return { id: rawId, label };
    })
    .filter((cat) => cat.id && cat.label);

  const withoutTodos = sanitized.filter((cat) => cat.id !== 'todos');
  store.categories = [{ id: 'todos', label: 'Todos' }, ...withoutTodos];
  writeStore(store);
  return store.categories;
}

export function upsertUpcomingEvent(eventInput, existingId = null) {
  const store = readStore();
  if (!Array.isArray(store.upcomingEvents)) store.upcomingEvents = [];

  const id = existingId || eventInput.id || `evt-${Date.now().toString(36)}`;
  const record = {
    id,
    title: String(eventInput.title || '').trim(),
    date: sanitizeDateString(eventInput.date),
    time: String(eventInput.time || '').trim(),
    location: String(eventInput.location || '').trim(),
    description: String(eventInput.description || '').trim(),
    badge: String(eventInput.badge || '').trim(),
    image: String(eventInput.image || '').trim(),
    visible: eventInput.visible !== false,
    updatedAt: new Date().toISOString(),
  };

  const idx = store.upcomingEvents.findIndex((ev) => ev.id === id);
  if (idx !== -1) {
    store.upcomingEvents[idx] = record;
  } else {
    store.upcomingEvents.push(record);
  }
  store.upcomingEvents.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  writeStore(store);
  return record;
}

export function deleteUpcomingEvent(eventId) {
  const store = readStore();
  if (!Array.isArray(store.upcomingEvents)) return false;
  const before = store.upcomingEvents.length;
  store.upcomingEvents = store.upcomingEvents.filter((ev) => ev.id !== eventId);
  if (store.upcomingEvents.length === before) return false;
  writeStore(store);
  return true;
}

export const INQUIRY_STATUSES = [
  { key: 'nueva', label: 'Nueva solicitud' },
  { key: 'contactada', label: 'Contactada' },
  { key: 'cotizada', label: 'Cotizada' },
  { key: 'confirmada', label: 'Confirmada' },
  { key: 'cerrada', label: 'Cerrada' },
];

export function createInquiry(input) {
  const store = readStore();
  if (!Array.isArray(store.inquiries)) store.inquiries = [];
  const nowIso = new Date().toISOString();

  const record = {
    id: `COT-${String(store.inquiries.length + 1).padStart(3, '0')}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
    createdAt: nowIso,
    formattedDate: formatOrderDate(nowIso),
    status: 'nueva',
    name: String(input.name || '').trim(),
    phone: String(input.phone || '').trim(),
    email: String(input.email || '').trim().toLowerCase(),
    instagram: normalizeHandle(input.instagram),
    city: String(input.city || '').trim(),
    occasion: String(input.occasion || 'Otro pedido especial').trim(),
    eventDate: sanitizeDateString(input.eventDate),
    quantity: String(input.quantity || '').trim(),
    details: String(input.details || '').trim(),
    ownerNotes: '',
  };

  store.inquiries.unshift(record);
  writeStore(store);
  return record;
}

export function updateInquiryAdmin(id, patch) {
  const store = readStore();
  if (!Array.isArray(store.inquiries)) return null;
  const idx = store.inquiries.findIndex((i) => i.id === id);
  if (idx === -1) return null;

  const valid = new Set(INQUIRY_STATUSES.map((s) => s.key));
  const current = store.inquiries[idx];
  const updated = {
    ...current,
    status: patch.status && valid.has(patch.status) ? patch.status : current.status,
    ownerNotes:
      patch.ownerNotes !== undefined ? String(patch.ownerNotes) : current.ownerNotes || '',
    updatedAt: new Date().toISOString(),
  };
  store.inquiries[idx] = updated;
  writeStore(store);
  return updated;
}

export function deleteInquiryAdmin(id) {
  const store = readStore();
  if (!Array.isArray(store.inquiries)) return false;
  const before = store.inquiries.length;
  store.inquiries = store.inquiries.filter((i) => i.id !== id);
  if (store.inquiries.length === before) return false;
  writeStore(store);
  return true;
}

export function updateSiteContent({ hero, showcase, about, events, specialOrders }) {
  const store = readStore();
  if (hero && typeof hero === 'object') {
    store.hero = {
      ...store.hero,
      ...hero,
    };
  }
  if (showcase && typeof showcase === 'object') {
    const baseShowcase = store.showcase || buildInitialStore().showcase;
    const nextTriptych = Array.isArray(showcase.triptych)
      ? [0, 1, 2].map((idx) => {
          const item = showcase.triptych[idx] || {};
          return {
            productId: String(item.productId || '').trim(),
            image: String(item.image || '').trim(),
            caption: String(item.caption || '').trim(),
          };
        })
      : baseShowcase.triptych;

    store.showcase = {
      triptych: nextTriptych,
      bannerTitle:
        String(showcase.bannerTitle || '').trim() || 'Colección de Fe',
      bannerLeftImage:
        showcase.bannerLeftImage !== undefined
          ? String(showcase.bannerLeftImage || '').trim()
          : baseShowcase.bannerLeftImage || '',
      bannerRightImage:
        showcase.bannerRightImage !== undefined
          ? String(showcase.bannerRightImage || '').trim()
          : baseShowcase.bannerRightImage || '',
    };
  }
  if (about && typeof about === 'object') {
    store.about = {
      ...store.about,
      ...about,
      paragraphs: Array.isArray(about.paragraphs)
        ? about.paragraphs.map((p) => String(p).trim()).filter(Boolean)
        : store.about.paragraphs,
      pillars: Array.isArray(about.pillars)
        ? about.pillars
            .map((p) => ({
              title: String(p.title || '').trim(),
              text: String(p.text || '').trim(),
            }))
            .filter((p) => p.title || p.text)
        : store.about.pillars,
    };
  }
  if (events && typeof events === 'object') {
    store.events = {
      ...store.events,
      ...events,
    };
  }
  if (specialOrders && typeof specialOrders === 'object') {
    store.specialOrders = {
      ...(store.specialOrders || BRAND_CONFIG.specialOrders),
      ...specialOrders,
    };
  }
  writeStore(store);
  return {
    hero: store.hero,
    showcase: store.showcase || buildInitialStore().showcase,
    about: store.about,
    events: store.events,
    specialOrders: store.specialOrders,
  };
}

export function getStoreTelegramSettings() {
  const store = readStore();
  const cfg = store.telegramSettings || {};
  return {
    botToken: String(cfg.botToken || '').trim(),
    chatId: String(cfg.chatId || '').trim(),
    enabled: cfg.enabled !== false,
  };
}

export function saveStoreTelegramSettings({ botToken, chatId, enabled }) {
  const store = readStore();
  const current = store.telegramSettings || { botToken: '', chatId: '', enabled: true };
  store.telegramSettings = {
    botToken:
      botToken !== undefined ? String(botToken).trim() : String(current.botToken || '').trim(),
    chatId:
      chatId !== undefined ? String(chatId).trim() : String(current.chatId || '').trim(),
    enabled: enabled !== undefined ? Boolean(enabled) : current.enabled !== false,
  };
  writeStore(store);
  return store.telegramSettings;
}

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function findProductsByQuery(query) {
  const q = normalizeSearchText(query);
  if (!q) return [];
  const store = readStore();
  const all = getSortedProducts(store, { includeHidden: true });

  // Priorizar coincidencia exacta de código
  const exactCode = all.filter((p) => normalizeSearchText(p.code) === q);
  if (exactCode.length > 0) return exactCode;

  // Luego coincidencia exacta de nombre
  const exactName = all.filter((p) => normalizeSearchText(p.name) === q);
  if (exactName.length > 0) return exactName;

  // Luego búsqueda parcial en código, nombre o categoría
  const tokens = q.split(/\s+/).filter(Boolean);
  return all.filter((p) => {
    const haystack = normalizeSearchText(`${p.code} ${p.name} ${p.category}`);
    return tokens.every((tok) => haystack.includes(tok));
  });
}

function recomputeProductAvailability(product) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const hasVariants = variants.length > 0;
  const customImages = Array.isArray(product.customizationImages)
    ? product.customizationImages
    : [];
  const hasInStockCustom =
    Boolean(product.customizable) &&
    customImages.some((c) => c && c.inStock && (Number(c.stock) || 0) > 0);

  if (hasVariants) {
    product.stock = variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
    const anyVarAvail = variants.some((v) => v.available !== false && (Number(v.stock) || 0) > 0);
    product.available = anyVarAvail || hasInStockCustom || Boolean(product.allowMadeToOrder);
  } else {
    product.stock = Math.max(0, Number.parseInt(product.stock, 10) || 0);
    product.available =
      product.stock > 0 || hasInStockCustom || Boolean(product.allowMadeToOrder);
  }

  if (!product.available) {
    product.availabilityLabel = 'Agotado';
  } else if (product.stock === 0 && !hasInStockCustom && product.allowMadeToOrder) {
    product.availabilityLabel = 'Sobre pedido';
  } else if (
    !product.availabilityLabel ||
    product.availabilityLabel.toLowerCase() === 'agotado' ||
    product.availabilityLabel.toLowerCase() === 'sobre pedido'
  ) {
    product.availabilityLabel = 'Disponible';
  }
}

/**
 * Descuenta el inventario del sistema para todos los productos incluidos en un pedido.
 * Evita descontar dos veces usando la marca `order.stockDeducted`.
 */
export function deductStockForOrder(rawFolio) {
  const folio = normalizeFolioInput(rawFolio);
  const store = readStore();
  const idx = (store.orders || []).findIndex(
    (o) => String(o.folio || '').toUpperCase() === folio
  );
  if (idx === -1) {
    return { ok: false, error: `No encontré el pedido #${folio}.` };
  }

  const order = store.orders[idx];
  if (order.stockDeducted) {
    return {
      ok: false,
      alreadyDeducted: true,
      order,
      error: `El stock del pedido #${order.folio} ya había sido descontado anteriormente.`,
    };
  }

  const changes = [];
  const skipped = [];

  for (const item of order.items || []) {
    const qty = Math.max(1, Number.parseInt(item.quantity, 10) || 1);
    const prod = (store.products || []).find(
      (p) =>
        (item.id && p.id === item.id) ||
        (item.code &&
          normalizeSearchText(item.code) !== 'personalizado' &&
          normalizeSearchText(p.code) === normalizeSearchText(item.code))
    );

    if (!prod) {
      skipped.push(`${item.name} (producto personalizado o ya no existe en catálogo)`);
      continue;
    }

    // 1. Si eligió variante/modelo específico
    if (item.variantChoice && Array.isArray(prod.variants) && prod.variants.length > 0) {
      const variant = prod.variants.find(
        (v) =>
          (item.variantChoice.id && v.id === item.variantChoice.id) ||
          normalizeSearchText(v.name) === normalizeSearchText(item.variantChoice.name)
      );
      if (variant) {
        const before = Math.max(0, Number(variant.stock) || 0);
        const after = Math.max(0, before - qty);
        variant.stock = after;
        variant.available = after > 0;
        recomputeProductAvailability(prod);
        changes.push(`${prod.name} (${variant.name}): ${before} → ${after}`);
        continue;
      }
    }

    // 2. Si eligió una foto de personalización en stock tal cual
    if (
      item.customSelection?.mode === 'in_stock_photo' &&
      Array.isArray(prod.customizationImages) &&
      prod.customizationImages.length > 0
    ) {
      const refPhoto = prod.customizationImages.find(
        (c) =>
          (item.customSelection.referenceImage && c.url === item.customSelection.referenceImage) ||
          (item.customSelection.referenceLabel &&
            normalizeSearchText(c.label) === normalizeSearchText(item.customSelection.referenceLabel))
      );
      if (refPhoto && refPhoto.inStock) {
        const before = Math.max(0, Number(refPhoto.stock) || 0);
        const after = Math.max(0, before - qty);
        refPhoto.stock = after;
        refPhoto.inStock = after > 0;
        recomputeProductAvailability(prod);
        changes.push(
          `${prod.name} (diseño ${refPhoto.label || 'en stock'}): ${before} → ${after}`
        );
        continue;
      }
    }

    // 3. Si fue pieza personalizada sobre pedido y no había stock físico
    const before = Math.max(0, Number(prod.stock) || 0);
    if (item.customSelection?.madeToOrder && before === 0) {
      skipped.push(`${prod.name} (sobre pedido · stock ya en 0)`);
      continue;
    }

    // 4. Descuento estándar de stock
    const after = Math.max(0, before - qty);
    prod.stock = after;
    recomputeProductAvailability(prod);
    changes.push(`${prod.name} (${prod.code}): ${before} → ${after}`);
  }

  order.stockDeducted = true;
  order.stockDeductedAt = new Date().toISOString();
  order.updatedAt = order.stockDeductedAt;
  store.orders[idx] = order;
  writeStore(store);

  return { ok: true, order, changes, skipped };
}

/**
 * Ajusta stock, precio o disponibilidad de un producto por código o nombre (usado desde Telegram).
 */
export function updateProductQuickByQuery(query, { delta, setStock, setPrice, setAvailable } = {}) {
  const matches = findProductsByQuery(query);
  if (matches.length === 0) {
    return { ok: false, error: `No encontré ningún producto que coincida con "${query}".` };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      ambiguous: true,
      matches: matches.slice(0, 6),
      error: `Encontré ${matches.length} productos parecidos. Indica el código exacto (ej. ${matches[0].code}).`,
    };
  }

  const targetId = matches[0].id;
  const store = readStore();
  const idx = (store.products || []).findIndex((p) => p.id === targetId);
  if (idx === -1) return { ok: false, error: 'Producto no encontrado.' };

  const prod = store.products[idx];
  const prevStock = Number(prod.stock) || 0;
  const prevPrice = Number(prod.price) || 0;

  if (typeof setPrice === 'number' && Number.isFinite(setPrice) && setPrice >= 0) {
    prod.price = Math.round(setPrice);
  }
  if (typeof delta === 'number' && Number.isFinite(delta)) {
    prod.stock = Math.max(0, prevStock + Math.trunc(delta));
    recomputeProductAvailability(prod);
  } else if (typeof setStock === 'number' && Number.isFinite(setStock)) {
    prod.stock = Math.max(0, Math.trunc(setStock));
    recomputeProductAvailability(prod);
  }
  if (typeof setAvailable === 'boolean') {
    prod.available = setAvailable;
    prod.availabilityLabel = setAvailable
      ? prod.stock > 0
        ? 'Disponible'
        : prod.allowMadeToOrder
          ? 'Sobre pedido'
          : 'Disponible'
      : 'Agotado';
  }

  store.products[idx] = prod;
  writeStore(store);

  return {
    ok: true,
    product: prod,
    prevStock,
    prevPrice,
  };
}

export function getSentReminders() {
  const store = readStore();
  return store.sentReminders && typeof store.sentReminders === 'object'
    ? store.sentReminders
    : {};
}

export function markRemindersSent(keys = []) {
  if (!Array.isArray(keys) || keys.length === 0) return;
  const store = readStore();
  const map =
    store.sentReminders && typeof store.sentReminders === 'object'
      ? { ...store.sentReminders }
      : {};
  const nowIso = new Date().toISOString();
  const cutoff = Date.now() - 45 * 24 * 60 * 60 * 1000;

  for (const [k, ts] of Object.entries(map)) {
    const t = Date.parse(ts);
    if (Number.isFinite(t) && t < cutoff) {
      delete map[k];
    }
  }
  for (const key of keys) {
    map[key] = nowIso;
  }
  store.sentReminders = map;
  writeStore(store);
}

export function getDashboardStats() {
  const store = readStore();
  const orders = store.orders || [];

  let totalRevenueConfirmed = 0;
  let pendingSubtotal = 0;
  let totalItemsRequested = 0;
  let pendingOrdersCount = 0;
  let paidOrCompletedCount = 0;

  const statusCounts = {};
  for (const status of ORDER_STATUSES) {
    statusCounts[status.key] = 0;
  }

  const productStatsMap = new Map();

  for (const order of orders) {
    const statusKey = order.status || ORDER_STATUS_KEYS.GENERATED;
    statusCounts[statusKey] = (statusCounts[statusKey] || 0) + 1;

    const orderAmount =
      Number.isFinite(order.finalTotal) && order.finalTotal !== null
        ? order.finalTotal
        : order.subtotal || 0;

    if (REVENUE_STATUSES.has(statusKey)) {
      totalRevenueConfirmed += orderAmount;
      paidOrCompletedCount += 1;
    } else if (PENDING_STATUSES.has(statusKey)) {
      pendingSubtotal += order.subtotal || 0;
      pendingOrdersCount += 1;
    }

    for (const item of order.items || []) {
      const qty = Number(item.quantity) || 0;
      totalItemsRequested += qty;

      const key = item.id || item.name;
      const prev = productStatsMap.get(key) || {
        id: item.id,
        code: item.code,
        name: item.name,
        image: item.image,
        units: 0,
        ordersCount: 0,
        subtotal: 0,
      };
      prev.units += qty;
      prev.ordersCount += 1;
      prev.subtotal += Number(item.lineSubtotal) || qty * (Number(item.price) || 0);
      productStatsMap.set(key, prev);
    }
  }

  const topProducts = Array.from(productStatsMap.values())
    .sort((a, b) => b.units - a.units || b.subtotal - a.subtotal)
    .slice(0, 6);

  const lowStockProducts = store.products
    .filter((p) => (Number(p.stock) || 0) <= 2)
    .map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      stock: Number(p.stock) || 0,
      available: Boolean(p.available),
    }));

  const statusBreakdown = ORDER_STATUSES.map((status) => ({
    key: status.key,
    label: status.label,
    count: statusCounts[status.key] || 0,
  }));

  const scheduledDeliveriesCount = orders.filter(
    (o) =>
      (o.deliveryDate ||
        (o.productionDate && !o.productionDone) ||
        o.customer?.requestedDate) &&
      o.status !== ORDER_STATUS_KEYS.DELIVERED
  ).length;

  return {
    summary: {
      totalOrders: orders.length,
      pendingOrdersCount,
      paidOrCompletedCount,
      totalRevenueConfirmed,
      pendingSubtotal,
      totalItemsRequested,
      totalProducts: store.products.length,
      outOfStockCount: store.products.filter((p) => !p.available || (Number(p.stock) || 0) === 0).length,
      scheduledDeliveriesCount,
      newInquiriesCount: (store.inquiries || []).filter((i) => i.status === 'nueva').length,
    },
    topProducts,
    statusBreakdown,
    lowStockProducts,
    recentOrders: orders.slice(0, 8),
  };
}
