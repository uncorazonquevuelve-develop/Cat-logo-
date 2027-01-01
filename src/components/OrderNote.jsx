import { useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { CONTACT_CONFIG } from '../config/contact';
import { getOrderStatusInfo } from '../data/orderStatuses';
import { formatCurrency, formatRequestedDate } from '../services/orderService';
import { formatCustomSelectionText } from '../utils/customSelection';
import {
  buildWhatsAppOrderUrl,
  canUseNativeShare,
  copyOrderToClipboard,
  shareOrderNatively,
} from '../services/shareService';

export function OrderNote({
  orderNote,
  onEditProducts,
  onEditCustomer,
  onStartNewOrder,
  onTrackThisOrder,
  onClose,
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const statusInfo = getOrderStatusInfo(orderNote.status);
  const whatsappUrl = buildWhatsAppOrderUrl(orderNote);
  const nativeShareAvailable = canUseNativeShare();
  const phoneDisplay =
    orderNote.customer.phone || orderNote.customer.whatsapp || '';

  const handleCopy = async () => {
    setCopyError(false);
    const ok = await copyOrderToClipboard(orderNote);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 4500);
    } else {
      setCopyError(true);
    }
  };

  const handleGoToInstagram = async () => {
    // Copia automáticamente la nota al portapapeles antes de abrir Instagram DM
    const ok = await copyOrderToClipboard(orderNote);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 4500);
    }
  };

  const handleNativeShare = async () => {
    await shareOrderNatively(orderNote);
  };

  return (
    <div>
      <div className="order-ready-banner">
        <h3 className="order-ready-banner__title">
          {BRAND_CONFIG.order.readyTitle}
        </h3>
        <p className="order-ready-banner__subtitle">
          {BRAND_CONFIG.order.readySubtitle}
        </p>
      </div>

      {/* Leyenda clara sobre pago fuera de la página */}
      <div className="payment-notice" role="note">
        <p className="payment-notice__title">
          {BRAND_CONFIG.order.paymentNoticeTitle}
        </p>
        <p className="payment-notice__body">
          {BRAND_CONFIG.order.paymentNoticeBody}
        </p>
      </div>

      {/* Nota de pedido estilo papelería UCQV */}
      <article
        className="stationery-note"
        aria-label={`Nota de pedido ${orderNote.folio}`}
      >
        <div className="stationery-note__head">
          <img
            src={resolvePublicUrl(BRAND_CONFIG.logo.monogramDark)}
            alt={BRAND_CONFIG.logo.alt}
            className="stationery-note__logo"
          />
          <p className="stationery-note__brand">UN CORAZÓN QUE VUELVE</p>
          <p className="stationery-note__folio">
            Nota de pedido #{orderNote.folio}
          </p>
          <p className="stationery-note__date">{orderNote.formattedDate}</p>
          <span className="stationery-note__status">{statusInfo.label}</span>
        </div>

        <p className="stationery-note__section-label">Detalle de productos</p>
        <ul className="stationery-note__list">
          {orderNote.items.map((item, idx) => (
            <li key={item.lineKey || `${item.id}-${idx}`} className="stationery-note__item">
              <div>
                <span className="stationery-note__item-name">{item.name}</span>
                <span className="stationery-note__item-meta">
                  {item.quantity} × {formatCurrency(item.price)}
                  {item.variantChoice?.name
                    ? ` · Modelo: ${item.variantChoice.name}`
                    : ''}
                  {item.customSelection
                    ? ` · ${formatCustomSelectionText(item.customSelection)}`
                    : ''}
                  {item.pouchChoice?.name
                    ? ` · Monedero incluido: ${item.pouchChoice.name}`
                    : ''}
                </span>
              </div>
              <span>{formatCurrency(item.lineSubtotal)}</span>
            </li>
          ))}
        </ul>

        <div className="stationery-note__totals">
          <div className="order-summary-row order-summary-row--strong">
            <span>Subtotal</span>
            <span>{formatCurrency(orderNote.subtotal)}</span>
          </div>
          <div className="order-summary-row">
            <span>{BRAND_CONFIG.order.shippingLabel}</span>
            <span>{BRAND_CONFIG.order.shippingValue}</span>
          </div>
          <div className="order-summary-row order-summary-row--total">
            <span>{BRAND_CONFIG.order.totalLabel}</span>
            <span>{BRAND_CONFIG.order.totalValue}</span>
          </div>
        </div>

        <p className="stationery-note__section-label">Datos para contacto</p>
        <div className="stationery-note__customer">
          <span>
            <strong>Nombre:</strong> {orderNote.customer.name}
          </span>
          {phoneDisplay && (
            <span>
              <strong>Teléfono:</strong> {phoneDisplay}
            </span>
          )}
          {orderNote.customer.email && (
            <span>
              <strong>Correo:</strong> {orderNote.customer.email}
            </span>
          )}
          {orderNote.customer.instagram && (
            <span>
              <strong>Instagram:</strong> {orderNote.customer.instagram}
            </span>
          )}
          {orderNote.customer.city && (
            <span>
              <strong>Ciudad / Estado:</strong> {orderNote.customer.city}
            </span>
          )}
          {orderNote.customer.requestedDate && (
            <span>
              <strong>Fecha deseada:</strong>{' '}
              {formatRequestedDate(orderNote.customer.requestedDate)}{' '}
              <em>(sujeta a confirmación)</em>
            </span>
          )}
          {orderNote.customer.customization && (
            <span>
              <strong>Personalización:</strong> {orderNote.customer.customization}
            </span>
          )}
          {orderNote.customer.notes && (
            <span>
              <strong>Notas adicionales:</strong> {orderNote.customer.notes}
            </span>
          )}
        </div>
      </article>

      {/* Opciones para editar la nota si hubo algún error o se quiere agregar/quitar */}
      <div className="note-edit-block">
        <p className="note-edit-block__label">
          ¿Necesitas corregir algún dato o modificar tus productos?
        </p>
        <div className="note-edit-actions">
          <button
            type="button"
            className="btn btn--soft btn--full"
            onClick={onEditCustomer}
          >
            Editar mis datos
          </button>
          <button
            type="button"
            className="btn btn--soft btn--full"
            onClick={onEditProducts}
          >
            Agregar o quitar productos
          </button>
        </div>
      </div>

      {/* Envío de pedido (por ahora solo Instagram; WhatsApp listo para reactivarse en contact.js) */}
      <div className="share-actions">
        {CONTACT_CONFIG.enableWhatsApp ? (
          <>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--primary btn--full"
            >
              Enviar por WhatsApp
            </a>
            <div className="share-actions__row">
              <button
                type="button"
                className="btn btn--outline btn--full"
                onClick={handleCopy}
              >
                {copied ? 'Pedido copiado ✓' : 'Copiar mi pedido'}
              </button>
              <a
                href={CONTACT_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--soft btn--full"
                onClick={handleGoToInstagram}
              >
                Ir a Instagram
              </a>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn--primary btn--full"
              onClick={handleCopy}
            >
              {copied ? 'Pedido copiado ✓' : 'Copiar mi pedido para Instagram'}
            </button>

            <a
              href={CONTACT_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--outline btn--full"
              onClick={handleGoToInstagram}
            >
              Enviar por Instagram ({CONTACT_CONFIG.instagramHandle})
            </a>
          </>
        )}

        {nativeShareAvailable && (
          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={handleNativeShare}
          >
            Compartir pedido
          </button>
        )}

        {copied && (
          <p className="copy-feedback" role="status">
            Tu nota se copió al portapapeles. Solo pégala en el DM de{' '}
            {CONTACT_CONFIG.instagramHandle}.
          </p>
        )}

        {copyError && (
          <p className="field__error" role="alert">
            No pudimos copiar automáticamente; puedes tomar una captura de tu
            nota y enviarla por DM a {CONTACT_CONFIG.instagramHandle}.
          </p>
        )}

        <div className="instagram-guide">
          {BRAND_CONFIG.order.instagramHint} ({CONTACT_CONFIG.instagramHandle}).
          <br />
          Guarda tu folio <strong>#{orderNote.folio}</strong> para revisar su
          avance cuando quieras en <strong>Mi pedido → Seguir mi pedido</strong>.
        </div>
      </div>

      <div className="order-note-footer-links">
        {onTrackThisOrder && (
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onTrackThisOrder}
          >
            Ver seguimiento de #{orderNote.folio}
          </button>
        )}
        <button
          type="button"
          className="btn btn--ghost"
          onClick={onStartNewOrder}
        >
          Preparar un pedido nuevo
        </button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Volver al catálogo
        </button>
      </div>
    </div>
  );
}
