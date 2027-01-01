/**
 * =============================================================================
 * SERVICIO DE MENSAJES Y COMPARTIR PEDIDO — UCQV
 * =============================================================================
 * Formatea el texto limpio del pedido para Instagram DM, portapapeles,
 * menú nativo de compartir y (cuando esté habilitado) WhatsApp.
 * Nunca envía pedidos automáticamente: siempre requiere acción directa del cliente.
 */

import { CONTACT_CONFIG } from '../config/contact.js';
import { formatCustomSelectionText } from '../utils/customSelection.js';
import { formatCurrency, formatRequestedDate } from './orderService.js';

export function getSanitizedWhatsAppNumber() {
  const digits = String(CONTACT_CONFIG.whatsappNumber || '').replace(/\D/g, '');
  return digits.length >= 8 ? digits : '';
}

export function isWhatsAppConfigured() {
  return Boolean(CONTACT_CONFIG.enableWhatsApp && getSanitizedWhatsAppNumber());
}

/**
 * Genera el mensaje listo para Instagram DM (o WhatsApp cuando se active).
 */
export function buildOrderShareMessage(orderNote) {
  const phoneDisplay = orderNote.customer.phone || orderNote.customer.whatsapp || '';

  const lines = [
    'Hola 🤍 Me gustaría hacer un pedido en Un corazón que vuelve.',
    '',
    `Pedido #${orderNote.folio}`,
    `Fecha: ${orderNote.formattedDate}`,
    '',
    ...orderNote.items.map((item) => {
      const extras = [];
      if (item.variantChoice?.name) extras.push(`Modelo: ${item.variantChoice.name}`);
      const customText = formatCustomSelectionText(item.customSelection);
      if (customText) extras.push(customText);
      if (item.pouchChoice?.name) extras.push(`Monedero incluido: ${item.pouchChoice.name}`);
      const suffix = extras.length > 0 ? ` (${extras.join(' · ')})` : '';
      return `• ${item.quantity} × ${item.name}${suffix} — ${formatCurrency(item.lineSubtotal)}`;
    }),
    '',
    `Subtotal: ${formatCurrency(orderNote.subtotal)}`,
    'Envío: por confirmar',
    'Total final: por confirmar',
    '',
    `Nombre: ${orderNote.customer.name}`,
  ];

  if (phoneDisplay) {
    lines.push(`Teléfono: ${phoneDisplay}`);
  }
  if (orderNote.customer.email) {
    lines.push(`Correo: ${orderNote.customer.email}`);
  }
  if (orderNote.customer.instagram) {
    lines.push(`Instagram: ${orderNote.customer.instagram}`);
  }
  if (orderNote.customer.city) {
    lines.push(`Ciudad / Estado: ${orderNote.customer.city}`);
  }
  if (orderNote.customer.requestedDate) {
    lines.push(
      `Fecha deseada: ${formatRequestedDate(orderNote.customer.requestedDate)} (por confirmar)`
    );
  }
  if (orderNote.customer.customization) {
    lines.push(`Personalización: ${orderNote.customer.customization}`);
  }
  if (orderNote.customer.notes) {
    lines.push(`Notas adicionales: ${orderNote.customer.notes}`);
  }

  lines.push(
    '',
    'Quedo pendiente para confirmar disponibilidad, envío y recibir la información para realizar el pago. ✨'
  );

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(orderNote) {
  const message = buildOrderShareMessage(orderNote);
  const encoded = encodeURIComponent(message);
  const phone = getSanitizedWhatsAppNumber();

  if (phone) {
    return `https://wa.me/${phone}?text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
}

export function buildWhatsAppContactUrl() {
  const greeting = encodeURIComponent(
    'Hola 🤍 Vengo del catálogo digital de Un corazón que vuelve y me gustaría hacer una consulta.'
  );
  const phone = getSanitizedWhatsAppNumber();
  if (phone) {
    return `https://wa.me/${phone}?text=${greeting}`;
  }
  return `https://api.whatsapp.com/send?text=${greeting}`;
}

/**
 * Copia texto al portapapeles con respaldo seguro para navegadores móviles.
 */
export async function copyOrderToClipboard(orderNote) {
  const text = buildOrderShareMessage(orderNote);

  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continuar con método de respaldo
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function canUseNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function shareOrderNatively(orderNote) {
  if (!canUseNativeShare()) return false;
  const text = buildOrderShareMessage(orderNote);
  try {
    await navigator.share({
      title: `Nota de pedido #${orderNote.folio} · Un corazón que vuelve`,
      text,
    });
    return true;
  } catch (err) {
    if (err && err.name === 'AbortError') return false;
    return false;
  }
}
