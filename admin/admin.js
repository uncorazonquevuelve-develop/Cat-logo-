/* ==========================================================================
 * LÓGICA DEL PANEL PRIVADO — UN CORAZÓN QUE VUELVE (UCQV)
 * Dashboard, Pedidos (web y manuales), Calendario de producción y entregas,
 * Productos/Stock, Categorías/Portada/Nosotros y Bot de Telegram.
 * ========================================================================== */

function getTodayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const todayDate = new Date();

const state = {
  tab: 'dashboard',
  password: sessionStorage.getItem('ucqv_admin_pw') || '',
  dashboard: null,
  orders: [],
  statuses: [],
  deliveryMethods: [
    { key: 'por_confirmar', label: 'Por confirmar' },
    { key: 'envio', label: 'Envío por paquetería' },
    { key: 'entrega_personal', label: 'Entrega personal' },
    { key: 'punto_entrega', label: 'Punto de entrega' },
  ],
  orderSources: [
    { key: 'catalogo', label: 'Catálogo web' },
    { key: 'instagram', label: 'Instagram DM' },
    { key: 'whatsapp', label: 'WhatsApp' },
    { key: 'presencial', label: 'En persona / Evento' },
  ],
  catalog: { products: [], categories: [], hero: {}, about: {}, events: {}, upcomingEvents: [] },
  inquiries: [],
  inquiryStatuses: [],
  telegram: {},
  draftCategories: [],
  heroImage: '',
  aboutImage: '',
  draftShowcase: {
    triptych: [
      { productId: '', image: '', caption: '' },
      { productId: '', image: '', caption: '' },
      { productId: '', image: '', caption: '' },
    ],
    bannerTitle: 'Colección de Fe',
    bannerLeftImage: '',
    bannerRightImage: '',
  },
  draftProductImages: [],
  draftCustomImages: [],
  draftCustomFields: [],
  draftVariants: [],
  bulkQueue: [],
  manualOrderItems: [],
  calYear: todayDate.getFullYear(),
  calMonth: todayDate.getMonth(), // 0-11
  selectedDate: getTodayIso(),
  dirtySections: new Set(),
  modalSnapshots: {
    product: '',
    event: '',
    manualOrder: '',
  },
};

const VALID_TABS = new Set([
  'dashboard',
  'orders',
  'calendar',
  'inquiries',
  'products',
  'site',
  'telegram',
]);

function getInitialTab() {
  const hashTab = String(window.location.hash || '').replace(/^#/, '').trim();
  if (VALID_TABS.has(hashTab)) return hashTab;
  const savedTab = sessionStorage.getItem('ucqv_admin_tab') || '';
  if (VALID_TABS.has(savedTab)) return savedTab;
  return 'dashboard';
}

// ---------- Modal estético de confirmación ----------
let activeConfirmResolver = null;

function askConfirmModal({
  eyebrow = 'Cambios pendientes',
  title = 'Tienes cambios sin guardar',
  message = 'Si sales ahora, los cambios que hiciste se perderán. ¿Estás segura de salir sin guardar?',
  confirmLabel = 'Salir sin guardar',
  cancelLabel = 'Seguir editando',
} = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('unsaved-confirm-modal');
    document.getElementById('confirm-modal-eyebrow').textContent = eyebrow;
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-message').textContent = message;
    document.getElementById('confirm-modal-accept').textContent = confirmLabel;
    document.getElementById('confirm-modal-cancel').textContent = cancelLabel;
    activeConfirmResolver = resolve;
    modal.classList.remove('hidden');
    document.getElementById('confirm-modal-cancel').focus();
  });
}

function resolveConfirmModal(accepted) {
  const modal = document.getElementById('unsaved-confirm-modal');
  modal.classList.add('hidden');
  if (activeConfirmResolver) {
    const fn = activeConfirmResolver;
    activeConfirmResolver = null;
    fn(Boolean(accepted));
  }
}

function isModalOpen(modalId) {
  const el = document.getElementById(modalId);
  return Boolean(el && !el.classList.contains('hidden'));
}

function saveOpenModalState(modalInfo) {
  try {
    sessionStorage.setItem('ucqv_admin_open_modal', JSON.stringify(modalInfo));
  } catch {
    // Ignorar si sessionStorage está restringido
  }
}

function clearOpenModalState() {
  try {
    sessionStorage.removeItem('ucqv_admin_open_modal');
    sessionStorage.removeItem('ucqv_admin_modal_scroll');
  } catch {
    // Ignorar
  }
}

function getActiveModalCard() {
  const ids = ['product-modal', 'bulk-upload-modal', 'event-modal', 'manual-order-modal'];
  for (const id of ids) {
    if (isModalOpen(id)) {
      return document.querySelector(`#${id} .modal-card`);
    }
  }
  return null;
}

function restoreOpenModalAfterReload() {
  try {
    const raw = sessionStorage.getItem('ucqv_admin_open_modal');
    if (!raw) return;
    const info = JSON.parse(raw);
    if (!info || typeof info !== 'object') return;

    if (info.type === 'product') {
      if (info.id && info.id !== '__new__') {
        const prod = (state.catalog.products || []).find((p) => p.id === info.id);
        if (prod) {
          openProductModal(prod);
        } else {
          clearOpenModalState();
          return;
        }
      } else {
        openProductModal(null);
      }
    } else if (info.type === 'event') {
      if (info.id && info.id !== '__new__') {
        const ev = (state.catalog.upcomingEvents || []).find((x) => x.id === info.id);
        if (ev) {
          openEventModal(ev);
        } else {
          clearOpenModalState();
          return;
        }
      } else {
        openEventModal(null);
      }
    } else if (info.type === 'bulk') {
      openBulkUploadModal();
    } else if (info.type === 'manualOrder') {
      openManualOrderModal(info.prefillDeliveryDate || '');
    }

    const savedModalScroll = Number(sessionStorage.getItem('ucqv_admin_modal_scroll') || 0);
    if (savedModalScroll > 0) {
      window.requestAnimationFrame(() => {
        const card = getActiveModalCard();
        if (card) card.scrollTop = savedModalScroll;
      });
    }
  } catch {
    clearOpenModalState();
  }
}

function focusModalCard(modalId) {
  const card = document.querySelector(`#${modalId} .modal-card`);
  if (card) {
    card.setAttribute('tabindex', '-1');
    try {
      card.focus({ preventScroll: true });
    } catch {
      card.focus();
    }
  }
}

function getProductModalSnapshot() {
  return JSON.stringify({
    id: document.getElementById('prod-id')?.value || '',
    name: document.getElementById('prod-name')?.value || '',
    code: document.getElementById('prod-code')?.value || '',
    category: document.getElementById('prod-category')?.value || '',
    price: document.getElementById('prod-price')?.value || '',
    stock: document.getElementById('prod-stock')?.value || '',
    description: document.getElementById('prod-description')?.value || '',
    details: document.getElementById('prod-details')?.value || '',
    availabilityLabel: document.getElementById('prod-availability-label')?.value || '',
    customOptions: document.getElementById('prod-custom-options')?.value || '',
    available: Boolean(document.getElementById('prod-available')?.checked),
    allowMadeToOrder: Boolean(document.getElementById('prod-allow-made-to-order')?.checked),
    madeToOrderNote: document.getElementById('prod-made-to-order-note')?.value || '',
    hasVariants: Boolean(document.getElementById('prod-has-variants')?.checked),
    includesPouch: Boolean(document.getElementById('prod-includes-pouch')?.checked),
    pouchNote: document.getElementById('prod-pouch-note')?.value || '',
    customizable: Boolean(document.getElementById('prod-customizable')?.checked),
    customFields: state.draftCustomFields,
    hidden: Boolean(document.getElementById('prod-hidden')?.checked),
    images: state.draftProductImages,
    customImages: state.draftCustomImages,
    variants: state.draftVariants,
  });
}

function getEventModalSnapshot() {
  return JSON.stringify({
    id: document.getElementById('evt-id')?.value || '',
    title: document.getElementById('evt-title')?.value || '',
    date: document.getElementById('evt-date')?.value || '',
    time: document.getElementById('evt-time')?.value || '',
    location: document.getElementById('evt-location')?.value || '',
    badge: document.getElementById('evt-badge')?.value || '',
    description: document.getElementById('evt-description')?.value || '',
    visible: Boolean(document.getElementById('evt-visible')?.checked),
    image: document.getElementById('evt-image-url')?.value || '',
  });
}

function getManualOrderSnapshot() {
  return JSON.stringify({
    items: state.manualOrderItems,
    name: document.getElementById('mo-name')?.value || '',
    source: document.getElementById('mo-source')?.value || '',
    phone: document.getElementById('mo-phone')?.value || '',
    email: document.getElementById('mo-email')?.value || '',
    instagram: document.getElementById('mo-instagram')?.value || '',
    city: document.getElementById('mo-city')?.value || '',
    status: document.getElementById('mo-status')?.value || '',
    shipping: document.getElementById('mo-shipping')?.value || '',
    deliveryMethod: document.getElementById('mo-delivery-method')?.value || '',
    prodDate: document.getElementById('mo-prod-date')?.value || '',
    deliveryDate: document.getElementById('mo-delivery-date')?.value || '',
    deliveryTime: document.getElementById('mo-delivery-time')?.value || '',
    custom: document.getElementById('mo-customization')?.value || '',
    notes: document.getElementById('mo-notes')?.value || '',
    ownerNotes: document.getElementById('mo-owner-notes')?.value || '',
  });
}

function isProductModalDirty() {
  return isModalOpen('product-modal') && getProductModalSnapshot() !== state.modalSnapshots.product;
}

function isEventModalDirty() {
  return isModalOpen('event-modal') && getEventModalSnapshot() !== state.modalSnapshots.event;
}

function isManualOrderModalDirty() {
  return isModalOpen('manual-order-modal') && getManualOrderSnapshot() !== state.modalSnapshots.manualOrder;
}

function isBulkModalDirty() {
  return isModalOpen('bulk-upload-modal') && state.bulkQueue.length > 0;
}

function hasAnyUnsavedChanges() {
  return (
    isProductModalDirty() ||
    isEventModalDirty() ||
    isManualOrderModalDirty() ||
    isBulkModalDirty() ||
    state.dirtySections.size > 0
  );
}

const TAB_TITLES = {
  dashboard: 'Dashboard',
  orders: 'Pedidos recibidos y manuales',
  calendar: 'Calendario de producción y entregas',
  inquiries: 'Solicitudes de recuerdos y pedidos especiales',
  products: 'Productos y Stock',
  site: 'Categorías, Inicio, Nosotros y Eventos',
  telegram: 'Bot de Telegram',
};

function formatMXN(value) {
  const num = Number(value) || 0;
  return `$${num.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(y, m - 1, d));
}

function formatLongDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLabel(list, key, fallback = '') {
  return list.find((item) => item.key === key)?.label || fallback || key;
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3800);
}

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (state.password) {
    headers['X-Admin-Password'] = state.password;
  }

  const res = await fetch(path, { ...options, headers });

  if (res.status === 401) {
    showAuthGate('Contraseña incorrecta. Intenta de nuevo.');
    throw new Error('No autorizado');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status}`);
  }
  return data;
}

function showAuthGate(errorMsg = '') {
  document.getElementById('auth-gate').classList.remove('hidden');
  const errEl = document.getElementById('auth-error');
  if (errorMsg) {
    errEl.textContent = errorMsg;
    errEl.classList.remove('hidden');
  } else {
    errEl.classList.add('hidden');
  }
}

