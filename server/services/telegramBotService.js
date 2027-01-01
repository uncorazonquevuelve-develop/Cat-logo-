import { SERVER_CONFIG } from '../config/env.js';
import { ORDER_STATUSES, ORDER_STATUS_KEYS, getOrderStatusInfo } from '../../src/data/orderStatuses.js';
import {
  deductStockForOrder,
  findProductsByQuery,
  flushCloudPersistence,
  getDashboardStats,
  getSentReminders,
  getSortedProducts,
  markRemindersSent,
  normalizeFolioInput,
  readStore,
  updateOrderAdmin,
  updateProductQuickByQuery,
} from './storeService.js';
import {
  buildOrderActionKeyboard,
  buildTelegramOrderText,
  callTelegramApi,
  formatMXN,
  getEffectiveTelegramConfig,
  sendTelegramMessage,
} from './telegramService.js';

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function getTodayInTimeZone(timeZone = SERVER_CONFIG.timeZone || 'America/Mexico_City') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function diffDaysYmd(fromYmd, toYmd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(toYmd)) {
    return null;
  }
  const [y1, m1, d1] = fromYmd.split('-').map(Number);
  const [y2, m2, d2] = toYmd.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (24 * 60 * 60 * 1000));
}

function formatReadableDate(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ''))) return ymd || 'Por definir';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(y, m - 1, d));
}

function parseUserDate(raw) {
  const clean = normalizeText(raw);
  const today = getTodayInTimeZone();
  if (clean === 'hoy') return today;
  if (clean === 'manana') {
    const [y, m, d] = today.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().slice(0, 10);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const dmy = clean.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    let year = dmy[3] ? dmy[3] : today.slice(0, 4);
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }
  return '';
}

function resolveStatusAlias(raw) {
  const s = normalizeText(raw).replace(/\s+/g, '_');
  if (!s) return null;
  const exact = ORDER_STATUSES.find((st) => st.key === s);
  if (exact) return exact.key;

  const aliases = [
    { keys: ['generado', 'nuevo'], target: ORDER_STATUS_KEYS.GENERATED },
    { keys: ['recibido'], target: ORDER_STATUS_KEYS.RECEIVED },
    { keys: ['confirmado', 'disponible', 'disponibilidad'], target: ORDER_STATUS_KEYS.AVAILABILITY_CONFIRMED },
    { keys: ['pendiente', 'pendiente_pago', 'por_pagar'], target: ORDER_STATUS_KEYS.PENDING_PAYMENT },
    { keys: ['parcial', 'anticipo', 'pagado_parcial', 'pago_parcial', 'parcialmente'], target: ORDER_STATUS_KEYS.PARTIALLY_PAID },
    { keys: ['pagado', 'liquidado', 'completo'], target: ORDER_STATUS_KEYS.PAID },
    { keys: ['preparacion', 'en_preparacion', 'produccion', 'haciendo'], target: ORDER_STATUS_KEYS.IN_PREPARATION },
    { keys: ['enviado', 'en_camino', 'paqueteria'], target: ORDER_STATUS_KEYS.SHIPPED },
    { keys: ['entregado', 'finalizado', 'listo'], target: ORDER_STATUS_KEYS.DELIVERED },
  ];

  for (const group of aliases) {
    if (group.keys.some((k) => s === k || s.includes(k))) {
      return group.target;
    }
  }
  return null;
}

export function buildMainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '📦 Pedidos pendientes', callback_data: 'menu:pending' },
        { text: '🚚 Próximas entregas', callback_data: 'menu:deliveries' },
      ],
      [
        { text: '📅 Eventos y agenda', callback_data: 'menu:events' },
        { text: '📊 Resumen del negocio', callback_data: 'menu:summary' },
      ],
      [
        { text: '⚠️ Stock bajo / Agotados', callback_data: 'menu:lowstock' },
        { text: '⏰ Recordatorios (1–2 días)', callback_data: 'menu:reminders' },
      ],
      [
        { text: '❓ Ver comandos y ejemplos', callback_data: 'menu:help' },
      ],
    ],
  };
}

function buildPendingOrdersReport() {
  const store = readStore();
  const active = (store.orders || []).filter(
    (o) => o.status !== ORDER_STATUS_KEYS.DELIVERED
  );

  if (active.length === 0) {
    return {
      text: '🤍 ¡Todo al día! No tienes pedidos pendientes por entregar en este momento.',
      replyMarkup: buildMainMenuKeyboard(),
    };
  }

  const lines = [`📦 Pedidos activos / por atender (${active.length}):`, ''];
  const quickButtons = [];

  for (const o of active.slice(0, 12)) {
    const st = getOrderStatusInfo(o.status).label;
    const dateTag = o.deliveryDate
      ? ` · Entrega: ${formatReadableDate(o.deliveryDate)}`
      : o.customer?.requestedDate
        ? ` · Pide para: ${formatReadableDate(o.customer.requestedDate)}`
        : '';
    const amount = formatMXN(o.finalTotal ?? o.subtotal);
    lines.push(
      `• #${o.folio} — ${o.customer?.name || 'Sin nombre'} (${o.totalQuantity} pzas · ${amount})\n  Estado: ${st}${dateTag}${o.stockDeducted ? ' · Stock ✓' : ''}`
    );
    if (quickButtons.length < 6) {
      quickButtons.push({ text: `Ver #${o.folio}`, callback_data: `order:${o.folio}` });
    }
  }

  if (active.length > 12) {
    lines.push('', `… y ${active.length - 12} más en tu panel privado.`);
  }
  lines.push('', 'Toca un folio abajo o escribe `/pedido 5` para abrirlo y cambiar su estatus.');

  const rows = [];
  for (let i = 0; i < quickButtons.length; i += 3) {
    rows.push(quickButtons.slice(i, i + 3));
  }
  rows.push([{ text: '⬅️ Menú principal', callback_data: 'menu:home' }]);

  return {
    text: lines.join('\n'),
    replyMarkup: { inline_keyboard: rows },
  };
}

