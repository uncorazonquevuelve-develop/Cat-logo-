import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, SERVER_CONFIG } from '../config/env.js';
import { getOrderStatusInfo } from '../../src/data/orderStatuses.js';

const SECRETS_PATH = path.join(ROOT_DIR, 'server', 'data', 'secrets.local.json');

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
  const current = readLocalSecrets();
  const next = {
    botToken:
      botToken !== undefined ? String(botToken).trim() : current.botToken || '',
    chatId:
      chatId !== undefined ? String(chatId).trim() : current.chatId || '',
    enabled:
      enabled !== undefined ? Boolean(enabled) : current.enabled !== false,
  };
  fs.writeFileSync(SECRETS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return getTelegramStatus();
}

export function getEffectiveTelegramConfig() {
  const local = readLocalSecrets();
  const botToken = local.botToken || SERVER_CONFIG.telegramTokenFromEnv || '';
  const chatId = local.chatId || SERVER_CONFIG.telegramChatIdFromEnv || '';
  const enabled = local.enabled !== false;
  return { botToken, chatId, enabled };
}

export function getTelegramStatus() {
  const { botToken, chatId, enabled } = getEffectiveTelegramConfig();
  const maskedToken = botToken
    ? `${botToken.slice(0, 6)}...${botToken.slice(-4)}`
    : '';
  return {
    configured: Boolean(botToken && chatId),
    hasToken: Boolean(botToken),
    maskedToken,
    chatId,
    enabled,
  };
}

function formatMXN(amount) {
  return `$${(Number(amount) || 0).toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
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
    `👤 Cliente: ${order.customer.name}`,
  ];

  if (order.customer.phone) lines.push(`📞 Teléfono: ${order.customer.phone}`);
  if (order.customer.email) lines.push(`📧 Correo: ${order.customer.email}`);
  if (order.customer.instagram) {
    lines.push(`📸 Instagram: ${order.customer.instagram}`);
  }
  if (order.customer.city) lines.push(`📍 Ciudad: ${order.customer.city}`);
  if (order.customer.requestedDate) {
    lines.push(`🗓️ Fecha deseada por clienta: ${order.customer.requestedDate} (aparece en tu calendario)`);
  }

  lines.push('', '🛍️ Productos:');
  for (const item of order.items || []) {
    const extras = [];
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
        if (cs.beadColor) parts.push(`Cuentas: ${cs.beadColor}`);
        if (cs.wristSize) parts.push(`Canilla aprox.: ${cs.wristSize}`);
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

  lines.push(
    '',
    `💰 Subtotal productos: ${formatMXN(order.subtotal)}`,
    '📦 Envío y total final: por confirmar'
  );

  if (order.customer.customization) {
    lines.push(`✨ Personalización: ${order.customer.customization}`);
  }
  if (order.customer.notes) {
    lines.push(`📝 Notas: ${order.customer.notes}`);
  }

  lines.push(
    '',
    `Estado actual: ${statusInfo.label}`,
    'Aviso automático UCQV (por si la clienta no envía el DM, aquí tienes sus datos para contactarla).'
  );

  return lines.join('\n');
}

export async function sendTelegramMessage(text) {
  const { botToken, chatId, enabled } = getEffectiveTelegramConfig();
  if (!enabled) {
    return { sent: false, reason: 'disabled' };
  }
  if (!botToken || !chatId) {
    return { sent: false, reason: 'not_configured' };
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
      }
    );

    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      return {
        sent: false,
        reason: payload.description || `HTTP ${response.status}`,
      };
    }
    return { sent: true, messageId: payload.result?.message_id };
  } catch (error) {
    return { sent: false, reason: error.message || 'network_error' };
  }
}

export async function sendOrderAlert(order, { isUpdate = false } = {}) {
  const text = buildTelegramOrderText(order, { isUpdate });
  return sendTelegramMessage(text);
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
    'A partir de ahora recibirás aquí un aviso automático cada vez que alguien genere o actualice una nota de pedido en tu catálogo.',
  ].join('\n');
  return sendTelegramMessage(text);
}

/**
 * Consulta los últimos mensajes recibidos por el bot (tras enviar /start)
 * para detectar automáticamente el Chat ID personal de la dueña.
 */
export async function detectLatestChatId(overrideToken = '') {
  const { botToken } = getEffectiveTelegramConfig();
  const token = String(overrideToken || botToken || '').trim();
  if (!token) {
    return { ok: false, error: 'Primero pega el Token de tu bot de @BotFather.' };
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/getUpdates?limit=15`
    );
    const payload = await response.json();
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