function hideAuthGate() {
  document.getElementById('auth-gate').classList.add('hidden');
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

async function uploadImageFile(file) {
  const dataUrl = await readFileAsDataUrl(file);
  const res = await api('/api/admin/upload', {
    method: 'POST',
    body: JSON.stringify({ filename: file.name, dataUrl }),
  });
  return res.url;
}

// ============================================================================
// CARGA GLOBAL DE DATOS
// ============================================================================

async function loadAllData() {
  const [dashboard, ordersRes, catalog, telegram, inquiriesRes] = await Promise.all([
    api('/api/admin/dashboard'),
    api('/api/admin/orders'),
    api('/api/admin/catalog'),
    api('/api/admin/telegram'),
    api('/api/admin/inquiries'),
  ]);

  state.dashboard = dashboard;
  state.orders = ordersRes.orders || [];
  state.statuses = ordersRes.statuses || dashboard.statuses || [];
  if (Array.isArray(ordersRes.deliveryMethods)) {
    state.deliveryMethods = ordersRes.deliveryMethods;
  }
  if (Array.isArray(ordersRes.orderSources)) {
    state.orderSources = ordersRes.orderSources;
  }
  state.catalog = catalog;
  state.inquiries = inquiriesRes.inquiries || [];
  state.inquiryStatuses = inquiriesRes.statuses || [];
  state.telegram = telegram;
  state.draftCategories = (catalog.categories || []).filter((c) => c.id !== 'todos');
  state.heroImage = catalog.hero?.image || '';
  state.aboutImage = catalog.about?.image || '';
  const sc = catalog.showcase || {};
  state.draftShowcase = {
    triptych: [0, 1, 2].map((idx) => {
      const slot = (Array.isArray(sc.triptych) && sc.triptych[idx]) || {};
      return {
        productId: slot.productId || '',
        image: slot.image || '',
        caption: slot.caption || '',
      };
    }),
    bannerTitle: sc.bannerTitle || 'Colección de Fe',
    bannerLeftImage: sc.bannerLeftImage || '',
    bannerRightImage: sc.bannerRightImage || '',
  };
  state.dirtySections.clear();

  updateSidebarBadges();
  renderDashboard();
  renderOrdersFilters();
  renderOrders();
  renderCalendar();
  renderInquiries();
  renderProductsFilters();
  renderProducts();
  renderSiteEditor();
  renderTelegram();
}

function updateSidebarBadges() {
  const pending = state.dashboard?.summary?.pendingOrdersCount || 0;
  const ordersBadge = document.getElementById('nav-orders-badge');
  if (pending > 0) {
    ordersBadge.textContent = String(pending);
    ordersBadge.classList.remove('hidden');
  } else {
    ordersBadge.classList.add('hidden');
  }

  const scheduled = state.dashboard?.summary?.scheduledDeliveriesCount || 0;
  const calBadge = document.getElementById('nav-calendar-badge');
  if (scheduled > 0) {
    calBadge.textContent = String(scheduled);
    calBadge.classList.remove('hidden');
  } else {
    calBadge.classList.add('hidden');
  }

  const newInquiries = state.dashboard?.summary?.newInquiriesCount || 0;
  const inqBadge = document.getElementById('nav-inquiries-badge');
  if (inqBadge) {
    if (newInquiries > 0) {
      inqBadge.textContent = String(newInquiries);
      inqBadge.classList.remove('hidden');
    } else {
      inqBadge.classList.add('hidden');
    }
  }
}

// ============================================================================
// RENDER: DASHBOARD
// ============================================================================

function renderDashboard() {
  const d = state.dashboard;
  if (!d) return;
  const s = d.summary;

  document.getElementById('dashboard-kpis').innerHTML = `
    <div class="kpi-card">
      <p class="kpi-card__label">Pedidos totales</p>
      <p class="kpi-card__value">${s.totalOrders}</p>
      <p class="kpi-card__sub">${s.totalItemsRequested} piezas solicitadas</p>
    </div>
    <div class="kpi-card">
      <p class="kpi-card__label">Por atender / confirmar</p>
      <p class="kpi-card__value">${s.pendingOrdersCount}</p>
      <p class="kpi-card__sub">Subtotal: ${formatMXN(s.pendingSubtotal)}</p>
    </div>
    <div class="kpi-card">
      <p class="kpi-card__label">Pagados / en proceso</p>
      <p class="kpi-card__value">${s.paidOrCompletedCount}</p>
      <p class="kpi-card__sub">${s.scheduledDeliveriesCount || 0} agendados en calendario</p>
    </div>
    <div class="kpi-card">
      <p class="kpi-card__label">Ingresos confirmados</p>
      <p class="kpi-card__value">${formatMXN(s.totalRevenueConfirmed)}</p>
      <p class="kpi-card__sub">Pedidos pagados o enviados</p>
    </div>
    <div class="kpi-card">
      <p class="kpi-card__label">Catálogo activo</p>
      <p class="kpi-card__value">${s.totalProducts}</p>
      <p class="kpi-card__sub">${s.outOfStockCount} agotados</p>
    </div>
  `;

  const topEl = document.getElementById('dashboard-top-products');
  if (!d.topProducts || d.topProducts.length === 0) {
    topEl.innerHTML = `<p class="muted">Cuando lleguen o registres tus primeros pedidos, aquí verás los productos más solicitados.</p>`;
  } else {
    const maxUnits = Math.max(...d.topProducts.map((p) => p.units), 1);
    topEl.innerHTML = `
      <div class="rank-list">
        ${d.topProducts
          .map((item) => {
            const pct = Math.round((item.units / maxUnits) * 100);
            return `
              <div class="rank-item">
                <img src="${escapeHtml(item.image || '/assets/brand/ucqv-monogram-dark.png')}" alt="${escapeHtml(item.name)}" class="rank-item__img" />
                <div>
                  <strong>${escapeHtml(item.name)}</strong>
                  <div class="muted small">${item.ordersCount} ${item.ordersCount === 1 ? 'pedido' : 'pedidos'} · ${formatMXN(item.subtotal)}</div>
                  <div class="rank-item__bar-track">
                    <div class="rank-item__bar-fill" style="width: ${pct}%"></div>
                  </div>
                </div>
                <strong>${item.units} pzas</strong>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  document.getElementById('dashboard-statuses').innerHTML = d.statusBreakdown
    .map(
      (st) => `
      <div class="status-row">
        <span>${escapeHtml(st.label)}</span>
        <strong>${st.count}</strong>
      </div>
    `
    )
    .join('');

  const recentEl = document.getElementById('dashboard-recent-orders');
  if (!d.recentOrders || d.recentOrders.length === 0) {
    recentEl.innerHTML = `<p class="muted">Todavía no hay pedidos registrados. Puedes crear uno manual con <strong>+ Nuevo pedido</strong> o probar desde el catálogo público.</p>`;
  } else {
    recentEl.innerHTML = d.recentOrders
      .map((order) => {
        const statusLabel = getLabel(state.statuses, order.status);
        return `
          <div class="status-row">
            <div>
              <strong>#${escapeHtml(order.folio)}</strong> · ${escapeHtml(order.customer.name)}
              <div class="muted small">
                ${escapeHtml(order.formattedDate)} · ${order.totalQuantity} pzas
                ${order.deliveryDate ? `· Entrega: ${escapeHtml(formatShortDate(order.deliveryDate))}` : ''}
              </div>
            </div>
            <div style="text-align: right">
              <div><strong>${formatMXN(order.finalTotal ?? order.subtotal)}</strong></div>
              <span class="pill">${escapeHtml(statusLabel)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  const stockEl = document.getElementById('dashboard-low-stock');
  if (!d.lowStockProducts || d.lowStockProducts.length === 0) {
    stockEl.innerHTML = `<p class="muted">Todos tus productos tienen buen nivel de stock.</p>`;
  } else {
    stockEl.innerHTML = d.lowStockProducts
      .map(
        (p) => `
        <div class="status-row">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <div class="muted small">${escapeHtml(p.code)}</div>
          </div>
          <span class="pill ${p.stock === 0 ? 'pill--danger' : 'pill--warn'}">
            ${p.stock === 0 ? 'Agotado (0)' : `Quedan ${p.stock}`}
          </span>
        </div>
      `
      )
      .join('');
  }
}

// ============================================================================
// RENDER: PEDIDOS
// ============================================================================

function renderOrdersFilters() {
  const select = document.getElementById('orders-status-filter');
  const current = select.value || 'all';
  select.innerHTML = `<option value="all">Todos los estados</option>${state.statuses
    .map((s) => `<option value="${escapeHtml(s.key)}">${escapeHtml(s.label)}</option>`)
    .join('')}`;
  select.value = current;
}

function getCalendarGroup(statusKey) {
  if (statusKey === 'pagado_parcialmente') return 'partial';
  if (statusKey === 'pagado' || statusKey === 'en_preparacion') return 'paid';
  if (statusKey === 'enviado') return 'shipped';
  if (statusKey === 'entregado') return 'delivered';
  return 'unconfirmed';
}

function getStatusPillClass(statusKey) {
  return `pill--${getCalendarGroup(statusKey)}`;
}

function getCalendarChipClass(statusKey) {
  return `cal-chip--${getCalendarGroup(statusKey)}`;
}

function getCalendarGroupLabel(statusKey) {
  const group = getCalendarGroup(statusKey);
  if (group === 'partial') return 'Confirmado · Pagado parcialmente';
  if (group === 'paid') return 'Pagado completamente';
  if (group === 'shipped') return 'Enviado';
  if (group === 'delivered') return 'Entregado';
  return 'Pedido sin confirmar';
}

function formatAdminCustomSelection(cs) {
  if (!cs || typeof cs !== 'object') return '';
  if (cs.mode === 'in_stock_photo') {
    return cs.referenceLabel
      ? `Diseño en stock (tal cual): ${cs.referenceLabel}`
      : 'Diseño en stock (tal cual)';
  }
  const parts = [];
  if (cs.madeToOrder) parts.push('Sobre pedido');
  if (Array.isArray(cs.fields) && cs.fields.length > 0) {
    for (const f of cs.fields) {
      if (f?.label && f?.value) parts.push(`${f.label}: ${f.value}`);
    }
  } else {
    if (cs.beadColor) parts.push(`Cuentas: ${cs.beadColor}`);
    if (cs.wristSize) parts.push(`Canilla aprox.: ${cs.wristSize}`);
  }
  if (cs.referenceLabel) parts.push(`Ref.: ${cs.referenceLabel}`);
  if (cs.notes) parts.push(cs.notes);
  return parts.length > 0 ? `Personalizado · ${parts.join(' · ')}` : '';
}

function renderOrders() {
  const query = (document.getElementById('orders-search').value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('orders-status-filter').value || 'all';

  const filtered = state.orders.filter((order) => {
    if (statusFilter !== 'all' && order.status !== statusFilter) return false;
    if (!query) return true;
    const haystack = [
      order.folio,
      order.customer?.name,
      order.customer?.instagram,
      order.customer?.phone,
      order.customer?.email,
      order.customer?.city,
      order.source,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const container = document.getElementById('orders-list');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p class="muted">No hay pedidos que coincidan con este filtro. Puedes registrar uno con <strong>+ Nuevo pedido manual</strong>.</p></div>`;
    return;
  }

  container.innerHTML = filtered
    .map((order) => {
      const statusLabel = getLabel(state.statuses, order.status);
      const sourceLabel = getLabel(state.orderSources, order.source || 'catalogo', 'Catálogo web');
      const deliveryMethodLabel = getLabel(
        state.deliveryMethods,
        order.deliveryMethod || 'por_confirmar',
        'Por confirmar'
      );
      const igClean = (order.customer?.instagram || '').replace(/^@/, '');
      const igHref = igClean ? `https://www.instagram.com/${encodeURIComponent(igClean)}/` : '';

      const todayIso = getTodayIso();
      const prodOverdue =
        Boolean(order.productionDate) &&
        !order.productionDone &&
        order.status !== 'entregado' &&
        order.productionDate < todayIso;

      return `
        <article class="order-card" data-folio="${escapeHtml(order.folio)}">
          <div class="order-card__head">
            <div>
              <h3 class="order-card__folio">Pedido #${escapeHtml(order.folio)}</h3>
              <span class="muted small">${escapeHtml(order.formattedDate)} · Origen: ${escapeHtml(sourceLabel)}</span>
              <div class="order-schedule-pills">
                ${
                  order.customer?.requestedDate
                    ? `<span class="cal-chip ${getCalendarChipClass(order.status)}">Clienta pidió para: ${escapeHtml(formatShortDate(order.customer.requestedDate))}</span>`
                    : ''
                }
                ${
                  order.productionDate
                    ? `<span class="cal-chip ${order.productionDone ? 'cal-chip--prod-done' : 'cal-chip--prod'}">${order.productionDone ? '✓ Producción lista' : '🧶 Producción'}: ${escapeHtml(formatShortDate(order.productionDate))}</span>`
                    : ''
                }
                ${
                  prodOverdue
                    ? `<span class="pill pill--danger">Producción atrasada</span>`
                    : ''
                }
                ${
                  order.deliveryDate
                    ? `<span class="cal-chip ${getCalendarChipClass(order.status)}">Entrega: ${escapeHtml(formatShortDate(order.deliveryDate))}${order.deliveryTime ? ` · ${escapeHtml(order.deliveryTime)}` : ''} · ${escapeHtml(deliveryMethodLabel)}</span>`
                    : ''
                }
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <span class="pill ${getStatusPillClass(order.status)}">${escapeHtml(statusLabel)}</span>
              <button type="button" class="btn btn--danger btn--sm" data-delete-order="${escapeHtml(order.folio)}">
                Eliminar
              </button>
            </div>
          </div>

          <div class="order-card__grid">
            <div>
              <p class="order-card__section-title">Productos solicitados</p>
              <ul class="order-card__items">
                ${(order.items || [])
                  .map(
                    (item) => `
                  <li>
                    <span>
                      ${item.quantity} × ${escapeHtml(item.name)} <span class="muted">(${escapeHtml(item.code)})</span>
                      ${item.variantChoice?.name ? `<div class="muted small">↳ Modelo: <strong>${escapeHtml(item.variantChoice.name)}</strong></div>` : ''}
                      ${item.customSelection ? `<div class="muted small">↳ <strong>${escapeHtml(formatAdminCustomSelection(item.customSelection))}</strong></div>` : ''}
                      ${item.pouchChoice?.name ? `<div class="muted small">↳ Incluye monedero: <strong>${escapeHtml(item.pouchChoice.name)}</strong></div>` : ''}
                    </span>
                    <strong>${formatMXN(item.lineSubtotal)}</strong>
                  </li>
                `
                  )
                  .join('')}
              </ul>
              <div class="status-row">
                <span>Subtotal productos</span>
                <strong>${formatMXN(order.subtotal)}</strong>
              </div>
              ${
                order.shippingCost !== null && order.shippingCost !== undefined
                  ? `<div class="status-row">
                      <span>Envío cotizado</span>
                      <span>${formatMXN(order.shippingCost)}</span>
                    </div>
                    <div class="status-row">
                      <strong>Total final</strong>
                      <strong>${formatMXN(order.finalTotal ?? order.subtotal + order.shippingCost)}</strong>
                    </div>`
                  : `<div class="muted small">Envío y total final pendientes de confirmar</div>`
              }
            </div>

            <div>
              <p class="order-card__section-title">Datos de contacto</p>
              <div class="order-card__contact">
                <span><strong>Nombre:</strong> ${escapeHtml(order.customer?.name)}</span>
                ${order.customer?.phone ? `<span><strong>Teléfono:</strong> ${escapeHtml(order.customer.phone)}</span>` : ''}
                ${order.customer?.email ? `<span><strong>Correo:</strong> ${escapeHtml(order.customer.email)}</span>` : ''}
                ${
                  order.customer?.instagram
                    ? `<span><strong>Instagram:</strong> <a href="${igHref}" target="_blank" rel="noopener noreferrer" class="link-btn">${escapeHtml(order.customer.instagram)} ↗</a></span>`
                    : ''
                }
                ${order.customer?.city ? `<span><strong>Ciudad:</strong> ${escapeHtml(order.customer.city)}</span>` : ''}
                ${order.customer?.requestedDate ? `<span><strong>Fecha solicitada por clienta:</strong> ${escapeHtml(formatLongDate(order.customer.requestedDate))}</span>` : ''}
                ${order.customer?.customization ? `<span><strong>Personalización:</strong> ${escapeHtml(order.customer.customization)}</span>` : ''}
                ${order.customer?.notes ? `<span><strong>Notas cliente:</strong> ${escapeHtml(order.customer.notes)}</span>` : ''}
              </div>
            </div>
          </div>

          <!-- Programación de producción y entrega -->
          <div class="order-card__schedule-grid">
            <div class="field">
              <span>Fecha de producción</span>
              <input type="date" class="input js-order-prod-date" value="${escapeHtml(order.productionDate || '')}" />
              <label class="checkbox-row prod-done-toggle">
                <input type="checkbox" class="js-order-prod-done" ${order.productionDone ? 'checked' : ''} />
                <span>${order.productionDone ? 'Producción lista ✓' : 'Marcar producción lista'}</span>
              </label>
            </div>
            <label class="field">
              <span>Fecha de entrega${!order.deliveryDate && order.customer?.requestedDate ? ` (pidió ${escapeHtml(formatShortDate(order.customer.requestedDate))})` : ''}</span>
              <input type="date" class="input js-order-delivery-date" value="${escapeHtml(order.deliveryDate || order.customer?.requestedDate || '')}" />
            </label>
            <label class="field">
              <span>Modalidad de entrega</span>
              <select class="input js-order-delivery-method">
                ${state.deliveryMethods
                  .map(
                    (m) =>
                      `<option value="${escapeHtml(m.key)}" ${m.key === (order.deliveryMethod || 'por_confirmar') ? 'selected' : ''}>${escapeHtml(m.label)}</option>`
                  )
                  .join('')}
              </select>
            </label>
            <label class="field">
              <span>Hora / horario</span>
              <input
                type="text"
                class="input js-order-delivery-time"
                placeholder="Ej. 4:00 pm"
                value="${escapeHtml(order.deliveryTime || '')}"
              />
            </label>
          </div>

          <div class="order-card__controls">
            <label class="field">
              <span>Estado del pedido</span>
              <select class="input js-order-status">
                ${state.statuses
                  .map(
                    (st) =>
                      `<option value="${escapeHtml(st.key)}" ${st.key === order.status ? 'selected' : ''}>${escapeHtml(st.label)}</option>`
                  )
                  .join('')}
              </select>
            </label>

            <label class="field">
              <span>Envío (MXN)</span>
              <input
                type="number"
                min="0"
                step="1"
                class="input js-order-shipping"
                placeholder="Por confirmar"
                value="${order.shippingCost ?? ''}"
              />
            </label>

            <label class="field">
              <span>Notas internas UCQV (pago, guía, dirección)</span>
              <input
                type="text"
                class="input js-order-notes"
                placeholder="Ej. Pagó transferencia · Guía Estafeta..."
                value="${escapeHtml(order.ownerNotes || '')}"
              />
            </label>

            <button type="button" class="btn btn--primary js-save-order">
              Guardar
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

// ============================================================================
// RENDER: CALENDARIO DE PRODUCCIÓN Y ENTREGAS
// ============================================================================

function collectCalendarEvents() {
  const eventsByDate = new Map();

  function addEvent(dateStr, event) {
    if (!dateStr) return;
    if (!eventsByDate.has(dateStr)) eventsByDate.set(dateStr, []);
    eventsByDate.get(dateStr).push(event);
  }

  for (const order of state.orders) {
    if (order.productionDate) {
      addEvent(order.productionDate, {
        type: 'prod',
        date: order.productionDate,
        order,
      });
    }
    if (order.deliveryDate) {
      addEvent(order.deliveryDate, {
        type: 'delivery',
        date: order.deliveryDate,
        order,
      });
    } else if (order.customer?.requestedDate) {
      // Si la clienta indicó una fecha deseada, aparece automáticamente en el calendario
      addEvent(order.customer.requestedDate, {
        type: 'requested',
        date: order.customer.requestedDate,
        order,
      });
    }
  }

  return eventsByDate;
}

function renderCalendar() {
  const monthLabel = new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(state.calYear, state.calMonth, 1));
  document.getElementById('calendar-month-label').textContent = monthLabel;

  const eventsByDate = collectCalendarEvents();
  const todayIso = getTodayIso();

  const firstDay = new Date(state.calYear, state.calMonth, 1);
  // Lunes = 0 ... Domingo = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push('<div class="cal-cell cal-cell--empty"></div>');
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${state.calYear}-${String(state.calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const events = eventsByDate.get(iso) || [];
    const classes = ['cal-cell'];
    if (iso === todayIso) classes.push('cal-cell--today');
    if (iso === state.selectedDate) classes.push('cal-cell--selected');

    const chipsHtml = events
      .slice(0, 3)
      .map((ev) => {
        const isProdDone = ev.type === 'prod' && Boolean(ev.order.productionDone);
        const prefix =
          ev.type === 'prod'
            ? isProdDone
              ? '✓ Prod'
              : '🧶 Prod'
            : ev.type === 'requested'
              ? 'Solicitada'
              : 'Entrega';
        const chipClass =
          ev.type === 'prod'
            ? isProdDone
              ? 'cal-chip--prod-done'
              : 'cal-chip--prod'
            : getCalendarChipClass(ev.order.status);
        return `
        <span class="cal-chip ${chipClass}" title="${escapeHtml(isProdDone ? 'Producción lista' : getCalendarGroupLabel(ev.order.status))} · #${escapeHtml(ev.order.folio)}">
          ${prefix} · #${escapeHtml(ev.order.folio)}
        </span>
      `;
      })
      .join('');
    const moreHtml =
      events.length > 3 ? `<span class="muted small">+${events.length - 3} más</span>` : '';

    cells.push(`
      <button type="button" class="${classes.join(' ')}" data-cal-date="${iso}">
        <span class="cal-cell__num">${day}</span>
        ${chipsHtml}
        ${moreHtml}
      </button>
    `);
  }

  document.getElementById('calendar-grid').innerHTML = cells.join('');
  renderCalendarDayDetail(eventsByDate);
  renderCalendarLists();
}

function renderCalendarDayDetail(eventsByDate) {
  const iso = state.selectedDate;
  document.getElementById('calendar-day-title').textContent = iso
    ? formatLongDate(iso)
    : 'Agenda del día';

  const events = eventsByDate.get(iso) || [];
  const container = document.getElementById('calendar-day-detail');

  if (events.length === 0) {
    container.innerHTML = `<p class="muted">No hay producción ni entregas programadas para este día. Puedes asignar esta fecha desde <strong>Pedidos</strong> o crear un pedido nuevo.</p>`;
    return;
  }

  container.innerHTML = events
    .map((ev) => {
      const o = ev.order;
      const statusLabel = getLabel(state.statuses, o.status);
      const deliveryLabel = getLabel(state.deliveryMethods, o.deliveryMethod || 'por_confirmar');
      const isProdDone = ev.type === 'prod' && Boolean(o.productionDone);
      const eventTitle =
        ev.type === 'prod'
          ? isProdDone
            ? '✓ Producción lista'
            : '🧶 Producción / Preparación'
          : ev.type === 'requested'
            ? 'Fecha solicitada por clienta (por confirmar)'
            : `Entrega · ${deliveryLabel}`;
      const eventChipClass =
        ev.type === 'prod'
          ? isProdDone
            ? 'cal-chip--prod-done'
            : 'cal-chip--prod'
          : getCalendarChipClass(o.status);
      const igClean = (o.customer?.instagram || '').replace(/^@/, '');
      const igHref = igClean
        ? `https://www.instagram.com/${encodeURIComponent(igClean)}/`
        : '';
      return `
        <div class="cal-agenda-card" data-cal-folio="${escapeHtml(o.folio)}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
            <span class="cal-chip ${eventChipClass}">
              ${escapeHtml(eventTitle)}
            </span>
            <span class="pill ${getStatusPillClass(o.status)}">${escapeHtml(statusLabel)}</span>
          </div>
          <strong>#${escapeHtml(o.folio)} · ${escapeHtml(o.customer?.name)}</strong>
          <div class="muted small" style="margin-top:2px;">
            ${o.customer?.phone ? `Tel: ${escapeHtml(o.customer.phone)}` : ''}
            ${o.customer?.instagram ? `${o.customer?.phone ? ' · ' : ''}<a href="${igHref}" target="_blank" rel="noopener noreferrer" class="link-btn">${escapeHtml(o.customer.instagram)} ↗</a>` : ''}
            ${o.customer?.city ? ` · ${escapeHtml(o.customer.city)}` : ''}
          </div>
          ${ev.type === 'delivery' && o.deliveryTime ? `<div class="small" style="margin-top:4px;"><strong>Horario:</strong> ${escapeHtml(o.deliveryTime)}</div>` : ''}
          <ul class="order-card__items" style="margin: 8px 0;">
            ${(o.items || [])
              .map((it) => {
                const extras = [];
                if (it.variantChoice?.name) extras.push(`Modelo: ${escapeHtml(it.variantChoice.name)}`);
                if (it.customSelection) {
                  const csText = formatAdminCustomSelection(it.customSelection);
                  if (csText) extras.push(escapeHtml(csText));
                }
                if (it.pouchChoice?.name) extras.push(`Monedero: ${escapeHtml(it.pouchChoice.name)}`);
                return `<li><span>${it.quantity} × ${escapeHtml(it.name)}${extras.length ? ` <span class="muted">(${extras.join(' · ')})</span>` : ''}</span><span>${formatMXN(it.lineSubtotal)}</span></li>`;
              })
              .join('')}
          </ul>
          ${o.customer?.customization ? `<div class="small" style="margin-top:4px;"><strong>Personalización:</strong> ${escapeHtml(o.customer.customization)}</div>` : ''}
          ${o.customer?.notes ? `<div class="small" style="margin-top:4px;"><strong>Nota de la clienta:</strong> ${escapeHtml(o.customer.notes)}</div>` : ''}
          ${o.ownerNotes ? `<div class="small muted" style="margin-top:4px;"><strong>Nota interna UCQV:</strong> ${escapeHtml(o.ownerNotes)}</div>` : ''}
          ${
            ev.type === 'prod'
              ? `<div style="margin-top:10px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding-top:8px; border-top:1px solid var(--border-subtle);">
                  <span class="small ${isProdDone ? 'muted' : ''}">
                    ${isProdDone ? '✓ Producción terminada (ya no marca atraso)' : 'Producción pendiente de terminar'}
                  </span>
                  <button
                    type="button"
                    class="btn ${isProdDone ? 'btn--outline' : 'btn--primary'} btn--sm js-cal-toggle-prod"
                    data-next-done="${isProdDone ? 'false' : 'true'}"
                  >
                    ${isProdDone ? 'Marcar como pendiente' : '✓ Marcar producción lista'}
                  </button>
                </div>`
              : ''
          }
          <div style="display:flex; gap:8px; align-items:center; margin-top:10px;">
            <select class="input js-cal-status" style="padding:6px 8px; font-size:0.8rem;">
              ${state.statuses
                .map((st) => `<option value="${escapeHtml(st.key)}" ${st.key === o.status ? 'selected' : ''}>${escapeHtml(st.label)}</option>`)
                .join('')}
            </select>
            <button type="button" class="btn btn--primary btn--sm js-cal-save-status">
              Actualizar
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderCalendarLists() {
  const todayIso = getTodayIso();
  const upcoming = [];

  for (const order of state.orders) {
    if (order.status === 'entregado') continue;
    if (order.productionDate && !order.productionDone) {
      upcoming.push({ date: order.productionDate, type: 'prod', order });
    }
    if (order.deliveryDate) {
      upcoming.push({ date: order.deliveryDate, type: 'delivery', order });
    } else if (order.customer?.requestedDate) {
      upcoming.push({ date: order.customer.requestedDate, type: 'requested', order });
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));

  const upcomingEl = document.getElementById('calendar-upcoming');
  if (upcoming.length === 0) {
    upcomingEl.innerHTML = `<p class="muted">Aún no hay fechas de producción o entrega agendadas.</p>`;
  } else {
    upcomingEl.innerHTML = upcoming
      .slice(0, 12)
      .map((item) => {
        const isPast = item.date < todayIso;
        const typeLabel =
          item.type === 'prod'
            ? '🧶 Producción'
            : item.type === 'requested'
              ? 'Solicitada'
              : 'Entrega';
        const chipClass =
          item.type === 'prod'
            ? 'cal-chip--prod'
            : getCalendarChipClass(item.order.status);
        return `
          <div class="status-row">
            <div>
              <span class="cal-chip ${chipClass}">
                ${typeLabel} · ${escapeHtml(formatShortDate(item.date))} · ${escapeHtml(getCalendarGroupLabel(item.order.status))}
              </span>
              ${isPast ? '<span class="pill pill--danger" style="margin-left:6px">Atrasado</span>' : ''}
              <div style="margin-top:4px">
                <strong>#${escapeHtml(item.order.folio)}</strong> · ${escapeHtml(item.order.customer?.name)}
                <span class="muted small">(${item.order.totalQuantity} pzas)</span>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              ${
                item.type === 'prod'
                  ? `<button type="button" class="btn btn--outline btn--sm js-quick-prod-done" data-folio="${escapeHtml(item.order.folio)}">✓ Lista</button>`
                  : ''
              }
              <button type="button" class="link-btn js-jump-date" data-date="${item.date}">
                Ver día →
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  const unscheduled = state.orders.filter(
    (o) =>
      o.status !== 'entregado' &&
      !o.deliveryDate &&
      !o.productionDate &&
      !o.customer?.requestedDate
  );
  const unscheduledEl = document.getElementById('calendar-unscheduled');
  if (unscheduled.length === 0) {
    unscheduledEl.innerHTML = `<p class="muted">¡Excelente! Todos tus pedidos activos ya tienen fecha asignada.</p>`;
  } else {
    unscheduledEl.innerHTML = unscheduled
      .map(
        (o) => `
        <div class="status-row">
          <div>
            <strong>#${escapeHtml(o.folio)}</strong> · ${escapeHtml(o.customer?.name)}
            <div class="muted small">${escapeHtml(getLabel(state.statuses, o.status))} · ${formatMXN(o.finalTotal ?? o.subtotal)}</div>
          </div>
          <button type="button" class="link-btn js-open-order-search" data-folio="${escapeHtml(o.folio)}">
            Asignar fecha →
          </button>
        </div>
      `
      )
      .join('');
  }
}

// ============================================================================
// MODAL: NUEVO PEDIDO MANUAL
// ============================================================================

function openManualOrderModal(prefillDeliveryDate = '') {
  state.manualOrderItems = [];
  document.getElementById('manual-order-form').reset();

  const prodSelect = document.getElementById('mo-product-select');
  prodSelect.innerHTML = [...(state.catalog.products || [])]
    .sort(compareAdminProducts)
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.code)}) — ${formatMXN(p.price)}</option>`
    )
    .join('');

  const statusSelect = document.getElementById('mo-status');
  statusSelect.innerHTML = state.statuses
    .map(
      (st) =>
        `<option value="${escapeHtml(st.key)}" ${st.key === 'pedido_recibido' ? 'selected' : ''}>${escapeHtml(st.label)}</option>`
    )
    .join('');

  const methodSelect = document.getElementById('mo-delivery-method');
  methodSelect.innerHTML = state.deliveryMethods
    .map((m) => `<option value="${escapeHtml(m.key)}">${escapeHtml(m.label)}</option>`)
    .join('');

  if (prefillDeliveryDate) {
    document.getElementById('mo-delivery-date').value = prefillDeliveryDate;
  }

  renderManualOrderItems();
  document.getElementById('manual-order-modal').classList.remove('hidden');
  focusModalCard('manual-order-modal');
  state.modalSnapshots.manualOrder = getManualOrderSnapshot();
  saveOpenModalState({ type: 'manualOrder', prefillDeliveryDate: prefillDeliveryDate || '' });
}

function closeManualOrderModal() {
  document.getElementById('manual-order-modal').classList.add('hidden');
  state.modalSnapshots.manualOrder = '';
  clearOpenModalState();
}

async function requestCloseManualOrderModal() {
  if (!isModalOpen('manual-order-modal')) return;
  if (isManualOrderModalDirty()) {
    const ok = await askConfirmModal({
      eyebrow: 'Pedido sin guardar',
      title: '¿Salir sin registrar este pedido?',
      message: 'Ya capturaste datos o productos en este pedido manual. Si sales ahora, se perderán.',
      confirmLabel: 'Salir sin guardar',
      cancelLabel: 'Seguir editando',
    });
    if (!ok) return;
  }
  closeManualOrderModal();
}

function renderManualOrderItems() {
  const listEl = document.getElementById('mo-items-list');
  const subtotal = state.manualOrderItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  document.getElementById('mo-subtotal').textContent = formatMXN(subtotal);

  if (state.manualOrderItems.length === 0) {
    listEl.innerHTML = `<p class="muted small" style="margin:4px 0;">Aún no has agregado productos a este pedido.</p>`;
    return;
  }

  listEl.innerHTML = state.manualOrderItems
    .map(
      (item, idx) => `
      <div class="manual-item-row">
        <span><strong>${item.quantity} ×</strong> ${escapeHtml(item.name)} <span class="muted">(${formatMXN(item.price)} c/u)</span></span>
        <div style="display:flex; align-items:center; gap:10px;">
          <strong>${formatMXN(item.price * item.quantity)}</strong>
          <button type="button" class="link-btn js-mo-remove" data-index="${idx}">Quitar</button>
        </div>
      </div>
    `
    )
    .join('');
}

// ============================================================================
// RENDER: PRODUCTOS Y STOCK
// ============================================================================

function compareAdminProducts(a, b) {
  const salesDiff = (Number(b?.salesCount) || 0) - (Number(a?.salesCount) || 0);
  if (salesDiff !== 0) return salesDiff;
  const codeA = String(a?.code || '').trim();
  const codeB = String(b?.code || '').trim();
  if (codeA && codeB) {
    const codeDiff = codeA.localeCompare(codeB, 'es', {
      numeric: true,
      sensitivity: 'base',
    });
    if (codeDiff !== 0) return codeDiff;
  } else if (codeA || codeB) {
    return codeA ? -1 : 1;
  }
  return String(a?.name || '').localeCompare(String(b?.name || ''), 'es', {
    sensitivity: 'base',
  });
}

function renderProductsFilters() {
  const select = document.getElementById('products-category-filter');
  const savedCat = sessionStorage.getItem('ucqv_admin_prod_cat') || 'todos';
  const current = select.dataset.initialized ? select.value || 'todos' : savedCat;
  select.innerHTML = (state.catalog.categories || [])
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`)
    .join('');
  const exists = Array.from(select.options).some((opt) => opt.value === current);
  select.value = exists ? current : 'todos';
  select.dataset.initialized = '1';
}

function renderProducts() {
  const query = (document.getElementById('products-search').value || '').trim().toLowerCase();
  const cat = document.getElementById('products-category-filter').value || 'todos';

  const filtered = [...(state.catalog.products || [])]
    .sort(compareAdminProducts)
    .filter((p) => {
      if (cat !== 'todos' && p.category !== cat) return false;
      if (!query) return true;
      return `${p.name} ${p.code}`.toLowerCase().includes(query);
    });

  const container = document.getElementById('products-list');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p class="muted">No se encontraron productos.</p></div>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const catLabel =
        state.catalog.categories.find((c) => c.id === p.category)?.label || p.category;
      const stockNum = Number(p.stock) || 0;
      const customInStockCount = Array.isArray(p.customizationImages)
        ? p.customizationImages.filter((c) => c && c.inStock && (Number(c.stock) || 0) > 0).length
        : 0;
      const isMadeToOrderOnly =
        Boolean(p.available) && stockNum === 0 && customInStockCount === 0 && Boolean(p.allowMadeToOrder);
      const statusClass = !p.available
        ? 'pill--danger'
        : isMadeToOrderOnly
          ? 'pill--partial'
          : stockNum === 0 && customInStockCount === 0
            ? 'pill--danger'
            : stockNum <= 2 && customInStockCount === 0
              ? 'pill--warn'
              : 'pill--ok';
      const photosCount = Array.isArray(p.images) && p.images.length > 0 ? p.images.length : 1;
      const customImgsCount = Array.isArray(p.customizationImages) ? p.customizationImages.length : 0;
      const variants = Array.isArray(p.variants) ? p.variants : [];
      const hasVariants = variants.length > 0;
      const salesCount = Number(p.salesCount) || 0;

      return `
        <article class="prod-card" data-product-id="${escapeHtml(p.id)}">
          <div class="prod-card__top">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="prod-card__img" />
            <div>
              <h3 class="prod-card__name">${escapeHtml(p.name)}</h3>
              <div class="muted small">${escapeHtml(p.code)} · ${escapeHtml(catLabel)}</div>
              <div style="margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap;">
                ${p.hiddenFromCatalog ? '<span class="pill pill--partial">Borrador (oculto)</span>' : ''}
                ${salesCount > 0 ? `<span class="pill pill--paid">★ ${salesCount} ${salesCount === 1 ? 'vendido' : 'vendidos'}</span>` : ''}
                <span class="pill ${statusClass}">
                  ${!p.available ? 'Agotado' : isMadeToOrderOnly ? 'Sobre pedido' : stockNum > 0 ? `Stock: ${stockNum}` : `${customInStockCount} en stock`}
                </span>
                ${p.allowMadeToOrder && !isMadeToOrderOnly ? '<span class="pill pill--partial">Acepta sobre pedido</span>' : ''}
                ${hasVariants ? `<span class="pill pill--paid">${variants.length} modelos</span>` : ''}
                ${photosCount > 1 ? `<span class="pill">${photosCount} fotos</span>` : ''}
                ${p.includesPouch ? '<span class="pill pill--shipped">Incluye monedero</span>' : ''}
                ${p.customizable ? `<span class="pill pill--partial">Personalizable${customImgsCount > 0 ? ` · ${customImgsCount}` : ''}</span>` : ''}
                ${p.customRequireWristSize ? '<span class="pill">Pide canilla</span>' : ''}
              </div>
            </div>
          </div>

          ${
            hasVariants
              ? `<div class="prod-variants-summary">
                  ${variants
                    .map(
                      (v) =>
                        `<span class="pill ${!v.available || (Number(v.stock) || 0) === 0 ? 'pill--danger' : 'pill--ok'}">${escapeHtml(v.name)}: ${!v.available || (Number(v.stock) || 0) === 0 ? 'Agotado' : v.stock}</span>`
                    )
                    .join('')}
                </div>`
              : ''
          }

          ${
            hasVariants
              ? `<div class="prod-card__footer" style="border-top: 1px solid var(--border-subtle); padding-top: 12px;">
                  <span class="muted small">Gestiona stock/foto por modelo en Editar todo</span>
                  <button type="button" class="btn btn--primary btn--sm js-edit-product">
                    Editar modelos
                  </button>
                </div>`
              : `<div class="prod-card__quick">
                  <label>
                    Precio ($)
                    <input type="number" min="0" step="1" class="js-quick-price" value="${Number(p.price) || 0}" />
                  </label>
                  <label>
                    Stock
                    <input type="number" min="0" step="1" class="js-quick-stock" value="${stockNum}" />
                  </label>
                  <button type="button" class="btn btn--primary btn--sm js-quick-save">
                    Guardar
                  </button>
                </div>

                <div class="prod-card__footer">
                  <span class="muted small">${escapeHtml((p.details || p.description || '').slice(0, 42))}</span>
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${
                      p.hiddenFromCatalog
                        ? '<button type="button" class="btn btn--primary btn--sm js-publish-product">Publicar</button>'
                        : ''
                    }
                    <button type="button" class="btn btn--outline btn--sm js-edit-product">
                      Editar todo
                    </button>
                  </div>
                </div>`
          }
        </article>
      `;
    })
    .join('');
}