function buildDeliveriesReport() {
  const store = readStore();
  const today = getTodayInTimeZone();
  const entries = [];

  for (const o of store.orders || []) {
    if (o.status === ORDER_STATUS_KEYS.DELIVERED) continue;
    if (o.productionDate && !o.productionDone) {
      entries.push({ date: o.productionDate, kind: '🧶 Producción', order: o });
    }
    if (o.deliveryDate) {
      entries.push({ date: o.deliveryDate, kind: '🚚 Entrega', order: o });
    } else if (o.customer?.requestedDate) {
      entries.push({ date: o.customer.requestedDate, kind: '🗓️ Solicitada', order: o });
    }
  }

  entries.sort((a, b) => a.date.localeCompare(b.date));

  const unscheduled = (store.orders || []).filter(
    (o) =>
      o.status !== ORDER_STATUS_KEYS.DELIVERED &&
      !o.deliveryDate &&
      !o.productionDate &&
      !o.customer?.requestedDate
  );

  const lines = ['🚚 Agenda de producción y entregas:', ''];

  if (entries.length === 0) {
    lines.push('No hay entregas ni fechas de producción agendadas todavía.');
  } else {
    for (const ev of entries.slice(0, 14)) {
      const diff = diffDaysYmd(today, ev.date);
      let urgency = '';
      if (diff !== null) {
        if (diff < 0) urgency = ' ⚠️ ATRASADO';
        else if (diff === 0) urgency = ' ⭐ HOY';
        else if (diff === 1) urgency = ' 🔔 MAÑANA';
        else if (diff === 2) urgency = ' ⏰ EN 2 DÍAS';
      }
      const st = getOrderStatusInfo(ev.order.status).label;
      lines.push(
        `• ${ev.kind} · ${formatReadableDate(ev.date)}${urgency}\n  #${ev.order.folio} — ${ev.order.customer?.name || ''} (${ev.order.totalQuantity} pzas · ${st})`
      );
    }
  }

  if (unscheduled.length > 0) {
    lines.push(
      '',
      `📌 Pedidos activos sin fecha asignada (${unscheduled.length}): ${unscheduled
        .slice(0, 6)
        .map((o) => `#${o.folio}`)
        .join(', ')}`
    );
    lines.push('Puedes asignar fecha escribiendo: /entrega 5 2027-01-20');
  }

  return {
    text: lines.join('\n'),
    replyMarkup: buildMainMenuKeyboard(),
  };
}

function buildEventsReport() {
  const store = readStore();
  const today = getTodayInTimeZone();
  const events = (store.upcomingEvents || [])
    .filter((ev) => ev.visible !== false)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));

  if (events.length === 0) {
    return {
      text: '📅 No tienes eventos presenciales registrados por ahora (en tu página pública aparece "Próximamente").',
      replyMarkup: buildMainMenuKeyboard(),
    };
  }

  const lines = [`📅 Próximos eventos presenciales UCQV (${events.length}):`, ''];
  for (const ev of events) {
    const diff = ev.date ? diffDaysYmd(today, ev.date) : null;
    const tag =
      diff === 0
        ? ' ⭐ HOY'
        : diff === 1
          ? ' 🔔 MAÑANA'
          : diff === 2
            ? ' ⏰ EN 2 DÍAS'
            : '';
    lines.push(
      `• ${ev.title}${tag}\n  📆 ${formatReadableDate(ev.date)}${ev.time ? ` · ${ev.time}` : ''}${ev.location ? `\n  📍 ${ev.location}` : ''}`
    );
  }

  return {
    text: lines.join('\n'),
    replyMarkup: buildMainMenuKeyboard(),
  };
}

function buildSummaryReport() {
  const stats = getDashboardStats();
  const s = stats.summary;
  const lines = [
    '📊 Resumen de Un corazón que vuelve (UCQV)',
    '',
    `🛍️ Pedidos totales: ${s.totalOrders} (${s.totalItemsRequested} piezas)`,
    `⏳ Pendientes por confirmar/pago: ${s.pendingOrdersCount} (${formatMXN(s.pendingSubtotal)})`,
    `💰 Ventas confirmadas/pagadas: ${s.paidOrCompletedCount} (${formatMXN(s.totalRevenueConfirmed)})`,
    `🚚 Entregas/producción agendadas: ${s.scheduledDeliveriesCount}`,
    `✨ Solicitudes especiales nuevas: ${s.newInquiriesCount}`,
    `📦 Catálogo: ${s.totalProducts} productos (${s.outOfStockCount} agotados)`,
  ];

  if (stats.topProducts.length > 0) {
    lines.push('', '⭐ Lo más pedido:');
    for (const tp of stats.topProducts.slice(0, 5)) {
      lines.push(`• ${tp.name} — ${tp.units} pzas`);
    }
  }

  return {
    text: lines.join('\n'),
    replyMarkup: buildMainMenuKeyboard(),
  };
}

function buildLowStockReport() {
  const store = readStore();
  const products = getSortedProducts(store, { includeHidden: false });
  const low = [];

  for (const p of products) {
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const lowVariants = variants.filter(
      (v) => v.available === false || (Number(v.stock) || 0) <= 2
    );
    const stockNum = Number(p.stock) || 0;
    if (!p.available || stockNum <= 2 || lowVariants.length > 0) {
      let detail = '';
      if (variants.length > 0) {
        detail = variants
          .map((v) => `${v.name}: ${Number(v.stock) || 0}`)
          .join(' · ');
      } else if (!p.available) {
        detail = 'Agotado / Pausado';
      } else if (stockNum === 0 && p.allowMadeToOrder) {
        detail = 'Stock 0 (activo Sobre pedido)';
      } else {
        detail = `Stock: ${stockNum}`;
      }
      low.push(`• ${p.name} [${p.code}] — ${detail}`);
    }
  }

  if (low.length === 0) {
    return {
      text: '✅ ¡Súper bien! Todos tus productos publicados tienen más de 2 piezas en stock.',
      replyMarkup: buildMainMenuKeyboard(),
    };
  }

  const lines = [
    `⚠️ Productos con stock bajo (≤ 2) o agotados (${low.length}):`,
    '',
    ...low.slice(0, 20),
    '',
    'Para ajustar stock rápido escribe por ejemplo: /stock CAN-010 5',
  ];

  return {
    text: lines.join('\n'),
    replyMarkup: buildMainMenuKeyboard(),
  };
}

function buildAvailabilityResponse(query) {
  const store = readStore();
  if (!query) {
    const products = getSortedProducts(store, { includeHidden: false });
    if (products.length === 0) {
      return 'Aún no tienes productos cargados en el catálogo.';
    }
    const lines = [`📦 Inventario actual (${products.length} productos publicados):`, ''];
    for (const p of products.slice(0, 20)) {
      const stateTag = !p.available
        ? 'Agotado'
        : (Number(p.stock) || 0) === 0 && p.allowMadeToOrder
          ? 'Sobre pedido (stock 0)'
          : `Stock: ${Number(p.stock) || 0}`;
      lines.push(`• ${p.name} [${p.code}] · ${formatMXN(p.price)} · ${stateTag}`);
    }
    if (products.length > 20) {
      lines.push('', `… y ${products.length - 20} más. Busca uno específico: /stock rosario rosa`);
    }
    return lines.join('\n');
  }

  const matches = findProductsByQuery(query);
  if (matches.length === 0) {
    return `No encontré ningún producto que coincida con "${query}". Prueba con el código (ej. CAN-010) o una palabra del nombre.`;
  }

  const lines = [`🔍 Disponibilidad para "${query}" (${matches.length}):`, ''];
  for (const p of matches.slice(0, 8)) {
    const stockNum = Number(p.stock) || 0;
    const statusText = !p.available
      ? '❌ Agotado / Pausado'
      : stockNum === 0 && p.allowMadeToOrder
        ? '✨ Sobre pedido (0 en stock físico)'
        : `✅ Disponible (${stockNum} en stock)`;
    lines.push(
      `• ${p.name} [${p.code}]${p.hiddenFromCatalog ? ' (Borrador oculto)' : ''}\n  Precio: ${formatMXN(p.price)} · ${statusText}`
    );

    if (Array.isArray(p.variants) && p.variants.length > 0) {
      const vList = p.variants
        .map((v) => `${v.name}: ${Number(v.stock) || 0}`)
        .join(' | ');
      lines.push(`  Modelos: ${vList}`);
    }

    const customInStock = Array.isArray(p.customizationImages)
      ? p.customizationImages.filter((c) => c.inStock && (Number(c.stock) || 0) > 0)
      : [];
    if (customInStock.length > 0) {
      const cList = customInStock
        .map((c) => `${c.label || 'Diseño'}: ${c.stock}`)
        .join(' | ');
      lines.push(`  Fotos en stock tal cual: ${cList}`);
    }
  }

  if (matches.length === 1) {
    const code = matches[0].code;
    lines.push(
      '',
      `Comandos rápidos para ${code}:`,
      `• /stock ${code} -1 (descontar 1)`,
      `• /stock ${code} 5 (fijar stock en 5)`,
      `• /precio ${code} 150 (cambiar precio)`
    );
  }

  return lines.join('\n');
}

function buildHelpText() {
  return [
    '🤍 Asistente privado de Un corazón que vuelve (UCQV)',
    '',
    '📋 CONSULTAS RÁPIDAS (también puedes escribir normal):',
    '• /menu — Menú con botones',
    '• /pendientes — Pedidos activos / por hacer',
    '• /entregas — Entregas y fechas de producción',
    '• /eventos — Próximos eventos presenciales',
    '• /resumen — Resumen de ventas y lo más pedido',
    '• /agotados — Productos agotados o stock bajo',
    '• /recordatorios — Ver qué cae hoy, mañana o en 2 días',
    '• /pedido 5 — Ver ficha y botones del pedido #UCQV-005',
    '• /stock rosario rosa — Consultar disponibilidad',
    '',
    '✏️ CAMBIAR COSAS DESDE AQUÍ:',
    '• /estatus 5 pagado — Cambia estatus (recibido, confirmado, parcial, pagado, preparacion, enviado, entregado)',
    '• /descontar 5 — Descuenta el stock del pedido #UCQV-005',
    '• /stock CAN-010 -1 — Resta 1 pieza del inventario',
    '• /stock CAN-010 +3 — Suma 3 piezas al inventario',
    '• /stock CAN-010 5 — Fija el stock exacto en 5',
    '• /precio CAN-010 135 — Cambia el precio del producto',
    '• /entrega 5 2027-01-20 — Asigna fecha de entrega (o "hoy" / "mañana")',
    '• /produccion 5 2027-01-18 — Asigna fecha de producción',
    '• /envio 5 150 — Asigna costo de envío y calcula total final',
    '• /nota 5 Entregar con bolsita rosa — Guarda nota interna',
    '• /pausar CAN-010 o /activar CAN-010 — Pausa o reactiva un producto',
    '',
    '⏰ RECORDATORIOS AUTOMÁTICOS:',
    'Te avisaré automáticamente 2 días antes y 1 día antes de tus entregas, fechas de producción y eventos presenciales ✨',
  ].join('\n');
}

/**
 * Revisa entregas, producción, fechas solicitadas y eventos presenciales
 * que caigan exactamente en 2 días o en 1 día (y opcionalmente muestra vista previa).
 */
export async function checkAndSendScheduledReminders({ forcePreview = false } = {}) {
  const store = readStore();
  const today = getTodayInTimeZone();
  const sentMap = getSentReminders();

  const dueSoon = [];
  const toNotify = [];

  for (const order of store.orders || []) {
    if (order.status === ORDER_STATUS_KEYS.DELIVERED) continue;

    const checks = [];
    if (order.deliveryDate) {
      checks.push({ type: 'delivery', label: 'Entrega acordada', date: order.deliveryDate });
    } else if (order.customer?.requestedDate) {
      checks.push({
        type: 'requested',
        label: 'Fecha solicitada por clienta',
        date: order.customer.requestedDate,
      });
    }
    if (order.productionDate && !order.productionDone) {
      checks.push({ type: 'production', label: 'Fecha de producción', date: order.productionDate });
    }

    for (const chk of checks) {
      const diff = diffDaysYmd(today, chk.date);
      if (diff === null || diff < 0 || diff > 2) continue;

      dueSoon.push({ diff, ...chk, order });

      if (diff === 2 || diff === 1) {
        const key = `order:${order.folio}:${chk.type}:${chk.date}:${diff}d`;
        if (!sentMap[key]) {
          toNotify.push({ key, diff, ...chk, order });
        }
      }
    }
  }

  for (const ev of store.upcomingEvents || []) {
    if (ev.visible === false || !ev.date) continue;
    const diff = diffDaysYmd(today, ev.date);
    if (diff === null || diff < 0 || diff > 2) continue;

    dueSoon.push({ diff, type: 'event', label: 'Evento presencial UCQV', date: ev.date, event: ev });

    if (diff === 2 || diff === 1) {
      const key = `event:${ev.id}:${ev.date}:${diff}d`;
      if (!sentMap[key]) {
        toNotify.push({ key, diff, type: 'event', label: 'Evento presencial UCQV', date: ev.date, event: ev });
      }
    }
  }

  if (forcePreview) {
    dueSoon.sort((a, b) => a.diff - b.diff);
    if (dueSoon.length === 0) {
      return {
        sentCount: 0,
        previewText: '⏰ No tienes entregas, fechas de producción ni eventos programados para hoy, mañana ni pasado mañana.',
      };
    }

    const lines = ['⏰ Recordatorios próximos (hoy, mañana y en 2 días):', ''];
    for (const item of dueSoon) {
      const when =
        item.diff === 0 ? '⭐ HOY' : item.diff === 1 ? '🔔 MAÑANA (1 día)' : '⏰ EN 2 DÍAS';
      if (item.event) {
        lines.push(
          `• ${when} — ${item.label}: ${item.event.title}\n  📆 ${formatReadableDate(item.date)}${item.event.time ? ` · ${item.event.time}` : ''}${item.event.location ? ` · 📍 ${item.event.location}` : ''}`
        );
      } else {
        const o = item.order;
        const st = getOrderStatusInfo(o.status).label;
        lines.push(
          `• ${when} — ${item.label}: #${o.folio} (${o.customer?.name || ''})\n  ${o.totalQuantity} pzas · Estado: ${st}`
        );
      }
    }
    return { sentCount: 0, previewText: lines.join('\n') };
  }

  if (toNotify.length === 0) {
    return { sentCount: 0 };
  }

  const sentKeys = [];
  for (const item of toNotify) {
    const leadText =
      item.diff === 1
        ? '🔔 RECORDATORIO (MAÑANA · falta 1 día)'
        : '⏰ RECORDATORIO (faltan 2 días)';

    if (item.event) {
      const ev = item.event;
      const msg = [
        leadText,
        `📅 Evento presencial: ${ev.title}`,
        `🗓️ Fecha: ${formatReadableDate(ev.date)}${ev.time ? ` · ${ev.time}` : ''}`,
        ev.location ? `📍 Lugar: ${ev.location}` : '',
        ev.description ? `📝 ${ev.description}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const res = await sendTelegramMessage(msg);
      if (res.sent) sentKeys.push(item.key);
    } else {
      const o = item.order;
      const st = getOrderStatusInfo(o.status).label;
      const itemsText = (o.items || [])
        .map((it) => `• ${it.quantity} × ${it.name}`)
        .join('\n');
      const msg = [
        leadText,
        `📦 ${item.label} — Pedido #${o.folio}`,
        `🗓️ Fecha: ${formatReadableDate(item.date)}${o.deliveryTime ? ` (${o.deliveryTime})` : ''}`,
        `👤 Clienta: ${o.customer?.name || ''}${o.customer?.instagram ? ` (${o.customer.instagram})` : ''}`,
        o.customer?.phone ? `📞 Tel: ${o.customer.phone}` : '',
        `Estado: ${st}`,
        '',
        itemsText,
        o.customer?.customization ? `\n✨ Personalización: ${o.customer.customization}` : '',
        o.customer?.notes ? `📝 Nota clienta: ${o.customer.notes}` : '',
        o.ownerNotes ? `📌 Nota interna: ${o.ownerNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const res = await sendTelegramMessage(msg, {
        replyMarkup: buildOrderActionKeyboard(o),
      });
      if (res.sent) sentKeys.push(item.key);
    }
  }

  if (sentKeys.length > 0) {
    markRemindersSent(sentKeys);
    await flushCloudPersistence().catch(() => {});
  }

  return { sentCount: sentKeys.length };
}

async function handleCallbackQuery(callbackQuery) {
  const { botToken, chatId: authorizedChatId } = getEffectiveTelegramConfig();
  const fromChatId = String(callbackQuery.message?.chat?.id || callbackQuery.from?.id || '');
  const messageId = callbackQuery.message?.message_id;
  const data = String(callbackQuery.data || '');

  if (!authorizedChatId || fromChatId !== String(authorizedChatId)) {
    await callTelegramApi(
      'answerCallbackQuery',
      {
        callback_query_id: callbackQuery.id,
        text: 'Este asistente es de uso privado para la dueña de UCQV.',
        show_alert: true,
      },
      botToken
    );
    return;
  }

  if (data.startsWith('st:')) {
    const [, folio, nextStatus] = data.split(':');
    const updated = updateOrderAdmin(folio, { status: nextStatus });
    if (!updated) {
      await callTelegramApi(
        'answerCallbackQuery',
        { callback_query_id: callbackQuery.id, text: 'No encontré ese pedido.' },
        botToken
      );
      return;
    }
    await flushCloudPersistence();
    const label = getOrderStatusInfo(updated.status).label;
    await callTelegramApi(
      'answerCallbackQuery',
      { callback_query_id: callbackQuery.id, text: `#${updated.folio} → ${label} ✓` },
      botToken
    );
    if (messageId) {
      await callTelegramApi(
        'editMessageText',
        {
          chat_id: fromChatId,
          message_id: messageId,
          text: buildTelegramOrderText(updated, { isUpdate: true }),
          reply_markup: buildOrderActionKeyboard(updated),
        },
        botToken
      );
    }
    return;
  }

  if (data.startsWith('deduct:')) {
    const [, folio] = data.split(':');
    const result = deductStockForOrder(folio);
    if (!result.ok) {
      await callTelegramApi(
        'answerCallbackQuery',
        {
          callback_query_id: callbackQuery.id,
          text: result.error,
          show_alert: true,
        },
        botToken
      );
      return;
    }
    await flushCloudPersistence();
    await callTelegramApi(
      'answerCallbackQuery',
      { callback_query_id: callbackQuery.id, text: `Stock descontado para #${folio} ✓` },
      botToken
    );

    const summaryLines = [
      `📉 Stock descontado del pedido #${result.order.folio}:`,
      ...(result.changes.length > 0
        ? result.changes.map((c) => `• ${c}`)
        : ['• Sin piezas con stock físico por descontar.']),
      ...(result.skipped.length > 0
        ? ['', 'Omitidos:', ...result.skipped.map((s) => `• ${s}`)]
        : []),
    ];

    if (messageId) {
      await callTelegramApi(
        'editMessageReplyMarkup',
        {
          chat_id: fromChatId,
          message_id: messageId,
          reply_markup: buildOrderActionKeyboard(result.order),
        },
        botToken
      );
    }
    await sendTelegramMessage(summaryLines.join('\n'), { chatId: fromChatId, ignoreDisabled: true });
    return;
  }

  if (data.startsWith('order:')) {
    const [, folio] = data.split(':');
    const store = readStore();
    const order = (store.orders || []).find(
      (o) => String(o.folio || '').toUpperCase() === normalizeFolioInput(folio)
    );
    await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }, botToken);
    if (!order) {
      await sendTelegramMessage(`No encontré el pedido #${folio}.`, {
        chatId: fromChatId,
        ignoreDisabled: true,
      });
      return;
    }
    await sendTelegramMessage(buildTelegramOrderText(order, { isUpdate: false }), {
      chatId: fromChatId,
      ignoreDisabled: true,
      replyMarkup: buildOrderActionKeyboard(order),
    });
    return;
  }

  if (data.startsWith('menu:')) {
    const action = data.slice(5);
    await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }, botToken);

    if (action === 'home') {
      await sendTelegramMessage('🤍 ¿En qué te ayudo hoy con UCQV?', {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: buildMainMenuKeyboard(),
      });
      return;
    }
    if (action === 'pending') {
      const rep = buildPendingOrdersReport();
      await sendTelegramMessage(rep.text, {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: rep.replyMarkup,
      });
      return;
    }
    if (action === 'deliveries') {
      const rep = buildDeliveriesReport();
      await sendTelegramMessage(rep.text, {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: rep.replyMarkup,
      });
      return;
    }
    if (action === 'events') {
      const rep = buildEventsReport();
      await sendTelegramMessage(rep.text, {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: rep.replyMarkup,
      });
      return;
    }
    if (action === 'summary') {
      const rep = buildSummaryReport();
      await sendTelegramMessage(rep.text, {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: rep.replyMarkup,
      });
      return;
    }
    if (action === 'lowstock') {
      const rep = buildLowStockReport();
      await sendTelegramMessage(rep.text, {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: rep.replyMarkup,
      });
      return;
    }
    if (action === 'reminders') {
      const rem = await checkAndSendScheduledReminders({ forcePreview: true });
      await sendTelegramMessage(rem.previewText, {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: buildMainMenuKeyboard(),
      });
      return;
    }
    if (action === 'help') {
      await sendTelegramMessage(buildHelpText(), {
        chatId: fromChatId,
        ignoreDisabled: true,
        replyMarkup: buildMainMenuKeyboard(),
      });
    }
  }
}

