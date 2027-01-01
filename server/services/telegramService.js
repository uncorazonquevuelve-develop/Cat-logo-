import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, SERVER_CONFIG } from '../config/env.js';
import { getOrderStatusInfo } from '../../src/data/orderStatuses.js';
import {
  getStoreTelegramSettings,
  saveStoreTelegramSettings,
} from './storeService.js';

const SECRETS_PATH = path.join(ROOT_DIR, 'server', 'data', 'secrets.local.json');

export const BOT_COMMANDS = [
  { command: 'menu', description: 'Menú principal con botones rápidos' },
  { command: 'pendientes', description: 'Pedidos activos / por hacer' },
  { command: 'entregas', description: 'Próximas entregas y producción' },
  { command: 'eventos', description: 'Próximos eventos presenciales UCQV' },
  { command: 'resumen', description: 'Resumen general de ventas y stock' },
  { command: 'stock', description: 'Consultar o cambiar stock (/stock CODIGO -1)' },
  { command: 'agotados', description: 'Ver productos agotados o con stock bajo' },
  { command: 'pedido', description: 'Ver un pedido (/pedido 5)' },
  { command: 'estatus', description: 'Cambiar estatus (/estatus 5 pagado)' },
  { command: 'descontar', description: 'Descontar stock de un pedido (/descontar 5)' },
  { command: 'precio', description: 'Cambiar precio (/precio CODIGO 135)' },
  { command: 'recordatorios', description: 'Ver entregas y eventos de hoy, 1 y 2 días' },
  { command: 'ayuda', description: 'Ver todo lo que puedo hacer por ti' },
];

function readLocalSecrets() {
  if (!fs.existsSync(SECRETS_PATH)) {
    return {
      botToken: '',
      chatId: '',
      enabled: true,
    };
  }
  try {
    return JSON.parse(fs.readFileSync(SECRETS_PATH, 'utf8'));
  } catch {
    return { botToken: '', chatId: '', enabled: true };
  }
}

export function saveTelegramSettings({ botToken, chatId, enabled }) {
  const dir = path.dirname(SECRETS_PATH);
  fs.mkdirSync(dir, { recursive: true });
  const currentLocal = readLocalSecrets();
  const currentStore = getStoreTelegramSettings();

  const resolvedToken =
    botToken !== undefined
      ? String(botToken).trim()
      : currentStore.botToken || currentLocal.botToken || '';
  const resolvedChatId =
    chatId !== undefined
      ? String(chatId).trim()
      : currentStore.chatId || currentLocal.chatId || '';
  const resolvedEnabled =
    enabled !== undefined
      ? Boolean(enabled)
      : currentStore.enabled !== false && currentLocal.enabled !== false;

  const next = {
    botToken: resolvedToken,
    chatId: resolvedChatId,
    enabled: resolvedEnabled,
  };

  fs.writeFileSync(SECRETS_PATH, JSON.stringify(next, null, 2), 'utf8');
  saveStoreTelegramSettings(next);
  return getTelegramStatus();
}

export function getEffectiveTelegramConfig() {
  const local = readLocalSecrets();
  const stored = getStoreTelegramSettings();

  const botToken =
    SERVER_CONFIG.telegramTokenFromEnv || stored.botToken || local.botToken || '';
  const chatId =
    SERVER_CONFIG.telegramChatIdFromEnv || stored.chatId || local.chatId || '';
  const enabled = stored.enabled !== false && local.enabled !== false;

  return { botToken, chatId, enabled };
}

export function getTelegramWebhookSecret(botToken = '') {
  const token = String(botToken || getEffectiveTelegramConfig().botToken || '').trim();
  if (!token) return '';
  return crypto
    .createHash('sha256')
    .update(`ucqv-tg-webhook:${token}`)
    .digest('hex')
    .slice(0, 40);
}

export function getCronReminderKey() {
  if (SERVER_CONFIG.cronSecret) return SERVER_CONFIG.cronSecret;
  const token = getEffectiveTelegramConfig().botToken;
  if (!token) return '';
  return crypto
    .createHash('sha256')
    .update(`ucqv-cron:${token}`)
    .digest('hex')
    .slice(0, 24);
}

