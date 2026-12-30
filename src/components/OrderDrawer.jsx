import { useEffect, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { formatCurrency } from '../services/orderService';
import { BrandWave } from './BrandWave';
import { OrderForm } from './OrderForm';
import { OrderNote } from './OrderNote';

/**
 * Panel de "Mi pedido" diseñado como una nota personal de boutique.
 * Flujo interno en 3 pasos serenos con edición bidireccional:
 * 1. `review`  — Revisión de productos seleccionados y cantidades
 * 2. `details` — Datos de contacto validados (sin pagos)
 * 3. `ready`   — Nota oficial con folio lista para enviar por Instagram DM (y editable)
 */
export function OrderDrawer({
  isOpen,
  initialStep = 'review',
  items,
  totals,
  latestNote,
  editingFolio,
  customerDraft,
  onChangeCustomer,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onBeginEditingNote,
  onStartFreshOrder,
  onGenerateOrder,
}) {
  const [step, setStep] = useState(initialStep);
  const [activeNote, setActiveNote] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialStep === 'ready' && latestNote) {
      setActiveNote(latestNote);
      setStep('ready');
    } else {
      setStep('review');
    }
  }, [isOpen, initialStep, latestNote]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmitCustomer = async (customerData) => {
    setIsSubmitting(true);
    try {
      const created = await onGenerateOrder(customerData);
      if (created) {
        setActiveNote(created);
        setStep('ready');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditProducts = () => {
    if (!activeNote) return;
    onBeginEditingNote(activeNote);
    setStep('review');
  };

  const handleEditCustomer = () => {
    if (!activeNote) return;
    onBeginEditingNote(activeNote);
    setStep('details');
  };

  const handleStartNewOrder = () => {
    onStartFreshOrder();
    setActiveNote(null);
    setStep('review');
    onClose();
    const catalog = document.getElementById('catalogo');
    if (catalog) {
      catalog.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleAddMoreFromCatalog = () => {
    onClose();
    const catalog = document.getElementById('catalogo');
    if (catalog) {
      catalog.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const drawerHeading =
    step === 'details'
      ? 'Tus datos'
      : step === 'ready'
        ? 'Nota de pedido'
        : BRAND_CONFIG.order.navLabel;

  const drawerEyebrow =
    step === 'details'
      ? editingFolio
        ? `Editando folio #${editingFolio}`
        : 'Paso 2 de 2 · Un corazón que vuelve'
      : step === 'ready' && activeNote
        ? `Folio #${activeNote.folio}`
        : editingFolio
          ? `Editando folio #${editingFolio}`
          : 'Un corazón que vuelve';

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer">
        <div className="drawer__header">
          <div className="drawer__title-group">
            <span className="drawer__eyebrow">{drawerEyebrow}</span>
            <h2 id="order-drawer-title" className="drawer__title">
              {drawerHeading}
            </h2>
          </div>

          <button
            type="button"
            className="drawer__close"
            onClick={onClose}
            aria-label="Cerrar panel de pedido"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M6 6L18 18M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="drawer__body">
          {step === 'ready' && activeNote ? (
            <OrderNote
              orderNote={activeNote}
              onEditProducts={handleEditProducts}
              onEditCustomer={handleEditCustomer}
              onStartNewOrder={handleStartNewOrder}
              onClose={onClose}
            />
          ) : step === 'details' && items.length > 0 ? (
            <OrderForm
              totals={totals}
              customerDraft={customerDraft}
              editingFolio={editingFolio}
              onChangeCustomer={onChangeCustomer}
              onBack={() => setStep('review')}
              onSubmit={handleSubmitCustomer}
              isSubmitting={isSubmitting}
            />
          ) : items.length === 0 ? (
            <div className="order-empty">
              <BrandWave width={96} />
              <h3 className="order-empty__title">
                {BRAND_CONFIG.order.emptyTitle}
              </h3>
              <p className="order-empty__text">
                {BRAND_CONFIG.order.emptyText}
              </p>

              <button
                type="button"
                className="btn btn--primary"
                onClick={handleAddMoreFromCatalog}
              >
                {BRAND_CONFIG.order.emptyCta}
              </button>

              {latestNote && (
                <div style={{ marginTop: '24px' }}>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setActiveNote(latestNote);
                      setStep('ready');
                    }}
                  >
                    Ver o editar mi última nota (#{latestNote.folio})
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {editingFolio && (
                <div className="editing-banner" role="status">
                  Editando nota <strong>#{editingFolio}</strong> · Puedes ajustar
                  cantidades, quitar piezas o volver al catálogo para agregar
                  más detalles.
                </div>
              )}

              <div className="order-items">
                {items.map((item) => {
                  const itemKey = item.lineKey || item.id;
                  return (
                  <article key={itemKey} className="order-item">
                    <img
                      src={resolvePublicUrl(item.image)}
                      alt={item.name}
                      className="order-item__thumb"
                    />
                    <div className="order-item__info">
                      <div className="order-item__top">
                        <h3 className="order-item__name">{item.name}</h3>
                        <span className="order-item__subtotal">
                          {formatCurrency(item.price * item.quantity)}
                        </span>
                      </div>

                      <p className="order-item__unit">
                        {item.quantity} × {formatCurrency(item.price)} ·{' '}
                        {item.code}
                      </p>

                      {item.pouchChoice?.name && (
                        <p className="order-item__pouch">
                          Monedero incluido: <strong>{item.pouchChoice.name}</strong>
                        </p>
                      )}

                      <div className="order-item__controls">
                        <div className="qty-control qty-control--compact">
                          <button
                            type="button"
                            className="qty-control__btn"
                            onClick={() =>
                              onUpdateQuantity(itemKey, item.quantity - 1)
                            }
                            aria-label={`Disminuir cantidad de ${item.name}`}
                          >
                            −
                          </button>
                          <span className="qty-control__value">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            className="qty-control__btn"
                            onClick={() =>
                              onUpdateQuantity(itemKey, item.quantity + 1)
                            }
                            aria-label={`Aumentar cantidad de ${item.name}`}
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          className="order-item__remove"
                          onClick={() => onRemoveItem(itemKey)}
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  </article>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {step === 'review' && items.length > 0 && (
          <div className="drawer__footer">
            <div className="order-summary-lines">
              <div className="order-summary-row order-summary-row--strong">
                <span>Subtotal</span>
                <span>{formatCurrency(totals.subtotal)}</span>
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

            <p className="order-summary-note">
              {BRAND_CONFIG.order.noPaymentDisclaimer}
            </p>

            <div className="share-actions">
              <button
                type="button"
                className="btn btn--primary btn--full"
                onClick={() => setStep('details')}
              >
                {editingFolio
                  ? `Continuar y guardar cambios (#${editingFolio})`
                  : 'Preparar mi pedido'}
              </button>
              <button
                type="button"
                className="btn btn--outline btn--full"
                onClick={handleAddMoreFromCatalog}
              >
                {editingFolio
                  ? '+ Agregar más productos del catálogo'
                  : 'Seguir explorando'}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