function renderProductGalleryEditor() {
  const wrap = document.getElementById('prod-gallery-editor');
  if (state.draftProductImages.length === 0) {
    wrap.innerHTML = `<p class="muted small" style="margin:0;">Aún no has agregado fotos. Toca <strong>+ Agregar foto(s)</strong> para subir una o varias imágenes.</p>`;
    return;
  }
  wrap.innerHTML = state.draftProductImages
    .map(
      (url, idx) => `
      <div class="admin-gallery-item">
        <div class="admin-gallery-item__img-wrap">
          <img src="${escapeHtml(url)}" alt="Foto ${idx + 1}" />
          ${idx === 0 ? '<span class="admin-gallery-item__cover">Portada</span>' : ''}
        </div>
        <div class="admin-gallery-item__actions">
          ${
            idx > 0
              ? `<button type="button" class="link-btn js-make-cover" data-index="${idx}" style="font-size:0.72rem;">Portada</button>`
              : '<span class="muted small">Principal</span>'
          }
          <button type="button" class="link-btn js-remove-prod-img" data-index="${idx}" style="font-size:0.72rem; color:var(--rose-deep);">Quitar</button>
        </div>
      </div>
    `
    )
    .join('');
}

function renderPouchNoteBox() {
  const checked = document.getElementById('prod-includes-pouch').checked;
  document.getElementById('prod-pouch-note-box').classList.toggle('hidden', !checked);
}