export function getTelegramStatus() {
  const { botToken, chatId, enabled } = getEffectiveTelegramConfig();
  const maskedToken = botToken
    ? `${botToken.slice(0, 6)}...${botToken.slice(-4)}`
    : '';
  const webhookUrl = SERVER_CONFIG.publicBackendUrl
    ? `${SERVER_CONFIG.publicBackendUrl}/api/telegram/webhook`
    : '';
  const cronKey = getCronReminderKey();
  const cronRemindersUrl =
    SERVER_CONFIG.publicBackendUrl && cronKey
      ? `${SERVER_CONFIG.publicBackendUrl}/api/cron/reminders?key=${cronKey}`
      : '';

  return {
    configured: Boolean(botToken && chatId),
    hasToken: Boolean(botToken),
    maskedToken,
    chatId,
    enabled,
    webhookUrl,
    cronRemindersUrl,
    usingEnvToken: Boolean(SERVER_CONFIG.telegramTokenFromEnv),
  };
}

export function formatMXN(amount) {
  return `$${(Number(amount) || 0).toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export async function callTelegramApi(method, payload = {}, overrideToken = '') {
  const { botToken } = getEffectiveTelegramConfig();
  const token = String(overrideToken || botToken || '').trim();
  if (!token) {
    return { ok: false, reason: 'not_configured', error: 'Falta configurar el Token del bot.' };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      return {
        ok: false,
        reason: data.description || `HTTP ${response.status}`,
        error: data.description || `HTTP ${response.status}`,
      };
    }
    return { ok: true, result: data.result };
  } catch (error) {
    return {
      ok: false,
      reason: error.message || 'network_error',
      error: error.message || 'Error de conexión con Telegram',
    };
  }
}

export function buildOrderActionKeyboard(order) {
  const f = order.folio;
  const st = order.status;
  const mark = (key, label) => (st === key ? `● ${label}` : label);
  const stockBtn = order.stockDeducted
    ? { text: '✓ Stock descontado', callback_data: `deduct:${f}` }
    : { text: '📉 Descontar stock', callback_data: `deduct:${f}` };

  return {
    inline_keyboard: [
      [
        { text: mark('disponibilidad_confirmada', '✅ Confirmado'), callback_data: `st:${f}:disponibilidad_confirmada` },
        { text: mark('pagado_parcialmente', '💳 Parcial'), callback_data: `st:${f}:pagado_parcialmente` },
        { text: mark('pagado', '💰 Pagado'), callback_data: `st:${f}:pagado` },
      ],
      [
        { text: mark('en_preparacion', '🧶 Preparación'), callback_data: `st:${f}:en_preparacion` },
        { text: mark('enviado', '🚚 Enviado'), callback_data: `st:${f}:enviado` },
        { text: mark('entregado', '🤍 Entregado'), callback_data: `st:${f}:entregado` },
      ],
      [
        stockBtn,
        { text: '📋 Ver ficha completa', callback_data: `order:${f}` },
      ],
    ],
  };
}

export function buildTelegramOrderText(order, { isUpdate = false } = {}) {
  const statusInfo = getOrderStatusInfo(order.status);
  const header = isUpdate
    ? `✏️ Pedido actualizado en UCQV · #${order.folio}`
    : `🤍 Nuevo pedido en UCQV · #${order.folio}`;

  const lines = [
    header,
    `📅 ${order.formattedDate}`,
    '',
    `👤 Cliente: ${order.customer?.name || 'Sin nombre'}`,
  ];

  if (order.customer?.phone) lines.push(`📞 Teléfono: ${order.customer.phone}`);
  if (order.customer?.email) lines.push(`📧 Correo: ${order.customer.email}`);
  if (order.customer?.instagram) {
    lines.push(`📸 Instagram: ${order.customer.instagram}`);
  }
  if (order.customer?.city) lines.push(`📍 Ciudad: ${order.customer.city}`);
  if (order.customer?.requestedDate) {
    lines.push(`🗓️ Fecha deseada por clienta: ${order.customer.requestedDate}`);
  }
  if (order.productionDate) {
    lines.push(
      `🧶 Producción programada: ${order.productionDate}${order.productionDone ? ' (Lista ✓)' : ' (Pendiente)'}`
    );
  }
  if (order.deliveryDate) {
    lines.push(
      `🚚 Entrega acordada: ${order.deliveryDate}${order.deliveryTime ? ` (${order.deliveryTime})` : ''}`
    );
  }

  lines.push('', '🛍️ Productos:');
  for (const item of order.items || []) {
    const extras = [];
    if (item.code && item.code !== 'PERSONALIZADO') extras.push(`Cód. ${item.code}`);
    if (item.variantChoice?.name) extras.push(`Modelo: ${item.variantChoice.name}`);
    if (item.customSelection) {
      const cs = item.customSelection;
      if (cs.mode === 'in_stock_photo') {
        extras.push(
          cs.referenceLabel
            ? `Diseño en stock tal cual: ${cs.referenceLabel}`
            : 'Diseño en stock tal cual'
        );
      } else {
        const parts = [];
        if (cs.madeToOrder) parts.push('Sobre pedido');
        if (Array.isArray(cs.fields) && cs.fields.length > 0) {
          for (const f of cs.fields) {
            if (f.label && f.value) parts.push(`${f.label}: ${f.value}`);
          }
        } else {
          if (cs.beadColor) parts.push(`Cuentas: ${cs.beadColor}`);
          if (cs.wristSize) parts.push(`Canilla aprox.: ${cs.wristSize}`);
        }
        if (cs.referenceLabel) parts.push(`Ref.: ${cs.referenceLabel}`);
        if (cs.notes) parts.push(cs.notes);
        if (parts.length > 0) extras.push(`Personalizado (${parts.join(' · ')})`);
      }
    }
    if (item.pouchChoice?.name) extras.push(`Monedero incluido: ${item.pouchChoice.name}`);
    const suffix = extras.length > 0 ? ` (${extras.join(' · ')})` : '';
    lines.push(
      `• ${item.quantity} × ${item.name}${suffix} — ${formatMXN(item.lineSubtotal)}`
    );
  }

  lines.push('', `💰 Subtotal productos: ${formatMXN(order.subtotal)}`);
  if (order.shippingCost !== null && order.shippingCost !== undefined) {
    lines.push(`📦 Envío: ${formatMXN(order.shippingCost)}`);
    lines.push(`✨ Total final: ${formatMXN(order.finalTotal ?? order.subtotal + order.shippingCost)}`);
  } else {
    lines.push('📦 Envío y total final: por confirmar');
  }

  if (order.customer?.customization) {
    lines.push(`✨ Personalización general: ${order.customer.customization}`);
  }
  if (order.customer?.notes) {
    lines.push(`📝 Nota de la clienta: ${order.customer.notes}`);
  }
  if (order.ownerNotes) {
    lines.push(`📌 Nota interna UCQV: ${order.ownerNotes}`);
  }

  lines.push(
    '',
    `Estado actual: ${statusInfo.label}${order.stockDeducted ? ' · Stock descontado ✓' : ''}`,
    'Usa los botones de abajo para cambiar estatus o descontar el stock en un toque.'
  );

  return lines.join('\n');
}

