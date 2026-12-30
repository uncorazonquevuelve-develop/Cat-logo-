import { useEffect, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { CATEGORIES as DEFAULT_CATEGORIES } from '../data/categories';
import { PRODUCTS as DEFAULT_PRODUCTS } from '../data/products';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const DEFAULT_CATALOG_STATE = {
  products: DEFAULT_PRODUCTS,
  categories: DEFAULT_CATEGORIES,
  hero: BRAND_CONFIG.hero,
  about: BRAND_CONFIG.about,
  events: BRAND_CONFIG.events,
  upcomingEvents: [],
  specialOrders: BRAND_CONFIG.specialOrders,
  source: 'default',
};

function mergeCatalogPayload(payload) {
  if (!payload || typeof payload !== 'object') return DEFAULT_CATALOG_STATE;
  return {
    products:
      Array.isArray(payload.products) && payload.products.length > 0
        ? payload.products
        : DEFAULT_PRODUCTS,
    categories:
      Array.isArray(payload.categories) && payload.categories.length > 0
        ? payload.categories
        : DEFAULT_CATEGORIES,
    hero: {
      ...BRAND_CONFIG.hero,
      ...(payload.hero || {}),
    },
    about: {
      ...BRAND_CONFIG.about,
      ...(payload.about || {}),
    },
    events: {
      ...BRAND_CONFIG.events,
      ...(payload.events || {}),
    },
    upcomingEvents: Array.isArray(payload.upcomingEvents)
      ? payload.upcomingEvents
      : [],
    specialOrders: {
      ...BRAND_CONFIG.specialOrders,
      ...(payload.specialOrders || {}),
    },
  };
}

/**
 * Carga la versión más reciente del catálogo (productos, precios, stock,
 * categorías, foto de inicio y textos de "Nosotros"):
 * 1) Intenta desde el backend privado local/configurado (`/api/catalog`)
 * 2) Si el sitio está publicado estáticamente, carga `/catalog-data.json`
 * 3) Como respaldo seguro, usa los datos integrados en `src/data/`
 */
export function useCatalogData() {
  const [catalog, setCatalog] = useState(DEFAULT_CATALOG_STATE);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      // 1. Intentar API en vivo
      try {
        const res = await fetch(`${API_BASE}/api/catalog`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setCatalog({ ...mergeCatalogPayload(data), source: 'api' });
          }
          return;
        }
      } catch {
        // Continuar con respaldo estático
      }

      // 2. Intentar snapshot estático generado por el panel privado
      try {
        const staticRes = await fetch(resolvePublicUrl('/catalog-data.json'), {
          cache: 'no-store',
        });
        if (staticRes.ok) {
          const data = await staticRes.json();
          if (!cancelled) {
            setCatalog({ ...mergeCatalogPayload(data), source: 'snapshot' });
          }
        }
      } catch {
        // Mantener datos por defecto
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return catalog;
}
