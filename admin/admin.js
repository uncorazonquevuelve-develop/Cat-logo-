/* ==========================================================================
 * LÓGICA DEL PANEL PRIVADO — UN CORAZÓN QUE VUELVE (UCQV)
 * ========================================================================== */

const state = {
  tab: 'dashboard',
  password: sessionStorage.getItem('ucqv_admin_pw') || '',
  dashboard: null,
  orders: [],
  statuses: [],
  catalog: { products: [], categories: [], hero: {}, about: {} },
  telegram: {},
  draftCategories: [],
  heroImage: '',
  aboutImage: '',
};

const TAB_TITLES = {
  dashboard: 'Dashboard',
  orders: 'Pedidos recibidos',
  products: 'Productos y Stock',
  site: 'Categorías, Inicio y Nosotros',
  telegram: 'Bot de Telegram',
};

function formatMXN(value) {
  const num = Number(value) || 0;
  return `$${num.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
}

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (state.password) {
    headers['X-Admin-Password'] = state.password;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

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
  const [dashboard, ordersRes, catalog, telegram] = await Promise.all([
    api('/api/admin/dashboard'),
    api('/api/admin/orders'),
    api('/api/admin/catalog'),
    api('/api/admin/telegram'),
  ]);

  state.dashboard = dashboard;
  state.orders = ordersRes.orders || [];
  state.statuses = ordersRes.statuses || dashboard.statuses || [];
  state.catalog = catalog;
  state.telegram = telegram;
  state.draftCategories = (catalog.categories || []).filter((c) => c.id !== 'todos');
  state.heroImage = catalog.hero?.image || '/assets/products/hero-collection.jpg';
  state.aboutImage = catalog.about?.image || '/assets/products/detalle-cajita.jpg';

  updateOrdersBadge();
  renderDashboard();
  renderOrdersFilters();
  renderOrders();
  renderProductsFilters();
  renderProducts();
  renderSiteEditor();
  renderTelegram();
}

function updateOrdersBadge() {
  const pending = state.dashboard?.summary?.pendingOrdersCount || 0;
  const badge = document.getElementById('nav-orders-badge');
  if (pending > 0) {
    badge.textContent = String(pending);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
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
      <p class="kpi-card__sub">Confirmados y cerrados</p>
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

  // Lo más pedido
  const topEl = document.getElementById('dashboard-top-products');
  if (!d.topProducts || d.topProducts.length === 0) {
    topEl.innerHTML = `<p class="muted">Cuando lleguen los primeros pedidos, aquí verás los productos más solicitados.</p>`;
  } else {
    const maxUnits = Math.max(...d.topProducts.map((p) => p.units), 1);
    topEl.innerHTML = `
      <div class="rank-list">
        ${d.topProducts
          .map((item) => {
            const pct = Math.round((item.units / maxUnits) * 100);
            return `
              <div class="rank-item">
                <img src="${escapeHtml(item.image || '/assets/products/rosario-azul.jpg')}" alt="${escapeHtml(item.name)}" class="rank-item__img" />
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

  // Estados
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

  // Recientes
  const recentEl = document.getElementById('dashboard-recent-orders');
  if (!d.recentOrders || d.recentOrders.length === 0) {
    recentEl.innerHTML = `<p class="muted">Todavía no hay pedidos registrados. Haz un pedido de prueba en el catálogo público para verlo aparecer aquí al instante.</p>`;
  } else {
    recentEl.innerHTML = d.recentOrders
      .map((order) => {
        const statusLabel =
          state.statuses.find((st) => st.key === order.status)?.label || order.status;
        return `
          <div class="status-row">
            <div>
              <strong>#${escapeHtml(order.folio)}</strong> · ${escapeHtml(order.customer.name)}
              <div class="muted small">${escapeHtml(order.formattedDate)} · ${order.totalQuantity} pzas</div>
            </div>
            <div style="text-align: right">
              <div><strong>${formatMXN(order.subtotal)}</strong></div>
              <span class="pill">${escapeHtml(statusLabel)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Stock bajo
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

function getStatusPillClass(statusKey) {
  if (['pagado', 'en_preparacion', 'enviado', 'entregado'].includes(statusKey)) {
    return 'pill--ok';
  }
  if (['pendiente_de_pago', 'disponibilidad_confirmada'].includes(statusKey)) {
    return 'pill--warn';
  }
  return '';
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
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const container = document.getElementById('orders-list');
  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p class="muted">No hay pedidos que coincidan con este filtro.</p></div>`;
    return;
  }

  container.innerHTML = filtered
    .map((order) => {
      const statusLabel =
        state.statuses.find((st) => st.key === order.status)?.label || order.status;
      const igClean = (order.customer?.instagram || '').replace(/^@/, '');
      const igHref = igClean ? `https://www.instagram.com/${encodeURIComponent(igClean)}/` : '';

      return `
        <article class="order-card" data-folio="${escapeHtml(order.folio)}">
          <div class="order-card__head">
            <div>
              <h3 class="order-card__folio">Pedido #${escapeHtml(order.folio)}</h3>
              <span class="muted small">${escapeHtml(order.formattedDate)}</span>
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
                    <span>${item.quantity} × ${escapeHtml(item.name)} <span class="muted">(${escapeHtml(item.code)})</span></span>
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
              <p class="order-card__section-title">Datos de contacto (por si no te escribió por DM)</p>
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
                ${order.customer?.customization ? `<span><strong>Personalización:</strong> ${escapeHtml(order.customer.customization)}</span>` : ''}
                ${order.customer?.notes ? `<span><strong>Notas cliente:</strong> ${escapeHtml(order.customer.notes)}</span>` : ''}
              </div>
            </div>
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
              <span>Notas internas UCQV (guía, pago, etc.)</span>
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
// RENDER: PRODUCTOS Y STOCK
// ============================================================================

function renderProductsFilters() {
  const select = document.getElementById('products-category-filter');
  const current = select.value || 'todos';
  select.innerHTML = (state.catalog.categories || [])
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`)
    .join('');
  select.value = current;
}

function renderProducts() {
  const query = (document.getElementById('products-search').value || '').trim().toLowerCase();
  const cat = document.getElementById('products-category-filter').value || 'todos';

  const filtered = (state.catalog.products || []).filter((p) => {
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
      const statusClass = !p.available || stockNum === 0 ? 'pill--danger' : stockNum <= 2 ? 'pill--warn' : 'pill--ok';

      return `
        <article class="prod-card" data-product-id="${escapeHtml(p.id)}">
          <div class="prod-card__top">
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="prod-card__img" />
            <div>
              <h3 class="prod-card__name">${escapeHtml(p.name)}</h3>
              <div class="muted small">${escapeHtml(p.code)} · ${escapeHtml(catLabel)}</div>
              <div style="margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap;">
                <span class="pill ${statusClass}">
                  ${!p.available || stockNum === 0 ? 'Agotado' : `Stock: ${stockNum}`}
                </span>
                ${p.isExample ? '<span class="pill">Ejemplo</span>' : ''}
              </div>
            </div>
          </div>

          <div class="prod-card__quick">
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
            <span class="muted small">${escapeHtml((p.details || p.description || '').slice(0, 48))}</span>
            <button type="button" class="btn btn--outline btn--sm js-edit-product">
              Editar todo
            </button>
          </div>
        </article>
      `;
    })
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
  document.getElementById('prod-customizable').checked = Boolean(product?.customizable);
  document.getElementById('prod-example').checked = isNew ? false : Boolean(product?.isExample);

  const imgUrl = product?.image || '/assets/products/rosario-azul.jpg';
  document.getElementById('prod-image-url').value = imgUrl;
  document.getElementById('prod-image-preview').src = imgUrl;

  const deleteBtn = document.getElementById('delete-product-btn');
  if (isNew) {
    deleteBtn.classList.add('hidden');
  } else {
    deleteBtn.classList.remove('hidden');
  }

  modal.classList.remove('hidden');
}

function closeProductModal() {
  document.getElementById('product-modal').classList.add('hidden');
}

// ============================================================================
// RENDER: CATEGORÍAS, INICIO Y NOSOTROS
// ============================================================================

function renderSiteEditor() {
  const catWrap = document.getElementById('categories-editor');
  catWrap.innerHTML = state.draftCategories
    .map(
      (cat, idx) => `
      <div class="category-row">
        <input
          type="text"
          class="input js-cat-label"
          data-index="${idx}"
          value="${escapeHtml(cat.label)}"
        />
        <button type="button" class="btn btn--danger btn--sm js-remove-cat" data-index="${idx}">
          Quitar
        </button>
      </div>
    `
    )
    .join('');

  const hero = state.catalog.hero || {};
  document.getElementById('hero-preview').src = state.heroImage;
  document.getElementById('hero-subtitle-input').value = hero.subtitle || '';
  document.getElementById('hero-lead-input').value = hero.lead || '';
  document.getElementById('hero-phrase-input').value = hero.quietPhrase || '';

  const about = state.catalog.about || {};
  document.getElementById('about-preview').src = state.aboutImage;
  document.getElementById('about-eyebrow-input').value = about.eyebrow || '';
  document.getElementById('about-title-input').value = about.title || '';
  document.getElementById('about-lead-input').value = about.lead || '';
  document.getElementById('about-story-input').value = (about.paragraphs || []).join('\n\n');
  document.getElementById('about-quote-input').value = about.quote || '';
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
}

// ============================================================================
// NAVEGACIÓN Y EVENTOS
// ============================================================================

function switchTab(tabName) {
  state.tab = tabName;
  document.getElementById('page-title').textContent = TAB_TITLES[tabName] || 'Panel';
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('nav-btn--active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
  });
}

function bindEvents() {
  // Tabs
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

      await api(`/api/admin/orders/${encodeURIComponent(folio)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          shippingCost: shippingRaw === '' ? null : Number(shippingRaw),
          ownerNotes,
        }),
      });
      await loadAllData();
      showToast(`Pedido #${folio} actualizado`);
    }
  });

  // Filtros y acciones rápidas de productos
  document.getElementById('products-search').addEventListener('input', renderProducts);
  document.getElementById('products-category-filter').addEventListener('change', renderProducts);
  document.getElementById('new-product-btn').addEventListener('click', () => openProductModal(null));

  document.getElementById('products-list').addEventListener('click', async (e) => {
    const card = e.target.closest('.prod-card');
    if (!card) return;
    const product = state.catalog.products.find((p) => p.id === card.dataset.productId);
    if (!product) return;

    if (e.target.classList.contains('js-edit-product')) {
      openProductModal(product);
      return;
    }

    if (e.target.classList.contains('js-quick-save')) {
      const price = Number(card.querySelector('.js-quick-price').value) || 0;
      const stock = Math.max(0, Number.parseInt(card.querySelector('.js-quick-stock').value, 10) || 0);
      await api(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...product,
          price,
          stock,
          available: stock > 0,
          availabilityLabel: stock > 0 ? 'Disponible' : 'Agotado',
        }),
      });
      await loadAllData();
      showToast(`Precio y stock de "${product.name}" actualizados`);
    }
  });

  // Modal de producto
  document.getElementById('close-product-modal').addEventListener('click', closeProductModal);
  document.getElementById('cancel-product-btn').addEventListener('click', closeProductModal);
  document.getElementById('prod-image-url').addEventListener('input', (e) => {
    document.getElementById('prod-image-preview').src = e.target.value;
  });

  document.getElementById('prod-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      document.getElementById('prod-image-url').value = url;
      document.getElementById('prod-image-preview').src = url;
      showToast('Fotografía subida correctamente');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('prod-id').value;
    const stock = Math.max(0, Number.parseInt(document.getElementById('prod-stock').value, 10) || 0);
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
      available: stock > 0 && document.getElementById('prod-available').checked,
      customizable: document.getElementById('prod-customizable').checked,
      isExample: document.getElementById('prod-example').checked,
      image: document.getElementById('prod-image-url').value.trim(),
    };

    if (id) {
      await api(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('Producto actualizado en el catálogo');
    } else {
      await api('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Nuevo producto agregado al catálogo');
    }
    closeProductModal();
    await loadAllData();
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

  // Categorías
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
    await api('/api/admin/categories', {
      method: 'PUT',
      body: JSON.stringify({ categories: state.draftCategories }),
    });
    await loadAllData();
    showToast('Categorías guardadas');
  });

  // Subir foto Hero y About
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

  document.getElementById('save-hero-btn').addEventListener('click', async () => {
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
    showToast('Portada actualizada en el catálogo');
  });

  document.getElementById('save-about-btn').addEventListener('click', async () => {
    const storyRaw = document.getElementById('about-story-input').value;
    const paragraphs = storyRaw
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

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
    showToast('Apartado Nosotros actualizado');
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

    state.telegram = await api('/api/admin/telegram', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    renderTelegram();
    showToast('Configuración de Telegram guardada');
  });

  document.getElementById('tg-test-btn').addEventListener('click', async () => {
    try {
      await api('/api/admin/telegram/test', { method: 'POST' });
      showToast('Mensaje de prueba enviado a tu Telegram 🤍');
    } catch (err) {
      showToast(`No se pudo enviar: ${err.message}`);
    }
  });
}

async function init() {
  bindEvents();
  try {
    const auth = await fetch('/api/admin/auth-status', {
      headers: state.password ? { 'X-Admin-Password': state.password } : {},
    }).then((r) => r.json());

    if (auth.requiresPassword && !auth.authorized) {
      showAuthGate();
      return;
    }
    await loadAllData();
  } catch (err) {
    showToast(`No se pudo conectar al servidor privado: ${err.message}`);
  }
}

init();