export async function sendTelegramMessage(text, options = {}) {
  const { botToken, chatId, enabled } = getEffectiveTelegramConfig();
  const targetChat = options.chatId || chatId;

  if (!options.ignoreDisabled && !enabled) {
    return { sent: false, reason: 'disabled' };
  }
  if (!botToken || !targetChat) {
    return { sent: false, reason: 'not_configured' };
  }

  const payload = {
    chat_id: targetChat,
    text,
    disable_web_page_preview: true,
  };
  if (options.replyMarkup) {
    payload.reply_markup = options.replyMarkup;
  }

  const res = await callTelegramApi('sendMessage', payload, botToken);
  if (!res.ok) {
    return { sent: false, reason: res.reason };
  }
  return { sent: true, messageId: res.result?.message_id };
}

export async function sendOrderAlert(order, { isUpdate = false } = {}) {
  const text = buildTelegramOrderText(order, { isUpdate });
  return sendTelegramMessage(text, {
    replyMarkup: buildOrderActionKeyboard(order),
  });
}

export async function sendInquiryAlert(inquiry) {
  const lines = [
    `✨ Nueva solicitud de pedido especial / recuerdos · ${inquiry.id}`,
    `📅 ${inquiry.formattedDate}`,
    '',
    `👤 Nombre: ${inquiry.name}`,
    `📞 Teléfono: ${inquiry.phone}`,
    `📧 Correo: ${inquiry.email}`,
  ];
  if (inquiry.instagram) lines.push(`📸 Instagram: ${inquiry.instagram}`);
  if (inquiry.city) lines.push(`📍 Ciudad: ${inquiry.city}`);
  lines.push('', `🎉 Ocasión: ${inquiry.occasion}`);
  if (inquiry.eventDate) lines.push(`🗓️ Fecha aproximada: ${inquiry.eventDate}`);
  if (inquiry.quantity) lines.push(`📦 Cantidad aprox.: ${inquiry.quantity}`);
  if (inquiry.details) lines.push(`📝 Detalles: ${inquiry.details}`);
  lines.push('', 'Ya puedes ver y dar seguimiento a esta solicitud en tu panel privado UCQV.');
  return sendTelegramMessage(lines.join('\n'));
}