function renderMadeToOrderBox() {
  const checked = document.getElementById('prod-allow-made-to-order').checked;
  document.getElementById('prod-made-to-order-box').classList.toggle('hidden', !checked);
}

function renderVariantsEditor() {
  const box = document.getElementById('prod-variants-box');
  const enabled = document.getElementById('prod-has-variants').checked;
  box.classList.toggle('hidden', !enabled);
  if (!enabled) return;

  const wrap = document.getElementById('prod-variants-editor');
  if (state.draftVariants.length === 0) {
    wrap.innerHTML = `<p class="muted small" style="margin:0;">Agrega al menos 2 modelos (por ejemplo "Modelo 1" y "Modelo 2") con su foto e inventario individual.</p>`;
    return;
  }

  wrap.innerHTML = state.draftVariants
    .map((v, idx) => {
      const thumb = v.image || state.draftProductImages[0] || '/assets/brand/ucqv-monogram-dark.png';
      const isOut = !v.available || (Number(v.stock) || 0) === 0;
      return `
        <div class="variant-row" data-v-index="${idx}">
          <div class="variant-row__photo">
            <img src="${escapeHtml(thumb)}" alt="${escapeHtml(v.name || `Modelo ${idx + 1}`)}" class="variant-row__thumb" />
            <label class="link-btn" style="font-size:0.72rem; cursor:pointer;">
              Foto
              <input type="file" accept="image/png,image/jpeg,image/webp" class="js-variant-file" data-v-index="${idx}" hidden />
            </label>
          </div>
          <div class="variant-row__fields">
            <div class="variant-row__grid">
              <label class="field">
                <span>Nombre del modelo *</span>
                <input type="text" class="input js-variant-name" data-v-index="${idx}" placeholder="Ej. Modelo Azul / Izquierdo" value="${escapeHtml(v.name || '')}" />
              </label>
              <label class="field">
                <span>Precio ($)</span>
                <input type="number" min="0" step="1" class="input js-variant-price" data-v-index="${idx}" value="${v.price ?? ''}" />
              </label>
              <label class="field">
                <span>Stock</span>
                <input type="number" min="0" step="1" class="input js-variant-stock" data-v-index="${idx}" value="${Number(v.stock) || 0}" />
              </label>
            </div>
            <div class="variant-row__foot">
              <label class="checkbox-row" style="font-size:0.78rem;">
                <input type="checkbox" class="js-variant-avail" data-v-index="${idx}" ${!isOut ? 'checked' : ''} />
                <span>${isOut ? 'Agotado (0 disponibles)' : 'Disponible'}</span>
              </label>
              <button type="button" class="link-btn js-remove-variant" data-v-index="${idx}" style="font-size:0.74rem; color:var(--rose-deep);">
                Quitar modelo
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

const CUSTOM_FIELD_PRESETS = {
  bead_color: {
    label: 'Color de las cuentas',
    type: 'text',
    required: true,
    placeholder: 'Ej. Azul cielo con perla, verde salvia, rosa palo...',
    options: [],
  },
  wrist_size: {
    label: 'Medida aproximada de tu canilla',
    type: 'wrist_size',
    required: true,
    placeholder: 'Ej. 15.5 cm, muñeca delgada ~15 cm',
    options: [],
  },
  clasp: {
    label: '¿Lleva broche?',
    type: 'choice',
    required: true,
    placeholder: '',
    options: ['Con broche', 'Sin broche'],
  },
  charm: {
    label: 'Dije o medalla',
    type: 'choice',
    required: false,
    placeholder: 'Ej. San Benito, Milagrosa, Cruz...',
    options: ['Medalla de San Benito', 'Medalla Milagrosa', 'Cruz', 'Sin dije'],
  },
  initial: {
    label: 'Inicial o nombre',
    type: 'text',
    required: false,
    placeholder: 'Ej. Inicial M, nombre María...',
    options: [],
  },
  other: {
    label: '',
    type: 'text',
    required: false,
    placeholder: 'Indica tu preferencia...',
    options: [],
  },
};

function renderCustomFieldsEditor() {
  const wrap = document.getElementById('prod-custom-fields-editor');
  if (!wrap) return;
  if (state.draftCustomFields.length === 0) {
    wrap.innerHTML = `<p class="muted small" style="margin:0;">Aún no agregas opciones específicas. Toca los botones de arriba (ej. <strong>+ Broche</strong>, <strong>+ Color de cuentas</strong>, <strong>+ Medida de canilla</strong>, <strong>+ Dije</strong>) para definir exactamente qué se personaliza en esta pieza.</p>`;
    return;
  }

  wrap.innerHTML = state.draftCustomFields
    .map((f, idx) => {
      const optsStr = Array.isArray(f.options) ? f.options.join(', ') : String(f.options || '');
      return `
        <div class="custom-field-row" data-cf-index="${idx}">
          <div class="custom-field-row__top">
            <label class="field">
              <span>Qué se personaliza *</span>
              <input
                type="text"
                class="input js-cf-label"
                data-cf-index="${idx}"
                placeholder="Ej. Color de cuentas, ¿Lleva broche?, Dije..."
                value="${escapeHtml(f.label || '')}"
              />
            </label>
            <label class="field">
              <span>Tipo de respuesta</span>
              <select class="input js-cf-type" data-cf-index="${idx}">
                <option value="text" ${f.type === 'text' ? 'selected' : ''}>Texto libre</option>
                <option value="choice" ${f.type === 'choice' ? 'selected' : ''}>Opciones a elegir</option>
                <option value="wrist_size" ${f.type === 'wrist_size' ? 'selected' : ''}>Medida de canilla</option>
                <option value="checkbox" ${f.type === 'checkbox' ? 'selected' : ''}>Sí / No (casilla)</option>
              </select>
            </label>
          </div>
          ${
            f.type === 'choice'
              ? `<label class="field">
                  <span>Opciones separadas por coma (la clienta elige una)</span>
                  <input
                    type="text"
                    class="input js-cf-options"
                    data-cf-index="${idx}"
                    placeholder="Ej. Con broche, Sin broche"
                    value="${escapeHtml(optsStr)}"
                  />
                </label>`
              : f.type === 'text'
                ? `<label class="field">
                    <span>Ejemplo / guía dentro del campo (opcional)</span>
                    <input
                      type="text"
                      class="input js-cf-placeholder"
                      data-cf-index="${idx}"
                      placeholder="Ej. Azul cielo, perla, dorado..."
                      value="${escapeHtml(f.placeholder || '')}"
                    />
                  </label>`
                : ''
          }
          <div class="custom-field-row__foot">
            <label class="checkbox-row" style="font-size:0.78rem;">
              <input type="checkbox" class="js-cf-required" data-cf-index="${idx}" ${f.required ? 'checked' : ''} />
              <span>Obligatorio para pedir personalizado</span>
            </label>
            <button type="button" class="link-btn js-cf-remove" data-cf-index="${idx}" style="font-size:0.74rem; color:var(--rose-deep);">
              Quitar opción
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderCustomGalleryEditor() {
  const box = document.getElementById('prod-custom-gallery-box');
  const isCustom = document.getElementById('prod-customizable').checked;
  box.classList.toggle('hidden', !isCustom);
  if (!isCustom) return;
  renderCustomFieldsEditor();

  const wrap = document.getElementById('prod-custom-gallery-editor');
  if (state.draftCustomImages.length === 0) {
    wrap.innerHTML = `<p class="muted small" style="margin:0;">Sin imágenes todavía. Sube fotos de medallas, colores o dijes para que tus clientas elijan.</p>`;
    return;
  }
  wrap.innerHTML = state.draftCustomImages
    .map(
      (entry, idx) => {
        const isInStock = Boolean(entry.inStock) && (Number(entry.stock) || 0) > 0;
        const stockVal = isInStock ? Number(entry.stock) || 1 : 0;
        return `
      <div class="admin-gallery-item">
        <div class="admin-gallery-item__img-wrap">
          <img src="${escapeHtml(entry.url)}" alt="${escapeHtml(entry.label || `Opción ${idx + 1}`)}" />
          ${isInStock ? `<span class="admin-gallery-item__cover" style="background:#566e4e;">En stock (${stockVal})</span>` : ''}
        </div>
        <input
          type="text"
          class="admin-gallery-item__caption js-custom-img-label"
          data-index="${idx}"
          placeholder="Ej. Azul cielo, Perla..."
          value="${escapeHtml(entry.label || '')}"
        />
        <div class="custom-img-stock-row">
          <label class="custom-img-stock-check">
            <input type="checkbox" class="js-custom-img-instock" data-index="${idx}" ${isInStock ? 'checked' : ''} />
            <span>En stock</span>
          </label>
          ${
            isInStock
              ? `<input type="number" min="1" step="1" class="custom-img-stock-qty js-custom-img-stock" data-index="${idx}" value="${stockVal}" aria-label="Stock disponible de esta foto" />`
              : ''
          }
        </div>
        <div class="admin-gallery-item__actions">
          <span class="muted" style="font-size:0.68rem;">${isInStock ? 'Pedir tal cual' : 'Inspiración'}</span>
          <button type="button" class="link-btn js-remove-custom-img" data-index="${idx}" style="font-size:0.72rem; color:var(--rose-deep);">Quitar</button>
        </div>
      </div>
    `;
      }
    )
    .join('');
}

function openProductModal(product = null) {
  const modal = document.getElementById('product-modal');
  const isNew = !product;
  document.getElementById('product-modal-title').textContent = isNew
    ? 'Agregar nuevo producto'
    : `Editar: ${product.name}`;

  const catSelect = document.getElementById('prod-category');
  const editableCategories = (state.catalog.categories || []).filter((c) => c.id !== 'todos');
  catSelect.innerHTML = editableCategories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`)
    .join('');

  document.getElementById('prod-id').value = product?.id || '';
  document.getElementById('prod-name').value = product?.name || '';
  document.getElementById('prod-code').value = product?.code || '';
  document.getElementById('prod-category').value =
    product?.category || editableCategories[0]?.id || 'rosarios';
  document.getElementById('prod-price').value = product?.price ?? 0;
  document.getElementById('prod-stock').value = product?.stock ?? 5;
  document.getElementById('prod-description').value = product?.description || '';
  document.getElementById('prod-details').value = product?.details || '';
  document.getElementById('prod-availability-label').value =
    product?.availabilityLabel || 'Disponible';
  document.getElementById('prod-custom-options').value =
    product?.customizationOptions || '';
  document.getElementById('prod-available').checked =
    product ? Boolean(product.available) : true;
  document.getElementById('prod-allow-made-to-order').checked = Boolean(
    product?.allowMadeToOrder
  );
  document.getElementById('prod-made-to-order-note').value =
    product?.madeToOrderNote || '';
  document.getElementById('prod-has-variants').checked =
    Array.isArray(product?.variants) && product.variants.length > 0;
  document.getElementById('prod-includes-pouch').checked = Boolean(product?.includesPouch);
  document.getElementById('prod-pouch-note').value = product?.pouchNote || '';
  document.getElementById('prod-customizable').checked = Boolean(product?.customizable);
  document.getElementById('prod-hidden').checked = Boolean(product?.hiddenFromCatalog);

  if (product) {
    state.draftProductImages =
      Array.isArray(product.images) && product.images.length > 0
        ? [...product.images]
        : product.image
          ? [product.image]
          : [];
    state.draftCustomImages = Array.isArray(product.customizationImages)
      ? product.customizationImages.map((entry) =>
          typeof entry === 'string'
            ? { url: entry, label: '', inStock: false, stock: 0 }
            : {
                url: entry.url,
                label: entry.label || '',
                inStock: Boolean(entry.inStock) && (Number(entry.stock) || 0) > 0,
                stock: Math.max(0, Number.parseInt(entry.stock, 10) || 0),
              }
        )
      : [];
    if (Array.isArray(product.customFields) && product.customFields.length > 0) {
      state.draftCustomFields = product.customFields.map((f, idx) => ({
        id: f.id || `cf-${idx + 1}`,
        label: f.label || '',
        type: f.type || 'text',
        required: Boolean(f.required),
        placeholder: f.placeholder || '',
        options: Array.isArray(f.options) ? [...f.options] : [],
      }));
    } else if (product.customizable) {
      state.draftCustomFields = [];
      if (product.customRequireBeadColor !== false) {
        state.draftCustomFields.push({
          id: 'cf-legacy-bead',
          ...CUSTOM_FIELD_PRESETS.bead_color,
        });
      }
      if (product.customRequireWristSize) {
        state.draftCustomFields.push({
          id: 'cf-legacy-wrist',
          ...CUSTOM_FIELD_PRESETS.wrist_size,
        });
      }
    } else {
      state.draftCustomFields = [];
    }
    state.draftVariants = Array.isArray(product.variants)
      ? product.variants.map((v) => ({
          id: v.id || '',
          name: v.name || '',
          stock: Number(v.stock) || 0,
          price: v.price ?? product.price ?? 0,
          image: v.image || '',
          available: v.available !== false && (Number(v.stock) || 0) > 0,
        }))
      : [];
  } else {
    state.draftProductImages = [];
    state.draftCustomImages = [];
    state.draftCustomFields = [];
    state.draftVariants = [];
  }

  renderProductGalleryEditor();
  renderVariantsEditor();
  renderPouchNoteBox();
  renderMadeToOrderBox();
  renderCustomGalleryEditor();

  const deleteBtn = document.getElementById('delete-product-btn');
  deleteBtn.classList.toggle('hidden', isNew);
  modal.classList.remove('hidden');
  focusModalCard('product-modal');
  state.modalSnapshots.product = getProductModalSnapshot();
  saveOpenModalState({ type: 'product', id: product?.id || '__new__' });
}

function closeProductModal() {
  document.getElementById('product-modal').classList.add('hidden');
  state.modalSnapshots.product = '';
  clearOpenModalState();
}

async function requestCloseProductModal() {
  if (!isModalOpen('product-modal')) return;
  if (isProductModalDirty()) {
    const ok = await askConfirmModal({
      eyebrow: 'Producto sin guardar',
      title: 'Tienes cambios pendientes',
      message: 'Aún no guardas los cambios que hiciste en este producto. ¿Segura que deseas salir sin guardar?',
      confirmLabel: 'Descartar y salir',
      cancelLabel: 'Seguir editando',
    });
    if (!ok) return;
  }
  closeProductModal();
}

// ============================================================================
// MODAL: CARGA MASIVA DE FOTOS A UNA CATEGORÍA
// ============================================================================

function suggestPrefixFromCategory(catId, catLabel) {
  const clean = String(catLabel || catId || 'UCQV')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return (clean.slice(0, 3) || 'UCQ').padEnd(3, 'X');
}

function suggestNameFromFile(filename, categoryLabel, index) {
  const base = String(filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  // Si parece nombre automático de cámara (IMG 1234, WhatsApp Image..., PXL..., DSC...)
  if (!base || /^(img|pxl|dsc|whatsapp|photo|screenshot|image)\b/i.test(base) || /^\d+$/.test(base)) {
    const singular = String(categoryLabel || 'Producto').replace(/s$/i, '');
    return `${singular} ${index + 1}`;
  }
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function openBulkUploadModal() {
  state.bulkQueue.forEach((item) => {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  });
  state.bulkQueue = [];
  document.getElementById('bulk-upload-form').reset();

  const catSelect = document.getElementById('bulk-category');
  const editableCategories = (state.catalog.categories || []).filter((c) => c.id !== 'todos');
  catSelect.innerHTML = editableCategories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`)
    .join('');

  const currentFilter = document.getElementById('products-category-filter').value;
  if (currentFilter && currentFilter !== 'todos' && editableCategories.some((c) => c.id === currentFilter)) {
    catSelect.value = currentFilter;
  }

  const chosenCat = editableCategories.find((c) => c.id === catSelect.value) || editableCategories[0];
  document.getElementById('bulk-prefix').value = suggestPrefixFromCategory(chosenCat?.id, chosenCat?.label);
  document.getElementById('bulk-progress').classList.add('hidden');
  renderBulkPreviewGrid();
  document.getElementById('bulk-upload-modal').classList.remove('hidden');
  focusModalCard('bulk-upload-modal');
  saveOpenModalState({ type: 'bulk' });
}

function closeBulkUploadModal() {
  state.bulkQueue.forEach((item) => {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  });
  state.bulkQueue = [];
  document.getElementById('bulk-upload-modal').classList.add('hidden');
  clearOpenModalState();
}

async function requestCloseBulkUploadModal() {
  if (!isModalOpen('bulk-upload-modal')) return;
  if (isBulkModalDirty()) {
    const ok = await askConfirmModal({
      eyebrow: 'Fotos pendientes',
      title: 'Tienes fotos listas sin subir',
      message: `Seleccionaste ${state.bulkQueue.length} ${state.bulkQueue.length === 1 ? 'foto' : 'fotos'} que aún no se han creado como productos. ¿Deseas salir sin subirlas?`,
      confirmLabel: 'Salir sin subir',
      cancelLabel: 'Seguir aquí',
    });
    if (!ok) return;
  }
  closeBulkUploadModal();
}

function renderBulkPreviewGrid() {
  const wrap = document.getElementById('bulk-preview-grid');
  const submitBtn = document.getElementById('bulk-submit-btn');

  if (state.bulkQueue.length === 0) {
    wrap.innerHTML = `<p class="muted small" style="margin:0;">Todavía no has seleccionado fotos. Haz clic en <strong>Elegir fotos</strong> y selecciona todas las que quieras subir a esta categoría.</p>`;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Subir y crear productos';
    return;
  }

  submitBtn.disabled = false;
  submitBtn.textContent = `Subir y crear ${state.bulkQueue.length} ${state.bulkQueue.length === 1 ? 'producto' : 'productos'}`;

  wrap.innerHTML = state.bulkQueue
    .map(
      (item, idx) => `
      <div class="admin-gallery-item">
        <div class="admin-gallery-item__img-wrap">
          <img src="${escapeHtml(item.previewUrl)}" alt="${escapeHtml(item.name)}" />
          <span class="admin-gallery-item__cover">#${idx + 1}</span>
        </div>
        <input
          type="text"
          class="admin-gallery-item__caption js-bulk-item-name"
          data-index="${idx}"
          value="${escapeHtml(item.name)}"
          placeholder="Nombre provisional"
        />
        <div class="admin-gallery-item__actions">
          <span></span>
          <button type="button" class="link-btn js-bulk-remove" data-index="${idx}" style="font-size:0.72rem; color:var(--rose-deep);">
            Quitar
          </button>
        </div>
      </div>
    `
    )
    .join('');
}

// ============================================================================
// RENDER: CATEGORÍAS, INICIO Y NOSOTROS
// ============================================================================

function renderInquiries() {
  const container = document.getElementById('inquiries-list');
  if (!container) return;
  if (!state.inquiries || state.inquiries.length === 0) {
    container.innerHTML = `<div class="card"><p class="muted">Todavía no hay solicitudes de pedidos especiales o recuerdos. Cuando alguien llene el formulario al final de tu catálogo, aparecerá aquí y te avisará tu bot de Telegram.</p></div>`;
    return;
  }

  container.innerHTML = state.inquiries
    .map((inq) => {
      const igClean = (inq.instagram || '').replace(/^@/, '');
      const igHref = igClean ? `https://www.instagram.com/${encodeURIComponent(igClean)}/` : '';
      const statusLabel = getLabel(state.inquiryStatuses, inq.status, inq.status);
      return `
        <article class="order-card" data-inquiry-id="${escapeHtml(inq.id)}">
          <div class="order-card__head">
            <div>
              <h3 class="order-card__folio">${escapeHtml(inq.occasion)} · ${escapeHtml(inq.name)}</h3>
              <span class="muted small">${escapeHtml(inq.id)} · Recibida el ${escapeHtml(inq.formattedDate)}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="pill ${inq.status === 'nueva' ? 'pill--unconfirmed' : inq.status === 'confirmada' ? 'pill--delivered' : 'pill--partial'}">${escapeHtml(statusLabel)}</span>
              <button type="button" class="btn btn--danger btn--sm js-delete-inquiry" data-id="${escapeHtml(inq.id)}">Eliminar</button>
            </div>
          </div>

          <div class="order-card__grid">
            <div class="order-card__contact">
              <p class="order-card__section-title">Datos de contacto</p>
              <span><strong>Teléfono:</strong> ${escapeHtml(inq.phone)}</span>
              <span><strong>Correo:</strong> ${escapeHtml(inq.email)}</span>
              ${inq.instagram ? `<span><strong>Instagram:</strong> <a href="${igHref}" target="_blank" rel="noopener noreferrer" class="link-btn">${escapeHtml(inq.instagram)} ↗</a></span>` : ''}
              ${inq.city ? `<span><strong>Ciudad:</strong> ${escapeHtml(inq.city)}</span>` : ''}
            </div>
            <div class="order-card__contact">
              <p class="order-card__section-title">Detalles de la celebración</p>
              <span><strong>Ocasión:</strong> ${escapeHtml(inq.occasion)}</span>
              ${inq.eventDate ? `<span><strong>Fecha aprox.:</strong> ${escapeHtml(formatLongDate(inq.eventDate))}</span>` : ''}
              ${inq.quantity ? `<span><strong>Piezas aprox.:</strong> ${escapeHtml(inq.quantity)}</span>` : ''}
              ${inq.details ? `<span><strong>Mensaje:</strong> ${escapeHtml(inq.details)}</span>` : ''}
            </div>
          </div>

          <div class="order-card__controls" style="grid-template-columns: 1fr 1.6fr auto;">
            <label class="field">
              <span>Estado</span>
              <select class="input js-inq-status">
                ${state.inquiryStatuses
                  .map((s) => `<option value="${escapeHtml(s.key)}" ${s.key === inq.status ? 'selected' : ''}>${escapeHtml(s.label)}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="field">
              <span>Notas internas UCQV</span>
              <input type="text" class="input js-inq-notes" placeholder="Ej. Cotización enviada por Instagram..." value="${escapeHtml(inq.ownerNotes || '')}" />
            </label>
            <button type="button" class="btn btn--primary js-save-inquiry">Guardar</button>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderShowcaseEditor() {
  const triptychWrap = document.getElementById('showcase-triptych-editor');
  const bannerWrap = document.getElementById('showcase-banner-editor');
  const titleInput = document.getElementById('showcase-banner-title');
  if (!triptychWrap || !bannerWrap) return;

  const products = (state.catalog.products || []).filter((p) => !p.hiddenFromCatalog);
  const productsWithPhoto = products.filter(
    (p) => (Array.isArray(p.images) && p.images[0]) || p.image
  );
  const getProdImg = (p) => (Array.isArray(p?.images) && p.images[0]) || p?.image || '';

  const buildProductOptions = (selectedId) =>
    `<option value="">Automático (según catálogo)</option>${products
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.id === selectedId ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.code)})</option>`
      )
      .join('')}`;

  const slotLabels = ['Foto 1 · Izquierda', 'Foto 2 · Centro', 'Foto 3 · Derecha'];
  triptychWrap.innerHTML = [0, 1, 2]
    .map((idx) => {
      const slot = state.draftShowcase.triptych[idx] || { productId: '', image: '', caption: '' };
      const linked = slot.productId ? products.find((p) => p.id === slot.productId) : null;
      const fallbackProd = productsWithPhoto[idx] || null;
      const previewUrl =
        slot.image ||
        getProdImg(linked) ||
        getProdImg(fallbackProd) ||
        '/assets/brand/ucqv-monogram-dark.png';

      return `
        <div class="showcase-slot" data-triptych-index="${idx}">
          <div class="showcase-slot__head">
            <span>${slotLabels[idx]}</span>
            ${slot.image ? '<span class="pill pill--ok">Foto propia</span>' : linked ? '<span class="pill pill--paid">Producto</span>' : '<span class="pill">Auto</span>'}
          </div>
          <img src="${escapeHtml(previewUrl)}" alt="${slotLabels[idx]}" class="showcase-slot__preview" />
          <label class="field">
            <span>Elegir producto del catálogo</span>
            <select class="input js-sc-trip-prod" data-index="${idx}">
              ${buildProductOptions(slot.productId)}
            </select>
          </label>
          <label class="field">
            <span>Pie de foto opcional</span>
            <input
              type="text"
              class="input js-sc-trip-caption"
              data-index="${idx}"
              placeholder="${escapeHtml(linked?.name || 'Nombre del producto o frase')}"
              value="${escapeHtml(slot.caption || '')}"
            />
          </label>
          <div class="showcase-slot__actions">
            <label class="btn btn--outline btn--sm" style="cursor:pointer;">
              Subir foto propia
              <input type="file" accept="image/png,image/jpeg,image/webp" class="js-sc-trip-file" data-index="${idx}" hidden />
            </label>
            ${
              slot.image
                ? `<button type="button" class="link-btn js-sc-trip-clear-img" data-index="${idx}" style="font-size:0.74rem; color:var(--rose-deep);">Quitar foto propia</button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  if (titleInput) {
    titleInput.value = state.draftShowcase.bannerTitle || 'Colección de Fe';
  }

  const bannerSides = [
    {
      key: 'left',
      label: 'Banner · Lado izquierdo',
      img: state.draftShowcase.bannerLeftImage,
      fallback: getProdImg(productsWithPhoto[3] || productsWithPhoto[0]),
    },
    {
      key: 'right',
      label: 'Banner · Lado derecho',
      img: state.draftShowcase.bannerRightImage,
      fallback: getProdImg(productsWithPhoto[4] || productsWithPhoto[1] || productsWithPhoto[0]),
    },
  ];

  bannerWrap.innerHTML = bannerSides
    .map((side) => {
      const preview = side.img || side.fallback || '/assets/brand/ucqv-monogram-dark.png';
      return `
        <div class="showcase-slot" data-banner-side="${side.key}">
          <div class="showcase-slot__head">
            <span>${side.label}</span>
            ${side.img ? '<span class="pill pill--ok">Personalizada</span>' : '<span class="pill">Auto</span>'}
          </div>
          <img src="${escapeHtml(preview)}" alt="${side.label}" class="showcase-slot__preview" />
          <label class="field">
            <span>O tomar la foto de un producto</span>
            <select class="input js-sc-banner-prod" data-side="${side.key}">
              <option value="">Seleccionar producto para usar su foto...</option>
              ${productsWithPhoto
                .map(
                  (p) =>
                    `<option value="${escapeHtml(getProdImg(p))}" ${getProdImg(p) === side.img ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.code)})</option>`
                )
                .join('')}
            </select>
          </label>
          <div class="showcase-slot__actions">
            <label class="btn btn--outline btn--sm" style="cursor:pointer;">
              Subir foto propia
              <input type="file" accept="image/png,image/jpeg,image/webp" class="js-sc-banner-file" data-side="${side.key}" hidden />
            </label>
            ${
              side.img
                ? `<button type="button" class="link-btn js-sc-banner-clear" data-side="${side.key}" style="font-size:0.74rem; color:var(--rose-deep);">Volver a automático</button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');
}

function renderSiteEditor() {
  const catWrap = document.getElementById('categories-editor');
  catWrap.innerHTML = state.draftCategories
    .map(
      (cat, idx) => `
      <div class="category-row">
        <input type="text" class="input js-cat-label" data-index="${idx}" value="${escapeHtml(cat.label)}" />
        <button type="button" class="btn btn--danger btn--sm js-remove-cat" data-index="${idx}">Quitar</button>
      </div>
    `
    )
    .join('');

  const hero = state.catalog.hero || {};
  document.getElementById('hero-preview').src = state.heroImage || '/assets/brand/ucqv-monogram-dark.png';
  document.getElementById('hero-subtitle-input').value = hero.subtitle || '';
  document.getElementById('hero-lead-input').value = hero.lead || '';
  document.getElementById('hero-phrase-input').value = hero.quietPhrase || '';

  renderShowcaseEditor();

  const about = state.catalog.about || {};
  document.getElementById('about-preview').src = state.aboutImage || '/assets/brand/ucqv-monogram-dark.png';
  document.getElementById('about-eyebrow-input').value = about.eyebrow || '';
  document.getElementById('about-title-input').value = about.title || '';
  document.getElementById('about-lead-input').value = about.lead || '';
  document.getElementById('about-story-input').value = (about.paragraphs || []).join('\n\n');
  document.getElementById('about-quote-input').value = about.quote || '';

  const eventsListEl = document.getElementById('admin-events-list');
  const eventsArr = state.catalog.upcomingEvents || [];
  if (eventsArr.length === 0) {
    eventsListEl.innerHTML = `<p class="muted" style="margin:0;">Sin eventos publicados por ahora. En tu página pública se muestra automáticamente <strong>“Próximamente”</strong>.</p>`;
  } else {
    eventsListEl.innerHTML = eventsArr
      .map(
        (ev) => `
        <div class="status-row" style="gap:12px;">
          <div>
            <strong>${escapeHtml(ev.title)}</strong>
            ${ev.visible === false ? '<span class="pill" style="margin-left:6px">Oculto</span>' : '<span class="pill pill--ok" style="margin-left:6px">Visible</span>'}
            <div class="muted small">
              ${ev.date ? escapeHtml(formatLongDate(ev.date)) : 'Fecha por definir'}
              ${ev.time ? ` · ${escapeHtml(ev.time)}` : ''}
              ${ev.location ? ` · ${escapeHtml(ev.location)}` : ''}
            </div>
          </div>
          <button type="button" class="btn btn--outline btn--sm js-edit-event" data-event-id="${escapeHtml(ev.id)}">
            Editar
          </button>
        </div>
      `
      )
      .join('');
  }
}

function openEventModal(ev = null) {
  const isNew = !ev;
  document.getElementById('event-modal-title').textContent = isNew
    ? 'Agregar próximo evento'
    : `Editar evento: ${ev.title}`;
  document.getElementById('evt-id').value = ev?.id || '';
  document.getElementById('evt-title').value = ev?.title || '';
  document.getElementById('evt-date').value = ev?.date || '';
  document.getElementById('evt-time').value = ev?.time || '';
  document.getElementById('evt-location').value = ev?.location || '';
  document.getElementById('evt-badge').value = ev?.badge || '';
  document.getElementById('evt-description').value = ev?.description || '';
  document.getElementById('evt-visible').checked = ev ? ev.visible !== false : true;
  document.getElementById('evt-image-url').value = ev?.image || '';
  document.getElementById('evt-image-preview').src =
    ev?.image || '/assets/brand/ucqv-monogram-dark.png';
  document.getElementById('delete-event-btn').classList.toggle('hidden', isNew);
  document.getElementById('event-modal').classList.remove('hidden');
  focusModalCard('event-modal');
  state.modalSnapshots.event = getEventModalSnapshot();
  saveOpenModalState({ type: 'event', id: ev?.id || '__new__' });
}

function closeEventModal() {
  document.getElementById('event-modal').classList.add('hidden');
  state.modalSnapshots.event = '';
  clearOpenModalState();
}

async function requestCloseEventModal() {
  if (!isModalOpen('event-modal')) return;
  if (isEventModalDirty()) {
    const ok = await askConfirmModal({
      eyebrow: 'Evento sin guardar',
      title: 'Tienes cambios sin guardar',
      message: 'Si cierras ahora, los cambios de este evento se perderán. ¿Segura que deseas salir?',
      confirmLabel: 'Salir sin guardar',
      cancelLabel: 'Seguir editando',
    });
    if (!ok) return;
  }
  closeEventModal();
}

// ============================================================================
// RENDER: TELEGRAM
// ============================================================================

function renderTelegram() {
  const t = state.telegram || {};
  const pill = document.getElementById('tg-status-pill');
  if (t.configured && t.enabled) {
    pill.textContent = 'Conectado y activo';
    pill.className = 'pill pill--ok';
  } else if (t.configured && !t.enabled) {
    pill.textContent = 'Pausado';
    pill.className = 'pill pill--warn';
  } else {
    pill.textContent = 'Pendiente de configurar';
    pill.className = 'pill';
  }

  document.getElementById('tg-token-input').value = '';
  document.getElementById('tg-token-hint').textContent = t.hasToken
    ? `Token guardado actualmente: ${t.maskedToken} (déjalo vacío si no deseas cambiarlo)`
    : 'Aún no has guardado un token de bot.';
  document.getElementById('tg-chatid-input').value = t.chatId || '';
  document.getElementById('tg-enabled-input').checked = t.enabled !== false;

  const cronBox = document.getElementById('tg-cron-box');
  const cronInput = document.getElementById('tg-cron-url');
  if (cronBox && cronInput) {
    if (t.cronRemindersUrl && t.configured) {
      cronInput.value = t.cronRemindersUrl;
      cronBox.classList.remove('hidden');
    } else {
      cronBox.classList.add('hidden');
    }
  }
}

// ============================================================================
// NAVEGACIÓN Y EVENTOS
// ============================================================================

async function switchTab(tabName, { force = false } = {}) {
  const safeTab = VALID_TABS.has(tabName) ? tabName : 'dashboard';
  if (!force && safeTab !== state.tab && state.dirtySections.has(state.tab)) {
    const ok = await askConfirmModal({
      eyebrow: 'Cambios sin guardar',
      title: '¿Cambiar de sección sin guardar?',
      message: `Hiciste cambios en "${TAB_TITLES[state.tab] || 'esta sección'}" que aún no has guardado. Si sales ahora, podrías perderlos.`,
      confirmLabel: 'Salir sin guardar',
      cancelLabel: 'Quedarme aquí',
    });
    if (!ok) return;
    state.dirtySections.delete(state.tab);
    if (state.tab === 'site') renderSiteEditor();
    if (state.tab === 'telegram') renderTelegram();
    if (state.tab === 'products') renderProducts();
    if (state.tab === 'orders') renderOrders();
    if (state.tab === 'inquiries') renderInquiries();
  }

  state.tab = safeTab;
  sessionStorage.setItem('ucqv_admin_tab', safeTab);
  try {
    window.history.replaceState(null, '', `#${safeTab}`);
  } catch {
    // Ignorar si no permite history.replaceState
  }

  document.getElementById('page-title').textContent = TAB_TITLES[safeTab] || 'Panel';
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('nav-btn--active', btn.dataset.tab === safeTab);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${safeTab}`);
  });
}

let isHandlingEscape = false;

function bindEvents() {
  // Tecla Escape registrada PRIMERO en fase de captura para garantizar cierre de popups en todo momento
  window.addEventListener(
    'keydown',
    async (e) => {
      const isEsc =
        e.key === 'Escape' ||
        e.key === 'Esc' ||
        e.code === 'Escape' ||
        e.keyCode === 27;
      if (!isEsc || isHandlingEscape) return;

      isHandlingEscape = true;
      try {
        if (isModalOpen('unsaved-confirm-modal')) {
          e.preventDefault();
          e.stopPropagation();
          resolveConfirmModal(false);
          return;
        }
        if (isModalOpen('product-modal')) {
          e.preventDefault();
          e.stopPropagation();
          await requestCloseProductModal();
          return;
        }
        if (isModalOpen('bulk-upload-modal')) {
          e.preventDefault();
          e.stopPropagation();
          await requestCloseBulkUploadModal();
          return;
        }
        if (isModalOpen('event-modal')) {
          e.preventDefault();
          e.stopPropagation();
          await requestCloseEventModal();
          return;
        }
        if (isModalOpen('manual-order-modal')) {
          e.preventDefault();
          e.stopPropagation();
          await requestCloseManualOrderModal();
          return;
        }

        if (state.dirtySections.has(state.tab)) {
          e.preventDefault();
          const ok = await askConfirmModal({
            eyebrow: 'Cambios pendientes',
            title: '¿Descartar cambios sin guardar?',
            message: `Tienes cambios pendientes en "${TAB_TITLES[state.tab] || 'esta sección'}". ¿Deseas descartarlos y volver a los datos guardados?`,
            confirmLabel: 'Descartar cambios',
            cancelLabel: 'Seguir editando',
          });
          if (ok) {
            state.dirtySections.delete(state.tab);
            if (state.tab === 'site') renderSiteEditor();
            if (state.tab === 'telegram') renderTelegram();
            if (state.tab === 'products') renderProducts();
            if (state.tab === 'orders') renderOrders();
            if (state.tab === 'inquiries') renderInquiries();
            showToast('Cambios descartados');
          }
        } else if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      } catch (err) {
        console.error('[UCQV Esc]', err);
      } finally {
        isHandlingEscape = false;
      }
    },
    true
  );

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-go-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.goTab));
  });

  document.getElementById('refresh-btn').addEventListener('click', async () => {
    await loadAllData();
    showToast('Datos actualizados');
  });

  // Botones para abrir modal de pedido manual
  document.getElementById('topbar-new-order-btn').addEventListener('click', () => openManualOrderModal(''));
  document.getElementById('new-manual-order-btn').addEventListener('click', () => openManualOrderModal(''));
  document.getElementById('cal-new-order-btn').addEventListener('click', () => openManualOrderModal(state.selectedDate));

  // Modal pedido manual
  document.getElementById('close-manual-order-modal').addEventListener('click', requestCloseManualOrderModal);
  document.getElementById('cancel-manual-order-btn').addEventListener('click', requestCloseManualOrderModal);

  document.getElementById('mo-add-catalog-item').addEventListener('click', () => {
    const productId = document.getElementById('mo-product-select').value;
    const qty = Math.max(1, Number.parseInt(document.getElementById('mo-product-qty').value, 10) || 1);
    const prod = state.catalog.products.find((p) => p.id === productId);
    if (!prod) return;

    const existing = state.manualOrderItems.find((i) => i.id === prod.id);
    if (existing) {
      existing.quantity += qty;
    } else {
      state.manualOrderItems.push({
        id: prod.id,
        code: prod.code,
        name: prod.name,
        price: prod.price,
        quantity: qty,
        image: prod.image,
      });
    }
    document.getElementById('mo-product-qty').value = '1';
    renderManualOrderItems();
  });

  document.getElementById('mo-add-custom-item').addEventListener('click', () => {
    const name = document.getElementById('mo-custom-name').value.trim();
    const price = Math.max(0, Number(document.getElementById('mo-custom-price').value) || 0);
    const qty = Math.max(1, Number.parseInt(document.getElementById('mo-custom-qty').value, 10) || 1);
    if (!name) {
      showToast('Escribe el nombre del detalle personalizado.');
      return;
    }
    state.manualOrderItems.push({
      id: `especial-${Date.now().toString(36)}`,
      code: 'ESPECIAL',
      name,
      price,
      quantity: qty,
      image: '/assets/brand/ucqv-monogram-dark.png',
    });
    document.getElementById('mo-custom-name').value = '';
    document.getElementById('mo-custom-price').value = '';
    document.getElementById('mo-custom-qty').value = '1';
    renderManualOrderItems();
  });

  document.getElementById('mo-items-list').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-mo-remove')) {
      const idx = Number(e.target.dataset.index);
      state.manualOrderItems.splice(idx, 1);
      renderManualOrderItems();
    }
  });

  document.getElementById('manual-order-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.manualOrderItems.length === 0) {
      showToast('Agrega al menos un producto antes de guardar el pedido.');
      return;
    }
    const shippingRaw = document.getElementById('mo-shipping').value;
    const payload = {
      items: state.manualOrderItems,
      source: document.getElementById('mo-source').value,
      status: document.getElementById('mo-status').value,
      shippingCost: shippingRaw === '' ? null : Number(shippingRaw),
      productionDate: document.getElementById('mo-prod-date').value,
      deliveryDate: document.getElementById('mo-delivery-date').value,
      deliveryTime: document.getElementById('mo-delivery-time').value.trim(),
      deliveryMethod: document.getElementById('mo-delivery-method').value,
      ownerNotes: document.getElementById('mo-owner-notes').value.trim(),
      notifyTelegram: document.getElementById('mo-notify-telegram').checked,
      customer: {
        name: document.getElementById('mo-name').value.trim(),
        phone: document.getElementById('mo-phone').value.trim(),
        instagram: document.getElementById('mo-instagram').value.trim(),
        email: document.getElementById('mo-email').value.trim(),
        city: document.getElementById('mo-city').value.trim(),
        customization: document.getElementById('mo-customization').value.trim(),
        notes: document.getElementById('mo-notes').value.trim(),
      },
    };

    try {
      const res = await api('/api/admin/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      closeManualOrderModal();
      await loadAllData();
      showToast(`Pedido #${res.order.folio} registrado correctamente`);
    } catch (err) {
      showToast(err.message);
    }
  });

  // Navegación del calendario
  document.getElementById('cal-prev-btn').addEventListener('click', () => {
    state.calMonth -= 1;
    if (state.calMonth < 0) {
      state.calMonth = 11;
      state.calYear -= 1;
    }
    renderCalendar();
  });

  document.getElementById('cal-next-btn').addEventListener('click', () => {
    state.calMonth += 1;
    if (state.calMonth > 11) {
      state.calMonth = 0;
      state.calYear += 1;
    }
    renderCalendar();
  });

  document.getElementById('cal-today-btn').addEventListener('click', () => {
    const now = new Date();
    state.calYear = now.getFullYear();
    state.calMonth = now.getMonth();
    state.selectedDate = getTodayIso();
    renderCalendar();
  });

  document.getElementById('calendar-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('[data-cal-date]');
    if (!cell) return;
    state.selectedDate = cell.dataset.calDate;
    renderCalendar();
  });

  document.getElementById('calendar-day-detail').addEventListener('click', async (e) => {
    const card = e.target.closest('.cal-agenda-card');
    if (!card) return;
    const folio = card.dataset.calFolio;

    if (e.target.classList.contains('js-cal-toggle-prod')) {
      const nextDone = e.target.dataset.nextDone === 'true';
      try {
        await api(`/api/admin/orders/${encodeURIComponent(folio)}`, {
          method: 'PATCH',
          body: JSON.stringify({ productionDone: nextDone }),
        });
        await loadAllData();
        showToast(
          nextDone
            ? `Producción de #${folio} marcada como lista ✓`
            : `Producción de #${folio} marcada como pendiente`
        );
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    if (!e.target.classList.contains('js-cal-save-status')) return;
    const status = card.querySelector('.js-cal-status').value;
    await api(`/api/admin/orders/${encodeURIComponent(folio)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAllData();
    showToast(`Estado del pedido #${folio} actualizado`);
  });

  document.getElementById('calendar-upcoming').addEventListener('click', async (e) => {
    if (e.target.classList.contains('js-quick-prod-done')) {
      const folio = e.target.dataset.folio;
      try {
        await api(`/api/admin/orders/${encodeURIComponent(folio)}`, {
          method: 'PATCH',
          body: JSON.stringify({ productionDone: true }),
        });
        await loadAllData();
        showToast(`Producción de #${folio} marcada como lista ✓`);
      } catch (err) {
        showToast(err.message);
      }
      return;
    }
    if (!e.target.classList.contains('js-jump-date')) return;
    const iso = e.target.dataset.date;
    const [y, m] = iso.split('-').map(Number);
    state.calYear = y;
    state.calMonth = m - 1;
    state.selectedDate = iso;
    renderCalendar();
  });

  document.getElementById('calendar-unscheduled').addEventListener('click', (e) => {
    if (!e.target.classList.contains('js-open-order-search')) return;
    const folio = e.target.dataset.folio;
    document.getElementById('orders-search').value = folio;
    document.getElementById('orders-status-filter').value = 'all';
    renderOrders();
    switchTab('orders');
  });

  // Auth
  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.password = document.getElementById('auth-password-input').value.trim();
    sessionStorage.setItem('ucqv_admin_pw', state.password);
    try {
      await loadAllData();
      hideAuthGate();
    } catch {
      // showAuthGate ya muestra error
    }
  });

  // Filtros de pedidos
  document.getElementById('orders-search').addEventListener('input', renderOrders);
  document.getElementById('orders-status-filter').addEventListener('change', renderOrders);

  // Acciones dentro de tarjetas de pedidos
  document.getElementById('orders-list').addEventListener('click', async (e) => {
    const deleteFolio = e.target.dataset.deleteOrder;
    if (deleteFolio) {
      if (!window.confirm(`¿Eliminar el pedido #${deleteFolio}? Esta acción no se puede deshacer.`)) {
        return;
      }
      await api(`/api/admin/orders/${encodeURIComponent(deleteFolio)}`, { method: 'DELETE' });
      await loadAllData();
      showToast(`Pedido #${deleteFolio} eliminado`);
      return;
    }

    if (e.target.classList.contains('js-save-order')) {
      const card = e.target.closest('.order-card');
      const folio = card.dataset.folio;
      const status = card.querySelector('.js-order-status').value;
      const shippingRaw = card.querySelector('.js-order-shipping').value;
      const ownerNotes = card.querySelector('.js-order-notes').value;
      const productionDate = card.querySelector('.js-order-prod-date').value;
      const productionDone = Boolean(card.querySelector('.js-order-prod-done')?.checked);
      const deliveryDate = card.querySelector('.js-order-delivery-date').value;
      const deliveryMethod = card.querySelector('.js-order-delivery-method').value;
      const deliveryTime = card.querySelector('.js-order-delivery-time').value;

      await api(`/api/admin/orders/${encodeURIComponent(folio)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          shippingCost: shippingRaw === '' ? null : Number(shippingRaw),
          ownerNotes,
          productionDate,
          productionDone,
          deliveryDate,
          deliveryMethod,
          deliveryTime,
        }),
      });
      await loadAllData();
      showToast(`Pedido #${folio} y agenda actualizados`);
    }
  });

  // Filtros y acciones de productos
  document.getElementById('products-search').addEventListener('input', renderProducts);
  document.getElementById('products-category-filter').addEventListener('change', renderProducts);
  document.getElementById('bulk-upload-btn').addEventListener('click', openBulkUploadModal);
  document.getElementById('new-product-btn').addEventListener('click', () => openProductModal(null));

  // Modal carga masiva de fotos
  document.getElementById('close-bulk-modal').addEventListener('click', requestCloseBulkUploadModal);
  document.getElementById('cancel-bulk-btn').addEventListener('click', requestCloseBulkUploadModal);
  document.getElementById('bulk-category').addEventListener('change', (e) => {
    const cat = (state.catalog.categories || []).find((c) => c.id === e.target.value);
    document.getElementById('bulk-prefix').value = suggestPrefixFromCategory(cat?.id, cat?.label);
  });

  document.getElementById('bulk-files-input').addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const catId = document.getElementById('bulk-category').value;
    const catLabel =
      (state.catalog.categories || []).find((c) => c.id === catId)?.label || 'Producto';

    for (const file of files) {
      const idx = state.bulkQueue.length;
      state.bulkQueue.push({
        file,
        previewUrl: URL.createObjectURL(file),
        name: suggestNameFromFile(file.name, catLabel, idx),
      });
    }
    e.target.value = '';
    renderBulkPreviewGrid();
  });

  document.getElementById('bulk-preview-grid').addEventListener('input', (e) => {
    if (e.target.classList.contains('js-bulk-item-name')) {
      const idx = Number(e.target.dataset.index);
      if (state.bulkQueue[idx]) state.bulkQueue[idx].name = e.target.value;
    }
  });

  document.getElementById('bulk-preview-grid').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-bulk-remove')) {
      const idx = Number(e.target.dataset.index);
      const [removed] = state.bulkQueue.splice(idx, 1);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      renderBulkPreviewGrid();
    }
  });

  document.getElementById('bulk-upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.bulkQueue.length === 0) return;

    const submitBtn = document.getElementById('bulk-submit-btn');
    const progressEl = document.getElementById('bulk-progress');
    const category = document.getElementById('bulk-category').value;
    const basePrice = Math.max(0, Number(document.getElementById('bulk-price').value) || 0);
    const baseStock = Math.max(0, Number.parseInt(document.getElementById('bulk-stock').value, 10) || 0);
    const prefix = (document.getElementById('bulk-prefix').value.trim() || 'UCQV').toUpperCase();
    const hiddenFromCatalog = document.getElementById('bulk-draft').checked;
    const includesPouch = document.getElementById('bulk-includes-pouch').checked;
    const customizable = document.getElementById('bulk-customizable').checked;

    const existingInCat = (state.catalog.products || []).filter((p) => p.category === category).length;

    submitBtn.disabled = true;
    progressEl.classList.remove('hidden');

    try {
      const preparedProducts = [];
      for (let i = 0; i < state.bulkQueue.length; i += 1) {
        const entry = state.bulkQueue[i];
        progressEl.textContent = `Subiendo fotografía ${i + 1} de ${state.bulkQueue.length}...`;
        const uploadedUrl = await uploadImageFile(entry.file);
        const codeNum = String(existingInCat + i + 1).padStart(3, '0');
        preparedProducts.push({
          name: (entry.name || `Producto ${i + 1}`).trim(),
          code: `${prefix}-${codeNum}`,
          category,
          price: basePrice,
          stock: baseStock,
          image: uploadedUrl,
          available: baseStock > 0,
          includesPouch,
          customizable,
          hiddenFromCatalog,
        });
      }

      progressEl.textContent = 'Guardando productos en Supabase...';
      const res = await api('/api/admin/products/bulk', {
        method: 'POST',
        body: JSON.stringify({ products: preparedProducts }),
      });

      closeBulkUploadModal();
      document.getElementById('products-category-filter').value = category;
      await loadAllData();
      showToast(
        `${res.count} ${res.count === 1 ? 'producto creado' : 'productos creados'} en la categoría ✓`
      );
    } catch (err) {
      progressEl.textContent = `Error: ${err.message}`;
      showToast(err.message);
      submitBtn.disabled = false;
    }
  });

  document.getElementById('products-list').addEventListener('click', async (e) => {
    const card = e.target.closest('.prod-card');
    if (!card) return;
    const product = state.catalog.products.find((p) => p.id === card.dataset.productId);
    if (!product) return;

    if (e.target.classList.contains('js-edit-product')) {
      openProductModal(product);
      return;
    }

    if (e.target.classList.contains('js-publish-product')) {
      try {
        await api(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...product,
            hiddenFromCatalog: false,
          }),
        });
        await loadAllData();
        showToast(`"${product.name}" ya está publicado en el catálogo ✓`);
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    if (e.target.classList.contains('js-quick-save')) {
      const price = Number(card.querySelector('.js-quick-price').value) || 0;
      const stock = Math.max(0, Number.parseInt(card.querySelector('.js-quick-stock').value, 10) || 0);
      const hasInStockCustom =
        Array.isArray(product.customizationImages) &&
        product.customizationImages.some((c) => c && c.inStock && (Number(c.stock) || 0) > 0);
      const keepAvail = stock > 0 || Boolean(product.allowMadeToOrder) || hasInStockCustom;
      const nextLabel =
        stock > 0 || hasInStockCustom
          ? 'Disponible'
          : product.allowMadeToOrder
            ? 'Sobre pedido'
            : 'Agotado';
      try {
        await api(`/api/admin/products/${encodeURIComponent(product.id)}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...product,
            price,
            stock,
            available: keepAvail,
            availabilityLabel: nextLabel,
          }),
        });
        await loadAllData();
        showToast(`Precio y stock de "${product.name}" guardados en la nube ✓`);
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // Modal de producto: galería múltiple y fotos de personalización
  document.getElementById('close-product-modal').addEventListener('click', requestCloseProductModal);
  document.getElementById('cancel-product-btn').addEventListener('click', requestCloseProductModal);
  document.getElementById('prod-has-variants').addEventListener('change', () => {
    const enabled = document.getElementById('prod-has-variants').checked;
    if (enabled && state.draftVariants.length === 0) {
      const basePrice = Number(document.getElementById('prod-price').value) || 0;
      state.draftVariants = [
        { id: `var-1-${Date.now().toString(36)}`, name: 'Modelo 1', stock: 3, price: basePrice, image: '', available: true },
        { id: `var-2-${Date.now().toString(36)}`, name: 'Modelo 2', stock: 3, price: basePrice, image: '', available: true },
      ];
    }
    renderVariantsEditor();
  });
  document.getElementById('add-variant-btn').addEventListener('click', () => {
    const basePrice = Number(document.getElementById('prod-price').value) || 0;
    state.draftVariants.push({
      id: `var-${Date.now().toString(36)}`,
      name: `Modelo ${state.draftVariants.length + 1}`,
      stock: 3,
      price: basePrice,
      image: '',
      available: true,
    });
    renderVariantsEditor();
  });
  document.getElementById('prod-variants-editor').addEventListener('input', (e) => {
    const idx = Number(e.target.dataset.vIndex);
    if (!Number.isFinite(idx) || !state.draftVariants[idx]) return;
    if (e.target.classList.contains('js-variant-name')) {
      state.draftVariants[idx].name = e.target.value;
    } else if (e.target.classList.contains('js-variant-price')) {
      state.draftVariants[idx].price = Number(e.target.value) || 0;
    } else if (e.target.classList.contains('js-variant-stock')) {
      const st = Math.max(0, Number.parseInt(e.target.value, 10) || 0);
      state.draftVariants[idx].stock = st;
      state.draftVariants[idx].available = st > 0;
      const row = e.target.closest('.variant-row');
      if (row) {
        const cb = row.querySelector('.js-variant-avail');
        if (cb) cb.checked = st > 0;
        const lbl = cb?.nextElementSibling;
        if (lbl) lbl.textContent = st > 0 ? 'Disponible' : 'Agotado (0 disponibles)';
      }
    }
  });
  document.getElementById('prod-variants-editor').addEventListener('change', async (e) => {
    const idx = Number(e.target.dataset.vIndex);
    if (!Number.isFinite(idx) || !state.draftVariants[idx]) return;
    if (e.target.classList.contains('js-variant-avail')) {
      state.draftVariants[idx].available = e.target.checked;
      if (e.target.checked && state.draftVariants[idx].stock === 0) {
        state.draftVariants[idx].stock = 1;
      }
      renderVariantsEditor();
    } else if (e.target.classList.contains('js-variant-file')) {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast('Subiendo foto del modelo...');
        const url = await uploadImageFile(file);
        state.draftVariants[idx].image = url;
        renderVariantsEditor();
        showToast('Foto del modelo subida ✓');
      } catch (err) {
        showToast(err.message);
      }
    }
  });
  document.getElementById('prod-variants-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-remove-variant')) {
      const idx = Number(e.target.dataset.vIndex);
      state.draftVariants.splice(idx, 1);
      renderVariantsEditor();
    }
  });
  document.getElementById('prod-includes-pouch').addEventListener('change', renderPouchNoteBox);
  document.getElementById('prod-allow-made-to-order').addEventListener('change', renderMadeToOrderBox);
  document.getElementById('prod-customizable').addEventListener('change', () => {
    const isCustom = document.getElementById('prod-customizable').checked;
    if (isCustom && state.draftCustomFields.length === 0) {
      const cat = String(document.getElementById('prod-category').value || '').toLowerCase();
      state.draftCustomFields.push({
        id: `cf-${Date.now().toString(36)}-1`,
        ...CUSTOM_FIELD_PRESETS.bead_color,
      });
      if (cat.includes('canilla') || cat.includes('pulsera')) {
        state.draftCustomFields.push({
          id: `cf-${Date.now().toString(36)}-2`,
          ...CUSTOM_FIELD_PRESETS.wrist_size,
        });
      }
    }
    renderCustomGalleryEditor();
  });

  // Botones rápidos para agregar opciones personalizables específicas a cada pieza
  document.querySelectorAll('.js-add-custom-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      const preset = CUSTOM_FIELD_PRESETS[key] || CUSTOM_FIELD_PRESETS.other;
      state.draftCustomFields.push({
        id: `cf-${Date.now().toString(36)}-${state.draftCustomFields.length + 1}`,
        label: preset.label,
        type: preset.type,
        required: preset.required,
        placeholder: preset.placeholder,
        options: Array.isArray(preset.options) ? [...preset.options] : [],
      });
      renderCustomFieldsEditor();
    });
  });

  document.getElementById('prod-custom-fields-editor').addEventListener('input', (e) => {
    const idx = Number(e.target.dataset.cfIndex);
    if (!Number.isFinite(idx) || !state.draftCustomFields[idx]) return;
    if (e.target.classList.contains('js-cf-label')) {
      state.draftCustomFields[idx].label = e.target.value;
    } else if (e.target.classList.contains('js-cf-placeholder')) {
      state.draftCustomFields[idx].placeholder = e.target.value;
    } else if (e.target.classList.contains('js-cf-options')) {
      state.draftCustomFields[idx].options = e.target.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  });

  document.getElementById('prod-custom-fields-editor').addEventListener('change', (e) => {
    const idx = Number(e.target.dataset.cfIndex);
    if (!Number.isFinite(idx) || !state.draftCustomFields[idx]) return;
    if (e.target.classList.contains('js-cf-type')) {
      state.draftCustomFields[idx].type = e.target.value;
      if (e.target.value === 'choice' && (!state.draftCustomFields[idx].options || state.draftCustomFields[idx].options.length === 0)) {
        state.draftCustomFields[idx].options = ['Opción 1', 'Opción 2'];
      }
      renderCustomFieldsEditor();
    } else if (e.target.classList.contains('js-cf-required')) {
      state.draftCustomFields[idx].required = e.target.checked;
    }
  });

  document.getElementById('prod-custom-fields-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-cf-remove')) {
      const idx = Number(e.target.dataset.cfIndex);
      state.draftCustomFields.splice(idx, 1);
      renderCustomFieldsEditor();
    }
  });

  document.getElementById('prod-file-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      showToast(`Subiendo ${files.length} ${files.length === 1 ? 'foto' : 'fotos'}...`);
      for (const file of files) {
        const url = await uploadImageFile(file);
        state.draftProductImages.push(url);
      }
      renderProductGalleryEditor();
      showToast('Fotografías agregadas correctamente');
    } catch (err) {
      showToast(err.message);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('prod-gallery-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-make-cover')) {
      const idx = Number(e.target.dataset.index);
      const [picked] = state.draftProductImages.splice(idx, 1);
      state.draftProductImages.unshift(picked);
      renderProductGalleryEditor();
    } else if (e.target.classList.contains('js-remove-prod-img')) {
      const idx = Number(e.target.dataset.index);
      state.draftProductImages.splice(idx, 1);
      renderProductGalleryEditor();
    }
  });

  document.getElementById('prod-custom-file-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      showToast(`Subiendo ${files.length} ${files.length === 1 ? 'opción' : 'opciones'}...`);
      for (const file of files) {
        const url = await uploadImageFile(file);
        state.draftCustomImages.push({ url, label: '', inStock: false, stock: 0 });
      }
      renderCustomGalleryEditor();
      showToast('Imágenes de personalización subidas');
    } catch (err) {
      showToast(err.message);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('prod-custom-gallery-editor').addEventListener('input', (e) => {
    const idx = Number(e.target.dataset.index);
    if (!Number.isFinite(idx) || !state.draftCustomImages[idx]) return;
    if (e.target.classList.contains('js-custom-img-label')) {
      state.draftCustomImages[idx].label = e.target.value;
    } else if (e.target.classList.contains('js-custom-img-stock')) {
      const qty = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
      state.draftCustomImages[idx].stock = qty;
      state.draftCustomImages[idx].inStock = true;
    }
  });

  document.getElementById('prod-custom-gallery-editor').addEventListener('change', (e) => {
    const idx = Number(e.target.dataset.index);
    if (!Number.isFinite(idx) || !state.draftCustomImages[idx]) return;
    if (e.target.classList.contains('js-custom-img-instock')) {
      const checked = e.target.checked;
      state.draftCustomImages[idx].inStock = checked;
      state.draftCustomImages[idx].stock = checked
        ? Math.max(1, Number(state.draftCustomImages[idx].stock) || 1)
        : 0;
      renderCustomGalleryEditor();
    }
  });

  document.getElementById('prod-custom-gallery-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-remove-custom-img')) {
      const idx = Number(e.target.dataset.index);
      state.draftCustomImages.splice(idx, 1);
      renderCustomGalleryEditor();
    }
  });

  document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('prod-id').value;
    const stock = Math.max(0, Number.parseInt(document.getElementById('prod-stock').value, 10) || 0);
    const isCustomizable = document.getElementById('prod-customizable').checked;
    const images = state.draftProductImages.filter(Boolean);

    const hasVariants = document.getElementById('prod-has-variants').checked;
    const cleanedVariants = hasVariants
      ? state.draftVariants
          .map((v) => ({
            ...v,
            name: String(v.name || '').trim(),
            stock: Math.max(0, Number.parseInt(v.stock, 10) || 0),
            price: Number(v.price) || 0,
            available: Boolean(v.available) && (Number.parseInt(v.stock, 10) || 0) > 0,
          }))
          .filter((v) => v.name)
      : [];

    const allowMadeToOrder = document.getElementById('prod-allow-made-to-order').checked;
    const isVisibleAvailable = document.getElementById('prod-available').checked;
    const hasInStockCustom =
      isCustomizable &&
      state.draftCustomImages.some((img) => Boolean(img.inStock) && (Number(img.stock) || 0) > 0);

    const payload = {
      name: document.getElementById('prod-name').value.trim(),
      code: document.getElementById('prod-code').value.trim(),
      category: document.getElementById('prod-category').value,
      price: Number(document.getElementById('prod-price').value) || 0,
      stock,
      description: document.getElementById('prod-description').value.trim(),
      details: document.getElementById('prod-details').value.trim(),
      availabilityLabel: document.getElementById('prod-availability-label').value.trim(),
      customizationOptions: document.getElementById('prod-custom-options').value.trim(),
      available: hasVariants
        ? (cleanedVariants.some((v) => v.available && v.stock > 0) ||
            hasInStockCustom ||
            allowMadeToOrder) &&
          isVisibleAvailable
        : (stock > 0 || hasInStockCustom || allowMadeToOrder) && isVisibleAvailable,
      allowMadeToOrder,
      madeToOrderNote: document.getElementById('prod-made-to-order-note').value.trim(),
      includesPouch: document.getElementById('prod-includes-pouch').checked,
      pouchNote: document.getElementById('prod-pouch-note').value.trim(),
      customizable: isCustomizable,
      customFields: isCustomizable
        ? state.draftCustomFields
            .map((f) => ({
              id: f.id,
              label: String(f.label || '').trim(),
              type: f.type || 'text',
              required: Boolean(f.required),
              placeholder: String(f.placeholder || '').trim(),
              options: Array.isArray(f.options)
                ? f.options.map((o) => String(o || '').trim()).filter(Boolean)
                : [],
            }))
            .filter((f) => f.label)
        : [],
      hiddenFromCatalog: document.getElementById('prod-hidden').checked,
      isExample: false,
      image: images[0],
      images,
      variants: cleanedVariants,
      customizationImages: isCustomizable ? state.draftCustomImages : [],
    };

    try {
      if (id) {
        await api(`/api/admin/products/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Producto guardado correctamente ✓');
      } else {
        await api('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Nuevo producto guardado correctamente ✓');
      }
      closeProductModal();
      await loadAllData();
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('delete-product-btn').addEventListener('click', async () => {
    const id = document.getElementById('prod-id').value;
    if (!id) return;
    if (!window.confirm('¿Eliminar este producto del catálogo?')) return;
    await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
    closeProductModal();
    await loadAllData();
    showToast('Producto eliminado');
  });

  // Categorías, Inicio y Nosotros
  document.getElementById('categories-editor').addEventListener('input', (e) => {
    if (e.target.classList.contains('js-cat-label')) {
      const idx = Number(e.target.dataset.index);
      state.draftCategories[idx].label = e.target.value;
    }
  });

  document.getElementById('categories-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-remove-cat')) {
      const idx = Number(e.target.dataset.index);
      state.draftCategories.splice(idx, 1);
      renderSiteEditor();
    }
  });

  document.getElementById('add-category-btn').addEventListener('click', () => {
    const input = document.getElementById('new-category-input');
    const label = input.value.trim();
    if (!label) return;
    state.draftCategories.push({ id: '', label });
    input.value = '';
    renderSiteEditor();
  });

  document.getElementById('save-categories-btn').addEventListener('click', async () => {
    try {
      await api('/api/admin/categories', {
        method: 'PUT',
        body: JSON.stringify({ categories: state.draftCategories }),
      });
      await loadAllData();
      showToast('Categorías guardadas correctamente ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('hero-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.heroImage = await uploadImageFile(file);
      document.getElementById('hero-preview').src = state.heroImage;
      showToast('Foto de portada subida (recuerda presionar Guardar portada)');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('about-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.aboutImage = await uploadImageFile(file);
      document.getElementById('about-preview').src = state.aboutImage;
      showToast('Foto de Nosotros subida (recuerda presionar Guardar apartado)');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Cotizaciones / solicitudes especiales
  document.getElementById('inquiries-list').addEventListener('click', async (e) => {
    if (e.target.classList.contains('js-delete-inquiry')) {
      const id = e.target.dataset.id;
      if (!window.confirm('¿Eliminar esta solicitud?')) return;
      try {
        await api(`/api/admin/inquiries/${encodeURIComponent(id)}`, { method: 'DELETE' });
        await loadAllData();
        showToast('Solicitud eliminada');
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    if (e.target.classList.contains('js-save-inquiry')) {
      const card = e.target.closest('.order-card');
      const id = card.dataset.inquiryId;
      try {
        await api(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: card.querySelector('.js-inq-status').value,
            ownerNotes: card.querySelector('.js-inq-notes').value,
          }),
        });
        await loadAllData();
        showToast('Solicitud actualizada ✓');
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // Próximos eventos UCQV (CRUD)
  document.getElementById('new-event-btn').addEventListener('click', () => openEventModal(null));
  document.getElementById('close-event-modal').addEventListener('click', requestCloseEventModal);
  document.getElementById('cancel-event-btn').addEventListener('click', requestCloseEventModal);
  document.getElementById('admin-events-list').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-edit-event')) {
      const ev = (state.catalog.upcomingEvents || []).find((x) => x.id === e.target.dataset.eventId);
      if (ev) openEventModal(ev);
    }
  });

  document.getElementById('evt-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      document.getElementById('evt-image-url').value = url;
      document.getElementById('evt-image-preview').src = url;
      showToast('Foto del evento subida ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('event-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('evt-id').value;
    const payload = {
      title: document.getElementById('evt-title').value.trim(),
      date: document.getElementById('evt-date').value,
      time: document.getElementById('evt-time').value.trim(),
      location: document.getElementById('evt-location').value.trim(),
      badge: document.getElementById('evt-badge').value.trim(),
      description: document.getElementById('evt-description').value.trim(),
      image: document.getElementById('evt-image-url').value.trim(),
      visible: document.getElementById('evt-visible').checked,
    };

    try {
      if (id) {
        await api(`/api/admin/events/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Evento actualizado ✓');
      } else {
        await api('/api/admin/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Evento agregado ✓');
      }
      closeEventModal();
      await loadAllData();
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('delete-event-btn').addEventListener('click', async () => {
    const id = document.getElementById('evt-id').value;
    if (!id || !window.confirm('¿Eliminar este evento?')) return;
    try {
      await api(`/api/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
      closeEventModal();
      await loadAllData();
      showToast('Evento eliminado');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('save-hero-btn').addEventListener('click', async () => {
    try {
      await api('/api/admin/site', {
        method: 'PUT',
        body: JSON.stringify({
          hero: {
            image: state.heroImage,
            subtitle: document.getElementById('hero-subtitle-input').value.trim(),
            lead: document.getElementById('hero-lead-input').value.trim(),
            quietPhrase: document.getElementById('hero-phrase-input').value.trim(),
          },
        }),
      });
      await loadAllData();
      showToast('Portada guardada correctamente ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Galería destacada (Tríptico + Banner Colección de Fe)
  document.getElementById('showcase-triptych-editor').addEventListener('change', async (e) => {
    const idx = Number(e.target.dataset.index);
    if (!Number.isFinite(idx) || !state.draftShowcase.triptych[idx]) return;

    if (e.target.classList.contains('js-sc-trip-prod')) {
      state.draftShowcase.triptych[idx].productId = e.target.value;
      renderShowcaseEditor();
      state.dirtySections.add('site');
    } else if (e.target.classList.contains('js-sc-trip-file')) {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast('Subiendo foto del tríptico...');
        const url = await uploadImageFile(file);
        state.draftShowcase.triptych[idx].image = url;
        renderShowcaseEditor();
        state.dirtySections.add('site');
        showToast('Foto subida (recuerda presionar Guardar galería destacada)');
      } catch (err) {
        showToast(err.message);
      } finally {
        e.target.value = '';
      }
    }
  });

  document.getElementById('showcase-triptych-editor').addEventListener('input', (e) => {
    if (e.target.classList.contains('js-sc-trip-caption')) {
      const idx = Number(e.target.dataset.index);
      if (Number.isFinite(idx) && state.draftShowcase.triptych[idx]) {
        state.draftShowcase.triptych[idx].caption = e.target.value;
      }
    }
  });

  document.getElementById('showcase-triptych-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-sc-trip-clear-img')) {
      const idx = Number(e.target.dataset.index);
      if (Number.isFinite(idx) && state.draftShowcase.triptych[idx]) {
        state.draftShowcase.triptych[idx].image = '';
        renderShowcaseEditor();
        state.dirtySections.add('site');
      }
    }
  });

  document.getElementById('showcase-banner-title').addEventListener('input', (e) => {
    state.draftShowcase.bannerTitle = e.target.value;
  });

  document.getElementById('showcase-banner-editor').addEventListener('change', async (e) => {
    const side = e.target.dataset.side;
    if (side !== 'left' && side !== 'right') return;
    const fieldKey = side === 'left' ? 'bannerLeftImage' : 'bannerRightImage';

    if (e.target.classList.contains('js-sc-banner-prod')) {
      if (e.target.value) {
        state.draftShowcase[fieldKey] = e.target.value;
        renderShowcaseEditor();
        state.dirtySections.add('site');
      }
    } else if (e.target.classList.contains('js-sc-banner-file')) {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast('Subiendo foto del banner...');
        const url = await uploadImageFile(file);
        state.draftShowcase[fieldKey] = url;
        renderShowcaseEditor();
        state.dirtySections.add('site');
        showToast('Foto subida (recuerda presionar Guardar galería destacada)');
      } catch (err) {
        showToast(err.message);
      } finally {
        e.target.value = '';
      }
    }
  });

  document.getElementById('showcase-banner-editor').addEventListener('click', (e) => {
    if (e.target.classList.contains('js-sc-banner-clear')) {
      const side = e.target.dataset.side;
      const fieldKey = side === 'left' ? 'bannerLeftImage' : 'bannerRightImage';
      state.draftShowcase[fieldKey] = '';
      renderShowcaseEditor();
      state.dirtySections.add('site');
    }
  });

  document.getElementById('save-showcase-btn').addEventListener('click', async () => {
    try {
      await api('/api/admin/site', {
        method: 'PUT',
        body: JSON.stringify({
          showcase: {
            triptych: state.draftShowcase.triptych,
            bannerTitle: document.getElementById('showcase-banner-title').value.trim() || 'Colección de Fe',
            bannerLeftImage: state.draftShowcase.bannerLeftImage,
            bannerRightImage: state.draftShowcase.bannerRightImage,
          },
        }),
      });
      await loadAllData();
      showToast('Galería destacada guardada correctamente ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('save-about-btn').addEventListener('click', async () => {
    const storyRaw = document.getElementById('about-story-input').value;
    const paragraphs = storyRaw
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    try {
      await api('/api/admin/site', {
        method: 'PUT',
        body: JSON.stringify({
          about: {
            image: state.aboutImage,
            eyebrow: document.getElementById('about-eyebrow-input').value.trim(),
            title: document.getElementById('about-title-input').value.trim(),
            lead: document.getElementById('about-lead-input').value.trim(),
            paragraphs,
            quote: document.getElementById('about-quote-input').value.trim(),
          },
        }),
      });
      await loadAllData();
      showToast('Apartado Nosotros guardado correctamente ✓');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Telegram
  document.getElementById('tg-detect-btn').addEventListener('click', async () => {
    const tokenInput = document.getElementById('tg-token-input').value.trim();
    try {
      const res = await api('/api/admin/telegram/detect-chat', {
        method: 'POST',
        body: JSON.stringify({ botToken: tokenInput }),
      });
      document.getElementById('tg-chatid-input').value = res.chatId;
      showToast(`Chat ID detectado (${res.chatName}): ${res.chatId}`);
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('tg-save-btn').addEventListener('click', async () => {
    const botToken = document.getElementById('tg-token-input').value.trim();
    const chatId = document.getElementById('tg-chatid-input').value.trim();
    const enabled = document.getElementById('tg-enabled-input').checked;
    const payload = { chatId, enabled };
    if (botToken) payload.botToken = botToken;

    try {
      const saved = await api('/api/admin/telegram', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      state.telegram = saved;
      state.dirtySections.delete('telegram');
      renderTelegram();
      if (saved.webhookSync?.webhookRegistered) {
        showToast('Bot guardado y asistente interactivo activado en Telegram ✓');
      } else {
        showToast('Configuración de Telegram guardada en Supabase ✓');
      }
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('tg-reminders-btn').addEventListener('click', async () => {
    try {
      const res = await api('/api/admin/telegram/check-reminders', { method: 'POST' });
      showToast(
        res.sentCount > 0
          ? `Se enviaron ${res.sentCount} recordatorio(s) a tu Telegram 🤍`
          : 'Todo al día: no hay recordatorios nuevos pendientes para hoy.'
      );
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('tg-test-btn').addEventListener('click', async () => {
    try {
      await api('/api/admin/telegram/test', { method: 'POST' });
      showToast('Mensaje de prueba enviado a tu Telegram 🤍');
    } catch (err) {
      showToast(`No se pudo enviar: ${err.message}`);
    }
  });

  // Confirmación estética (cambios sin guardar)
  document.getElementById('confirm-modal-cancel').addEventListener('click', () => resolveConfirmModal(false));
  document.getElementById('confirm-modal-accept').addEventListener('click', () => resolveConfirmModal(true));
  document.getElementById('unsaved-confirm-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) resolveConfirmModal(false);
  });

  // Cerrar modales al hacer clic fuera (backdrop) verificando cambios pendientes
  document.getElementById('product-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) requestCloseProductModal();
  });
  document.getElementById('bulk-upload-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) requestCloseBulkUploadModal();
  });
  document.getElementById('event-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) requestCloseEventModal();
  });
  document.getElementById('manual-order-modal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) requestCloseManualOrderModal();
  });

  // Detectar cambios pendientes en formularios de pestañas (Sitio, Telegram, Pedidos, Productos, Cotizaciones)
  const markDirtyTab = (tabKey) => {
    state.dirtySections.add(tabKey);
  };
  document.getElementById('tab-site').addEventListener('input', () => markDirtyTab('site'));
  document.getElementById('tab-site').addEventListener('change', (e) => {
    if (e.target.id === 'hero-file-input' || e.target.id === 'about-file-input') return;
    markDirtyTab('site');
  });
  document.getElementById('tab-telegram').addEventListener('input', () => markDirtyTab('telegram'));
  document.getElementById('tab-telegram').addEventListener('change', () => markDirtyTab('telegram'));
  document.getElementById('orders-list').addEventListener('input', () => markDirtyTab('orders'));
  document.getElementById('orders-list').addEventListener('change', () => markDirtyTab('orders'));
  document.getElementById('products-list').addEventListener('input', () => markDirtyTab('products'));
  document.getElementById('inquiries-list').addEventListener('input', () => markDirtyTab('inquiries'));
  document.getElementById('inquiries-list').addEventListener('change', () => markDirtyTab('inquiries'));

  // Recordar filtro de categoría al recargar
  document.getElementById('products-category-filter').addEventListener('change', (e) => {
    sessionStorage.setItem('ucqv_admin_prod_cat', e.target.value || 'todos');
  });

  // Guardar posición de scroll y proteger recarga si hay cambios sin guardar
  let scrollSaveTimer = null;
  window.addEventListener(
    'scroll',
    () => {
      clearTimeout(scrollSaveTimer);
      scrollSaveTimer = setTimeout(() => {
        sessionStorage.setItem('ucqv_admin_scroll', String(window.scrollY || 0));
      }, 150);
    },
    { passive: true }
  );

  window.addEventListener('beforeunload', (e) => {
    sessionStorage.setItem('ucqv_admin_tab', state.tab);
    sessionStorage.setItem('ucqv_admin_scroll', String(window.scrollY || 0));
    const activeCard = getActiveModalCard();
    if (activeCard) {
      sessionStorage.setItem('ucqv_admin_modal_scroll', String(activeCard.scrollTop || 0));
    }
    if (hasAnyUnsavedChanges()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

async function init() {
  bindEvents();
  // Restaurar la pestaña exacta donde estábamos antes de recargar
  const initialTab = getInitialTab();
  await switchTab(initialTab, { force: true });

  try {
    const auth = await fetch('/api/admin/auth-status', {
      headers: state.password ? { 'X-Admin-Password': state.password } : {},
    }).then((r) => r.json());

    const catalogLink = document.getElementById('public-catalog-link');
    if (catalogLink && auth.publicCatalogUrl && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      catalogLink.href = auth.publicCatalogUrl;
    } else if (catalogLink && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      catalogLink.href = 'http://localhost:5173/';
    }

    const storageNote = document.getElementById('storage-mode-note');
    if (storageNote) {
      storageNote.textContent = auth.cloudStorage
        ? 'Conectado a Supabase 24/7 · Tus cambios se guardan en la nube al instante.'
        : 'Modo local · Los cambios se guardan en esta computadora.';
    }

    const cloudBanner = document.getElementById('cloud-health-banner');
    if (cloudBanner && auth.cloudStorage && auth.cloudHealth) {
      if (auth.cloudHealth.lastError) {
        cloudBanner.className = 'cloud-banner cloud-banner--error';
        cloudBanner.textContent = `⚠️ Atención: ${auth.cloudHealth.lastError}. Revisa SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en Render para que tus cambios no se pierdan al reiniciarse el servidor.`;
      } else if (auth.cloudHealth.connected) {
        cloudBanner.className = 'cloud-banner cloud-banner--ok';
        cloudBanner.textContent =
          '✓ Conectado a Supabase: tus cambios de productos, stock, textos y pedidos se guardan de forma permanente.';
      }
    }

    if (auth.requiresPassword && !auth.authorized) {
      showAuthGate();
      return;
    }
    await loadAllData();
    // Restaurar posición de scroll aproximada después de pintar la pestaña
    const savedScroll = Number(sessionStorage.getItem('ucqv_admin_scroll') || 0);
    if (savedScroll > 0) {
      window.requestAnimationFrame(() => window.scrollTo(0, savedScroll));
    }
    // Reabrir exactamente la misma ventana (ej. Editar producto) si estaba abierta al recargar
    restoreOpenModalAfterReload();
  } catch (err) {
    showToast(`No se pudo conectar al servidor privado: ${err.message}`);
  }
}

init();
