import { useCallback, useEffect, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { CONTACT_CONFIG } from '../config/contact';
import {
  formatCurrency,
  formatRequestedDate,
  loadGeneratedOrders,
  trackOrderByFolio,
} from '../services/orderService';
import { formatCustomSelectionText } from '../utils/customSelection';
import { BrandWave } from './BrandWave';
import { ConfirmDialog } from './ConfirmDialog';
import { OrderForm } from './OrderForm';
import { OrderNote } from './OrderNote';

const TRACKING_STEPS = [
  { key: 'received', label: 'Pedido recibido' },
  { key: 'confirmed', label: 'Confirmado / Pago' },
  { key: 'preparation', label: 'En preparación' },
  { key: 'shipped', label: 'Enviado' },
  { key: 'delivered', label: 'Entregado' },
];

function getProgressIndex(statusKey) {
  switch (statusKey) {
    case 'pagado_parcialmente':
    case 'pagado':
      return 1;
    case 'en_preparacion':
      return 2;
    case 'enviado':
      return 3;
    case 'entregado':
      return 4;
    default:
      return 0;
  }
}

/**
 * Panel de "Mi pedido" con 2 pestañas limpias:
 * - "Mi nota": selección de productos → datos de contacto → nota con folio
 * - "Seguir mi pedido": consulta por número de folio sin iniciar sesión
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
  onDirtyChange,
}) {
  const [drawerTab, setDrawerTab] = useState('note'); // 'note' | 'track'
  const [step, setStep] = useState('review');
  const [activeNote, setActiveNote] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  // Estado del buscador de seguimiento integrado dentro de Mi pedido
  const [trackQuery, setTrackQuery] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [tracking, setTracking] = useState(null);
  const [recentFolios, setRecentFolios] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    const recent = loadGeneratedOrders()
      .map((o) => o.folio)
      .filter(Boolean)
      .slice(0, 4);
    setRecentFolios(recent);
    setTrackError('');
    setConfirmCloseOpen(false);

    if (initialStep === 'track') {
      setDrawerTab('track');
    } else {
      setDrawerTab('note');
      if (initialStep === 'ready' && latestNote) {
        setActiveNote(latestNote);
        setStep('ready');
      } else {
        setStep('review');
      }
    }
  }, [isOpen, initialStep, latestNote]);

  const hasUnsavedFormData =
    Boolean(isOpen) &&
    drawerTab === 'note' &&
    step === 'details' &&
    Boolean(
      customerDraft?.name?.trim() ||
        customerDraft?.phone?.trim() ||
        customerDraft?.email?.trim() ||
        customerDraft?.instagram?.trim() ||
        customerDraft?.city?.trim() ||
        customerDraft?.requestedDate?.trim() ||
        customerDraft?.customization?.trim() ||
        customerDraft?.notes?.trim()
    );

  const hasUnsavedDrawerChanges =
    Boolean(isOpen) && (hasUnsavedFormData || Boolean(editingFolio && step !== 'ready'));

  useEffect(() => {
    if (onDirtyChange) onDirtyChange(hasUnsavedDrawerChanges);
    return () => {
      if (onDirtyChange) onDirtyChange(false);
    };
  }, [hasUnsavedDrawerChanges, onDirtyChange]);

  const requestClose = useCallback(() => {
    if (hasUnsavedDrawerChanges) {
      setConfirmCloseOpen(true);
    } else {
      onClose();
    }
  }, [hasUnsavedDrawerChanges, onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (confirmCloseOpen) return;
        requestClose();
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, requestClose, confirmCloseOpen]);

  if (!isOpen) return null;

  const runTrackingLookup = async (folioToSearch) => {
    setTrackLoading(true);
    setTrackError('');
    try {
      const result = await trackOrderByFolio(folioToSearch);
      if (result.ok) {
        setTracking(result.tracking);
      } else {
        setTracking(null);
        setTrackError(result.error);
      }
    } finally {
      setTrackLoading(false);
    }
  };

  const handleTrackSubmit = (event) => {
    event.preventDefault();
    runTrackingLookup(trackQuery);
  };

  const handleSubmitCustomer = async (customerData) => {
    setIsSubmitting(true);
    try {
      const created = await onGenerateOrder(customerData);
      if (created) {
        setActiveNote(created);
        setStep('ready');
        const updatedRecent = loadGeneratedOrders()
          .map((o) => o.folio)
          .filter(Boolean)
          .slice(0, 4);
        setRecentFolios(updatedRecent);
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
    drawerTab === 'track'
      ? 'Seguir mi pedido'
      : step === 'details'
        ? 'Tus datos'
        : step === 'ready'
          ? 'Nota de pedido'
          : BRAND_CONFIG.order.navLabel;

  const drawerEyebrow =
    drawerTab === 'track'
      ? 'Consulta por folio · Sin iniciar sesión'
      : step === 'details'
        ? editingFolio
          ? `Editando folio #${editingFolio}`
          : 'Paso 2 de 2 · Un corazón que vuelve'
        : step === 'ready' && activeNote
          ? `Folio #${activeNote.folio}`
          : editingFolio
            ? `Editando folio #${editingFolio}`
            : 'Un corazón que vuelve';

  const activeStepIndex = tracking ? getProgressIndex(tracking.statusKey) : 0;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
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
            onClick={requestClose}
            aria-label="Cerrar panel de pedido"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M6 6L18 18M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Pestañas internas dentro de Mi pedido: Mi nota | Seguir mi pedido */}
        <div className="drawer-tabs" role="tablist" aria-label="Opciones de Mi pedido">
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === 'note'}
            className={`drawer-tab ${drawerTab === 'note' ? 'drawer-tab--active' : ''}`}
            onClick={() => setDrawerTab('note')}
          >
            Mi nota{totals.totalQuantity > 0 ? ` · ${totals.totalQuantity}` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={drawerTab === 'track'}
            className={`drawer-tab ${drawerTab === 'track' ? 'drawer-tab--active' : ''}`}
            onClick={() => setDrawerTab('track')}
          >
            Seguir mi pedido
          </button>
        </div>

        <div className="drawer__body">
          {drawerTab === 'track' ? (
            <div className="drawer-tracker">
              <p className="order-form__intro">
                Ingresa tu número de folio (por ejemplo <strong>UCQV-001</strong>)
                para ver el estado actual de tus detalles.
              </p>

              <form className="tracker-search" onSubmit={handleTrackSubmit}>
                <input
                  type="text"
                  className="field__input"
                  placeholder="Ej. UCQV-001"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  aria-label="Número de folio de pedido"
                  required
                />
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={trackLoading}
                >
                  {trackLoading ? 'Buscando...' : 'Consultar'}
                </button>
              </form>

              {recentFolios.length > 0 && (
                <div className="tracker-recents">
                  <span>Tus notas recientes:</span>
                  {recentFolios.map((folio) => (
                    <button
                      key={folio}
                      type="button"
                      className="tracker-recent-chip"
                      onClick={() => {
                        setTrackQuery(folio);
                        runTrackingLookup(folio);
                      }}
                    >
                      #{folio}
                    </button>
                  ))}
                </div>
              )}

              {trackError && (
                <div className="tracker-error" role="alert">
                  {trackError}
                </div>
              )}

              {tracking && (
                <div className="tracker-result">
                  <div className="tracker-result__head">
                    <div>
                      <p className="tracker-result__folio">
                        Pedido #{tracking.folio}
                      </p>
                      <p className="tracker-result__meta">
                        {tracking.customerFirstName
                          ? `Para ${tracking.customerFirstName} · `
                          : ''}
                        Creado el {tracking.createdDate}
                      </p>
                    </div>
                    <span
                      className={`tracker-status-pill tracker-status-pill--${tracking.calendarGroup}`}
                    >
                      {tracking.statusLabel}
                    </span>
                  </div>

                  <p className="tracker-result__desc">{tracking.statusDescription}</p>

                  <ol className="tracker-timeline" aria-label="Progreso del pedido">
                    {TRACKING_STEPS.map((st, index) => {
                      const isCompleted = index < activeStepIndex;
                      const isCurrent = index === activeStepIndex;
                      const stepLabel =
                        st.key === 'confirmed' &&
                        tracking.statusKey === 'pagado_parcialmente'
                          ? 'Confirmado (pago parcial)'
                          : st.key === 'confirmed' &&
                              ['pagado', 'en_preparacion', 'enviado', 'entregado'].includes(
                                tracking.statusKey
                              )
                            ? 'Pagado completamente'
                            : st.label;

                      return (
                        <li
                          key={st.key}
                          className={`tracker-step ${
                            isCompleted
                              ? 'tracker-step--done'
                              : isCurrent
                                ? 'tracker-step--current'
                                : ''
                          }`}
                        >
                          <span className="tracker-step__dot" aria-hidden="true">
                            {isCompleted ? '✓' : index + 1}
                          </span>
                          <span className="tracker-step__label">{stepLabel}</span>
                        </li>
                      );
                    })}
                  </ol>

                  <div className="tracker-info-box">
                    {tracking.deliveryDate ? (
                      <>
                        <strong>Fecha acordada de entrega</strong>
                        <span>
                          {formatRequestedDate(tracking.deliveryDate)}
                          {tracking.deliveryTime ? ` · ${tracking.deliveryTime}` : ''}
                          {tracking.deliveryMethodLabel &&
                          tracking.deliveryMethodLabel !== 'Por confirmar'
                            ? ` · ${tracking.deliveryMethodLabel}`
                            : ''}
                        </span>
                      </>
                    ) : tracking.requestedDate ? (
                      <>
                        <strong>Fecha solicitada (en confirmación)</strong>
                        <span>{formatRequestedDate(tracking.requestedDate)}</span>
                      </>
                    ) : (
                      <>
                        <strong>Entrega</strong>
                        <span>Fecha y modalidad por confirmar personalmente</span>
                      </>
                    )}
                  </div>

                  <div className="tracker-items">
                    <p className="stationery-note__section-label">
                      Resumen de piezas ({tracking.totalQuantity})
                    </p>
                    <ul className="stationery-note__list">
                      {tracking.items.map((item, idx) => (
                        <li key={idx} className="stationery-note__item">
                          <span>
                            {item.quantity} × {item.name}
                          </span>
                          <span>{formatCurrency(item.lineSubtotal)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="stationery-note__totals" style={{ marginBottom: 0 }}>
                      <div className="order-summary-row">
                        <span>Subtotal productos</span>
                        <span>{formatCurrency(tracking.subtotal)}</span>
                      </div>
                      <div className="order-summary-row">
                        <span>Envío</span>
                        <span>
                          {tracking.shippingCost !== null
                            ? formatCurrency(tracking.shippingCost)
                            : 'Por confirmar'}
                        </span>
                      </div>
                      <div className="order-summary-row order-summary-row--total">
                        <span>Total final</span>
                        <span>
                          {tracking.finalTotal !== null
                            ? formatCurrency(tracking.finalTotal)
                            : 'Por confirmar'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="tracker-help">
                    <a
                      href={CONTACT_CONFIG.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--outline btn--full"
                    >
                      ¿Tienes dudas? Escríbenos por Instagram ({CONTACT_CONFIG.instagramHandle})
                    </a>
                  </div>
                </div>
              )}
            </div>
          ) : step === 'ready' && activeNote ? (
            <OrderNote
              orderNote={activeNote}
              onEditProducts={handleEditProducts}
              onEditCustomer={handleEditCustomer}
              onStartNewOrder={handleStartNewOrder}
              onTrackThisOrder={() => {
                setTrackQuery(activeNote.folio);
                setDrawerTab('track');
                runTrackingLookup(activeNote.folio);
              }}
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
                        src={resolvePublicUrl(item.image || BRAND_CONFIG.logo.monogramDark)}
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
                          {item.quantity} × {formatCurrency(item.price)}
                        </p>

                        {item.variantChoice?.name && (
                          <p className="order-item__variant">
                            Modelo: <strong>{item.variantChoice.name}</strong>
                          </p>
                        )}

                        {item.customSelection && (
                          <p className="order-item__custom">
                            {formatCustomSelectionText(item.customSelection)}
                          </p>
                        )}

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

        {drawerTab === 'note' && step === 'review' && items.length > 0 && (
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

      <ConfirmDialog
        isOpen={confirmCloseOpen}
        eyebrow="Pedido pendiente"
        title={
          editingFolio
            ? `¿Salir sin guardar cambios de #${editingFolio}?`
            : 'Tienes datos pendientes en tu pedido'
        }
        message={
          editingFolio
            ? 'Aún no guardas las modificaciones de tu nota. Si cierras ahora, podrás continuar después desde Mi pedido.'
            : 'Todavía no generas tu nota de pedido. Tus productos siguen guardados, pero falta finalizar tus datos.'
        }
        confirmLabel="Salir de aquí"
        cancelLabel="Seguir completando"
        onCancel={() => setConfirmCloseOpen(false)}
        onConfirm={() => {
          setConfirmCloseOpen(false);
          onClose();
        }}
      />
    </div>
  );
}