export async function sendTelegramTest() {
  const text = [
    '🤍 ¡Conexión exitosa con Un corazón que vuelve (UCQV)!',
    '',
    'Tu asistente privado ya está listo. Desde aquí puedes:',
    '• Recibir avisos de pedidos con botones para cambiar estatus y descontar stock',
    '• Preguntarme por entregas, pendientes, eventos o disponibilidad de productos',
    '• Cambiar stock, precios o fechas de entrega directo por mensaje',
    '• Recibir recordatorios automáticos 2 días y 1 día antes de entregas y eventos',
    '',
    'Escribe /menu o "hola" para abrir tus accesos rápidos ✨',
  ].join('\n');
  return sendTelegramMessage(text);
}

/**
 * Configura los comandos visibles en el menú de Telegram y, si hay URL pública HTTPS
 * (como Render), registra el Webhook interactivo para responder tus mensajes 24/7.
 */
export async function syncTelegramWebhookAndCommands() {
  const { botToken } = getEffectiveTelegramConfig();
  if (!botToken) {
    return { ok: false, error: 'Falta configurar el Token del bot.' };
  }

  // Registrar menú de comandos en la app de Telegram
  await callTelegramApi('setMyCommands', { commands: BOT_COMMANDS }, botToken);

  if (!SERVER_CONFIG.publicBackendUrl || !SERVER_CONFIG.publicBackendUrl.startsWith('https://')) {
    return {
      ok: true,
      webhookRegistered: false,
      note: 'Comandos registrados. El webhook interactivo se activa automáticamente en tu servidor público HTTPS (Render).',
    };
  }

  const webhookUrl = `${SERVER_CONFIG.publicBackendUrl}/api/telegram/webhook`;
  const secretToken = getTelegramWebhookSecret(botToken);
  const res = await callTelegramApi(
    'setWebhook',
    {
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: ['message', 'callback_query'],
    },
    botToken
  );

  if (!res.ok) {
    return { ok: false, webhookRegistered: false, error: res.error };
  }
  return { ok: true, webhookRegistered: true, webhookUrl };
}

/**
 * Consulta los últimos mensajes recibidos por el bot (tras enviar /start)
 * para detectar automáticamente el Chat ID personal de la dueña.
 * Si ya había un webhook activo, lo pausa brevemente para leer getUpdates y lo reactiva.
 */
export async function detectLatestChatId(overrideToken = '') {
  const { botToken } = getEffectiveTelegramConfig();
  const token = String(overrideToken || botToken || '').trim();
  if (!token) {
    return { ok: false, error: 'Primero pega el Token de tu bot de @BotFather.' };
  }

  try {
    // Si ya tenía webhook, getUpdates devuelve error 409; limpiarlo momentáneamente si hace falta
    let response = await fetch(
      `https://api.telegram.org/bot${token}/getUpdates?limit=15`
    );
    let payload = await response.json();

    if (!payload.ok && String(payload.description || '').toLowerCase().includes('webhook')) {
      await callTelegramApi('deleteWebhook', { drop_pending_updates: false }, token);
      response = await fetch(
        `https://api.telegram.org/bot${token}/getUpdates?limit=15`
      );
      payload = await response.json();
    }

    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        error:
          payload.description ||
          'No se pudo validar el token. Verifica que lo copiaste completo.',
      };
    }

    const updates = Array.isArray(payload.result) ? payload.result : [];
    for (let i = updates.length - 1; i >= 0; i -= 1) {
      const msg = updates[i].message || updates[i].edited_message;
      if (msg && msg.chat && msg.chat.id) {
        return {
          ok: true,
          chatId: String(msg.chat.id),
          chatName:
            [msg.chat.first_name, msg.chat.last_name].filter(Boolean).join(' ') ||
            msg.chat.username ||
            'Tu chat',
        };
      }
    }

    return {
      ok: false,
      error:
        'Aún no encontramos mensajes. Abre tu bot en Telegram, presiona "Iniciar" (o envía "hola") y vuelve a hacer clic aquí.',
    };
  } catch (error) {
    return {
      ok: false,
      error: `Error de conexión con Telegram: ${error.message}`,
    };
  }
}
