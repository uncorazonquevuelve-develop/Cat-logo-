import { useEffect, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { CATEGORIES as DEFAULT_CATEGORIES } from '../data/categories';
import { PRODUCTS as DEFAULT_PRODUCTS } from '../data/products';
import { sortProductsBySalesAndCode } from '../utils/productSort';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const CATALOG_CACHE_KEY = 'ucqv_catalog_cache_v2';

function cleanLegacyDemoImage(url) {
  const value = String(url || '').trim();
  if (!value || value.includes('/assets/products/')) return '';
  return value;
}

function sanitizeProduct(product) {
  if (!product || typeof product !== 'object') return product;
  const cleanImages = (Array.isArray(product.images) ? product.images : [])
    .map(cleanLegacyDemoImage)
    .filter(Boolean);
  const cleanPrimary = cleanLegacyDemoImage(product.image) || cleanImages[0] || '';
  const cleanVariants = Array.isArray(product.variants)
    ? product.variants.map((v) => ({
        ...v,
        image: cleanLegacyDemoImage(v.image),
      }))
    : [];
  const cleanCustomImgs = Array.isArray(product.customizationImages)
    ? product.customizationImages
        .map((entry) => {
          if (typeof entry === 'string') {
            const url = cleanLegacyDemoImage(entry);
            return url ? { url, label: '', inStock: false, stock: 0 } : null;
          }
          if (entry && entry.url) {
            const url = cleanLegacyDemoImage(entry.url);
            if (!url) return null;
            const cStock = Math.max(0, Number.parseInt(entry.stock, 10) || 0);
            const cInStock = Boolean(entry.inStock) && cStock > 0;
            return {
              ...entry,
              url,
              label: String(entry.label || '').trim(),
              inStock: cInStock,
              stock: cInStock ? cStock : 0,
            };
          }
          return null;
        })
        .filter(Boolean)
    : [];

  return {
    ...product,
    image: cleanPrimary,
    images: cleanImages.length > 0 ? cleanImages : cleanPrimary ? [cleanPrimary] : [],
    variants: cleanVariants,
    customizationImages: cleanCustomImgs,
  };
}

const DEFAULT_SHOWCASE = {
  triptych: [
    { productId: '', image: '', caption: '' },
    { productId: '', image: '', caption: '' },
    { productId: '', image: '', caption: '' },
  ],
  bannerTitle: 'Colección de Fe',
  bannerLeftImage: '',
  bannerRightImage: '',
};

function mergeCatalogPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return {
      products: DEFAULT_PRODUCTS,
      categories: DEFAULT_CATEGORIES,
      hero: BRAND_CONFIG.hero,
      showcase: DEFAULT_SHOWCASE,
      about: BRAND_CONFIG.about,
      events: BRAND_CONFIG.events,
      upcomingEvents: [],
      specialOrders: BRAND_CONFIG.specialOrders,
    };
  }

  const rawHero = {
    ...BRAND_CONFIG.hero,
    ...(payload.hero || {}),
  };
  const rawShowcase = payload.showcase || DEFAULT_SHOWCASE;
  const cleanTriptych = [0, 1, 2].map((idx) => {
    const slot = (Array.isArray(rawShowcase.triptych) && rawShowcase.triptych[idx]) || {};
    return {
      productId: String(slot.productId || '').trim(),
      image: cleanLegacyDemoImage(slot.image),
      caption: String(slot.caption || '').trim(),
    };
  });
  const rawAbout = {
    ...BRAND_CONFIG.about,
    ...(payload.about || {}),
  };

  return {
    products: sortProductsBySalesAndCode(
      Array.isArray(payload.products)
        ? payload.products.map(sanitizeProduct)
        : DEFAULT_PRODUCTS
    ),
    categories:
      Array.isArray(payload.categories) && payload.categories.length > 0
        ? payload.categories
        : DEFAULT_CATEGORIES,
    hero: {
      ...rawHero,
      image: cleanLegacyDemoImage(rawHero.image),
    },
    showcase: {
      triptych: cleanTriptych,
      bannerTitle: String(rawShowcase.bannerTitle || '').trim() || 'Colección de Fe',
      bannerLeftImage: cleanLegacyDemoImage(rawShowcase.bannerLeftImage),
      bannerRightImage: cleanLegacyDemoImage(rawShowcase.bannerRightImage),
    },
    about: {
      ...rawAbout,
      image: cleanLegacyDemoImage(rawAbout.image),
    },
    events: {
      ...BRAND_CONFIG.events,
      ...(payload.events || {}),
    },
    upcomingEvents: Array.isArray(payload.upcomingEvents)
      ? payload.upcomingEvents.map((ev) => ({
          ...ev,
          image: cleanLegacyDemoImage(ev.image),
        }))
      : [],
    specialOrders: {
      ...BRAND_CONFIG.specialOrders,
      ...(payload.specialOrders || {}),
    },
  };
}

function readCachedCatalog() {
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return mergeCatalogPayload(parsed);
  } catch {
    return null;
  }
}

function writeCachedCatalog(payload) {
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar si almacenamiento está lleno o restringido
  }
}

/**
 * Carga la colección real de UCQV:
 * - Si el visitante ya cargó el catálogo antes, muestra al instante (0ms) sus
 *   productos y fotos reales desde caché local mientras actualiza en segundo plano.
 * - En primera visita muestra un estado de carga limpio sin fotos de prueba.
 */
export function useCatalogData() {
  const [catalog, setCatalog] = useState(() => {
    const cached = readCachedCatalog();
    if (cached) {
      return { ...cached, loading: false, source: 'cache' };
    }
    return {
      ...mergeCatalogPayload(null),
      loading: true,
      source: 'loading',
    };
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(`${API_BASE}/api/catalog`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          const merged = mergeCatalogPayload(data);
          writeCachedCatalog(merged);
          if (!cancelled) {
            setCatalog({ ...merged, loading: false, source: 'api' });
          }
          return;
        }
      } catch {
        // Continuar con respaldo estático si el backend no responde
      }

      try {
        const staticRes = await fetch(resolvePublicUrl('/catalog-data.json'), {
          cache: 'no-store',
        });
        if (staticRes.ok) {
          const data = await staticRes.json();
          const merged = mergeCatalogPayload(data);
          if (!cancelled) {
            setCatalog((prev) =>
              prev.source === 'cache'
                ? { ...prev, loading: false }
                : { ...merged, loading: false, source: 'snapshot' }
            );
          }
          return;
        }
      } catch {
        // Ignorar
      }

      if (!cancelled) {
        setCatalog((prev) => ({ ...prev, loading: false }));
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return catalog;
}