async function handleAuthorizedTextMessage(rawText, chatId) {
  const reply = (text, replyMarkup = null) =>
    sendTelegramMessage(text, { chatId, ignoreDisabled: true, replyMarkup });

  const text = String(rawText || '').trim();
  const norm = normalizeText(text);

  // 1. Menú / saludo / ayuda
  if (
    /^\/(start|menu)\b/i.test(text) ||
    ['hola', 'menu', 'inicio', 'buenos dias', 'buenas tardes', 'buenas noches'].includes(norm)
  ) {
    return reply(
      '🤍 ¡Hola! Soy tu asistente privado de Un corazón que vuelve (UCQV).\n\nElige una opción rápida o escríbeme lo que necesites (ej. "¿hay stock de rosario rosa?", "entregas", "pedido 5" o "/stock CAN-010 -1"):',
      buildMainMenuKeyboard()
    );
  }

  if (/^\/(ayuda|help)\b/i.test(text) || norm === 'ayuda' || norm === 'comandos') {
    return reply(buildHelpText(), buildMainMenuKeyboard());
  }

  // 2. Consultas rápidas de estado / agenda
  if (
    /^\/pendientes\b/i.test(text) ||
    /\b(pendientes|por hacer|pedidos activos|que pedidos tengo|pedidos abiertos)\b/.test(norm)
  ) {
    const rep = buildPendingOrdersReport();
    return reply(rep.text, rep.replyMarkup);
  }

  if (
    /^\/entregas\b/i.test(text) ||
    /\b(entregas|por entregar|calendario|agenda|produccion pendiente)\b/.test(norm)
  ) {
    const rep = buildDeliveriesReport();
    return reply(rep.text, rep.replyMarkup);
  }

  if (/^\/eventos\b/i.test(text) || /\b(eventos|proximos eventos)\b/.test(norm)) {
    const rep = buildEventsReport();
    return reply(rep.text, rep.replyMarkup);
  }

  if (/^\/resumen\b/i.test(text) || /\b(resumen|cuanto he vendido|ventas totales|como vamos)\b/.test(norm)) {
    const rep = buildSummaryReport();
    return reply(rep.text, rep.replyMarkup);
  }

  if (/^\/agotados\b/i.test(text) || /\b(agotados|stock bajo|sin stock|que se acabo)\b/.test(norm)) {
    const rep = buildLowStockReport();
    return reply(rep.text, rep.replyMarkup);
  }

  if (/^\/recordatorios\b/i.test(text) || /\b(recordatorios|recordatorio)\b/.test(norm)) {
    const rem = await checkAndSendScheduledReminders({ forcePreview: true });
    return reply(rem.previewText, buildMainMenuKeyboard());
  }

  // 3. Descontar stock de un pedido completo: /descontar 5 | descuenta pedido 5
  const deductOrderMatch =
    text.match(/^\/descontar\s+#?(?:ucqv-?)?(\d+)\s*$/i) ||
    norm.match(/^(?:descuenta|descontar)\s+(?:el\s+)?(?:stock\s+del\s+)?pedido\s+#?(?:ucqv-?)?(\d+)$/);
  if (deductOrderMatch) {
    const folio = normalizeFolioInput(deductOrderMatch[1]);
    const result = deductStockForOrder(folio);
    if (!result.ok) {
      return reply(`⚠️ ${result.error}`);
    }
    await flushCloudPersistence();
    const lines = [
      `📉 Listo, desconté el stock del pedido #${result.order.folio}:`,
      ...(result.changes.length > 0
        ? result.changes.map((c) => `• ${c}`)
        : ['• Sin piezas con stock físico por descontar.']),
      ...(result.skipped.length > 0
        ? ['', 'Omitidos:', ...result.skipped.map((s) => `• ${s}`)]
        : []),
    ];
    return reply(lines.join('\n'));
  }

  // 4. Cambiar estatus de pedido: /estatus 5 pagado | cambia estatus pedido 5 a enviado
  const statusMatch =
    text.match(/^\/(?:estatus|estado)\s+#?(?:ucqv-?)?(\d+)\s+(.+)$/i) ||
    norm.match(
      /^(?:cambia|cambiar|pon|poner|marca|marcar)\s+(?:el\s+)?(?:estatus|estado)?\s*(?:del\s+)?(?:pedido\s+)?#?(?:ucqv-?)?(\d+)\s+(?:a|como|en)\s+(.+)$/
    );
  if (statusMatch) {
    const folio = normalizeFolioInput(statusMatch[1]);
    const nextStatus = resolveStatusAlias(statusMatch[2]);
    if (!nextStatus) {
      return reply(
        'No reconocí ese estatus. Puedes usar: recibido, confirmado, parcial, pagado, preparacion, enviado o entregado.'
      );
    }
    const updated = updateOrderAdmin(folio, { status: nextStatus });
    if (!updated) {
      return reply(`No encontré el pedido #${folio}.`);
    }
    await flushCloudPersistence();
    const label = getOrderStatusInfo(updated.status).label;
    return reply(
      `✅ Pedido #${updated.folio} actualizado a: ${label}`,
      buildOrderActionKeyboard(updated)
    );
  }

  // 5b. Marcar producción lista desde Telegram: /produccion_lista 5 | producción lista pedido 5
  const prodDoneMatch =
    text.match(/^\/produccion_lista\s+#?(?:ucqv-?)?(\d+)\s*$/i) ||
    norm.match(/^(?:produccion\s+lista|lista\s+produccion|termin[eo]\s+produccion)\s+(?:del\s+)?(?:pedido\s+)?#?(?:ucqv-?)?(\d+)$/);
  if (prodDoneMatch) {
    const folio = normalizeFolioInput(prodDoneMatch[1]);
    const updated = updateOrderAdmin(folio, { productionDone: true });
    if (!updated) return reply(`No encontré el pedido #${folio}.`);
    await flushCloudPersistence();
    return reply(
      `✓ ¡Súper! Marqué como lista la producción del pedido #${updated.folio}. Ya no aparecerá como atrasada ni en recordatorios de producción.`
    );
  }

  // 5. Asignar fecha de entrega o producción: /entrega 5 2027-01-20 | /produccion 5 mañana
  const dateAssignMatch = text.match(/^\/(entrega|produccion)\s+#?(?:ucqv-?)?(\d+)\s+(.+)$/i);
  if (dateAssignMatch) {
    const isProd = dateAssignMatch[1].toLowerCase() === 'produccion';
    const folio = normalizeFolioInput(dateAssignMatch[2]);
    const parsedDate = parseUserDate(dateAssignMatch[3]);
    if (!parsedDate) {
      return reply('Formato de fecha no reconocido. Usa YYYY-MM-DD (ej. 2027-01-20), DD/MM/YYYY, "hoy" o "mañana".');
    }
    const patch = isProd ? { productionDate: parsedDate } : { deliveryDate: parsedDate };
    const updated = updateOrderAdmin(folio, patch);
    if (!updated) return reply(`No encontré el pedido #${folio}.`);
    await flushCloudPersistence();
    return reply(
      `📅 Listo, ${isProd ? 'producción' : 'entrega'} del pedido #${updated.folio} agendada para el ${formatReadableDate(parsedDate)} (${parsedDate}). Te recordaré 2 días y 1 día antes ✨`
    );
  }

  // 6. Asignar costo de envío: /envio 5 150
  const shipMatch = text.match(/^\/envio\s+#?(?:ucqv-?)?(\d+)\s+\$?(\d+(?:\.\d+)?)\s*$/i);
  if (shipMatch) {
    const folio = normalizeFolioInput(shipMatch[1]);
    const cost = Math.round(Number(shipMatch[2]));
    const updated = updateOrderAdmin(folio, { shippingCost: cost });
    if (!updated) return reply(`No encontré el pedido #${folio}.`);
    await flushCloudPersistence();
    return reply(
      `📦 Envío de #${updated.folio} actualizado a ${formatMXN(cost)}. Total final: ${formatMXN(updated.finalTotal)}.`
    );
  }

  // 7. Guardar nota interna en pedido: /nota 5 Texto...
  const noteMatch = text.match(/^\/nota\s+#?(?:ucqv-?)?(\d+)\s+(.+)$/i);
  if (noteMatch) {
    const folio = normalizeFolioInput(noteMatch[1]);
    const updated = updateOrderAdmin(folio, { ownerNotes: noteMatch[2].trim() });
    if (!updated) return reply(`No encontré el pedido #${folio}.`);
    await flushCloudPersistence();
    return reply(`📌 Nota interna guardada en el pedido #${updated.folio} ✓`);
  }

  // 8. Cambiar precio de producto: /precio CAN-010 135 | cambia precio de CAN-010 a 135
  const priceMatch =
    text.match(/^\/precio\s+(.+?)\s+\$?(\d+(?:\.\d+)?)\s*$/i) ||
    norm.match(/^(?:cambia|cambiar|pon|poner|actualiza|actualizar)?\s*(?:el\s+)?precio\s+(?:de\s+)?(.+?)\s+(?:a|en)\s+\$?(\d+(?:\.\d+)?)$/);
  if (priceMatch) {
    const query = priceMatch[1].trim();
    const newPrice = Number(priceMatch[2]);
    const res = updateProductQuickByQuery(query, { setPrice: newPrice });
    if (!res.ok) {
      const extra = res.matches
        ? '\n' + res.matches.map((m) => `• ${m.name} [${m.code}]`).join('\n')
        : '';
      return reply(`⚠️ ${res.error}${extra}`);
    }
    await flushCloudPersistence();
    return reply(
      `💰 Precio actualizado en tu catálogo y Supabase:\n${res.product.name} [${res.product.code}]: ${formatMXN(res.prevPrice)} → ${formatMXN(res.product.price)} ✓`
    );
  }

  // 9. Pausar / activar producto: /pausar CAN-010 | /activar CAN-010
  const toggleMatch = text.match(/^\/(pausar|activar)\s+(.+)$/i) || norm.match(/^(pausa|pausar|activa|activar)\s+(.+)$/);
  if (toggleMatch) {
    const activate = toggleMatch[1].toLowerCase().startsWith('activa');
    const query = toggleMatch[2].trim();
    const res = updateProductQuickByQuery(query, { setAvailable: activate });
    if (!res.ok) return reply(`⚠️ ${res.error}`);
    await flushCloudPersistence();
    return reply(
      `${activate ? '✅' : '⏸️'} ${res.product.name} [${res.product.code}] ahora está: ${res.product.availabilityLabel}.`
    );
  }

  // 10. Ajustar stock: /stock CAN-010 -1 | /stock CAN-010 +2 | /stock CAN-010 5 | descuenta 1 de CAN-010 | pon stock de CAN-010 en 5
  const stockDeltaCmd = text.match(/^\/stock\s+(.+?)\s+([+-]\d+)\s*$/i);
  const stockSetCmd = text.match(/^\/stock\s+(.+?)\s+(\d+)\s*$/i);
  const naturalDeduct = norm.match(
    /^(?:descuenta|descontar|resta|restar|quita|quitar|baja|bajar)\s+(\d+)\s+(?:de|a|en)\s+(.+)$/
  );
  const naturalAdd = norm.match(
    /^(?:suma|sumar|agrega|agregar|sube|subir)\s+(\d+)\s+(?:de|a|en)\s+(.+)$/
  );
  const naturalSet = norm.match(
    /^(?:pon|poner|cambia|cambiar|actualiza|actualizar)\s+(?:el\s+)?stock\s+(?:de\s+)?(.+?)\s+(?:a|en)\s+(\d+)$/
  );

  if (stockDeltaCmd || stockSetCmd || naturalDeduct || naturalAdd || naturalSet) {
    let query = '';
    let opts = {};
    if (stockDeltaCmd) {
      query = stockDeltaCmd[1].trim();
      opts = { delta: Number.parseInt(stockDeltaCmd[2], 10) };
    } else if (stockSetCmd) {
      query = stockSetCmd[1].trim();
      opts = { setStock: Number.parseInt(stockSetCmd[2], 10) };
    } else if (naturalDeduct) {
      query = naturalDeduct[2].trim();
      opts = { delta: -Math.abs(Number.parseInt(naturalDeduct[1], 10)) };
    } else if (naturalAdd) {
      query = naturalAdd[2].trim();
      opts = { delta: Math.abs(Number.parseInt(naturalAdd[1], 10)) };
    } else if (naturalSet) {
      query = naturalSet[1].trim();
      opts = { setStock: Number.parseInt(naturalSet[2], 10) };
    }

    const res = updateProductQuickByQuery(query, opts);
    if (!res.ok) {
      const extra = res.matches
        ? '\n' + res.matches.map((m) => `• ${m.name} [${m.code}]`).join('\n')
        : '';
      return reply(`⚠️ ${res.error}${extra}`);
    }
    await flushCloudPersistence();
    return reply(
      `📦 Stock actualizado en Supabase:\n${res.product.name} [${res.product.code}]: ${res.prevStock} → ${res.product.stock} (${res.product.availabilityLabel}) ✓`
    );
  }

  // 11. Consultar disponibilidad / stock: /stock | /stock rosario | ¿hay stock de rosario rosa?
  const stockQueryCmd = text.match(/^\/(?:stock|disponibilidad)\s*(.*)$/i);
  const naturalAvail = norm.match(
    /(?:hay\s+stock\s+de|disponibilidad\s+de|cuantos?\s+(?:tengo|hay|quedan)\s+de|stock\s+de)\s+(.+?)[\?\!]*$/
  );
  if (stockQueryCmd || naturalAvail) {
    const q = (stockQueryCmd ? stockQueryCmd[1] : naturalAvail[1] || '').trim();
    return reply(buildAvailabilityResponse(q));
  }

  // 12. Ver ficha de un pedido: /pedido 5 | pedido 5 | UCQV-005
  const orderLookupMatch =
    text.match(/^\/pedido\s+#?(?:ucqv-?)?(\d+)\s*$/i) ||
    norm.match(/^(?:ver\s+)?(?:el\s+)?pedido\s+#?(?:ucqv-?)?(\d+)$/) ||
    norm.match(/^#?ucqv-?(\d+)$/);
  if (orderLookupMatch) {
    const folio = normalizeFolioInput(orderLookupMatch[1]);
    const store = readStore();
    const order = (store.orders || []).find(
      (o) => String(o.folio || '').toUpperCase() === folio
    );
    if (!order) {
      return reply(`No encontré el pedido #${folio}.`);
    }
    return reply(
      buildTelegramOrderText(order, { isUpdate: false }),
      buildOrderActionKeyboard(order)
    );
  }

  // 13. Búsqueda libre: si escribió el código o nombre de un producto, mostrar disponibilidad
  const directMatches = findProductsByQuery(text);
  if (directMatches.length > 0 && text.length >= 3) {
    return reply(buildAvailabilityResponse(text));
  }

  return reply(
    'No estoy segura de haberte entendido 🤍 Prueba tocar un botón del menú o escribe /ayuda para ver ejemplos de todo lo que puedes pedirme:',
    buildMainMenuKeyboard()
  );
}

/**
 * Punto de entrada del Webhook de Telegram (`POST /api/telegram/webhook`).
 */
export async function handleTelegramWebhookUpdate(update) {
  if (!update || typeof update !== 'object') return { ok: true };

  if (update.callback_query) {
    await handleCallbackQuery(update.callback_query);
    return { ok: true };
  }

  const msg = update.message || update.edited_message;
  if (!msg || !msg.chat || !msg.text) return { ok: true };

  const incomingChatId = String(msg.chat.id);
  const { chatId: authorizedChatId } = getEffectiveTelegramConfig();

  // Si aún no hay Chat ID guardado y la dueña manda /start, ayudarle devolviendo su ID
  if (!authorizedChatId) {
    await sendTelegramMessage(
      `🤍 ¡Hola! Tu Chat ID de Telegram es:\n\n${incomingChatId}\n\nPégalo en tu Panel Privado UCQV (en Bot de Telegram) o presiona "Detectar Chat ID" y guarda la configuración para activar tu asistente.`,
      { chatId: incomingChatId, ignoreDisabled: true }
    );
    return { ok: true };
  }

  // Seguridad estricta: solo responder comandos de gestión a la dueña autorizada
  if (incomingChatId !== String(authorizedChatId)) {
    await sendTelegramMessage(
      `🤍 Hola, este bot es el asistente privado de Un corazón que vuelve.\n\nSi deseas ver nuestra colección y hacer un pedido, entra aquí:\n${SERVER_CONFIG.publicCatalogUrl}`,
      { chatId: incomingChatId, ignoreDisabled: true }
    );
    return { ok: true };
  }

  await handleAuthorizedTextMessage(msg.text, incomingChatId);
  return { ok: true };
}
