import { useEffect, useState } from 'react';
import { CONTACT_CONFIG } from '../config/contact';
import {
  formatCurrency,
  formatRequestedDate,
  loadGeneratedOrders,
  trackOrderByFolio,
} from '../services/orderService';
import { BrandWave } from './BrandWave';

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

export function OrderTrackerModal({ isOpen, initialFolio = '', onClose }) {
  const [query, setQuery] = useState(initialFolio);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tracking, setTracking] = useState(null);
  const [recentFolios, setRecentFolios] = useState([]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const recent = loadGeneratedOrders()
      .map((o) => o.folio)
      .filter(Boolean)
      .slice(0, 4);
    setRecentFolios(recent);
    setError('');

    if (initialFolio) {
      setQuery(initialFolio);
      runLookup(initialFolio);
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, initialFolio, onClose]);

  if (!isOpen) return null;

  async function runLookup(folioToSearch) {
    setLoading(true);
    setError('');
    try {
      const result = await trackOrderByFolio(folioToSearch);
      if (result.ok) {
        setTracking(result.tracking);
      } else {
        setTracking(null);
        setError(result.error);
      }
    } finally {
      setLoading(false);
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault();
    runLookup(query);
  };

  const activeStepIndex = tracking ? getProgressIndex(tracking.statusKey) : 0;

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tracker-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tracker-modal">
        <button
          type="button"
          className="product-modal__close"
          onClick={onClose}
          aria-label="Cerrar seguimiento de pedido"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M6 6L18 18M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>

        <div className="tracker-modal__body">
          <div className="tracker-modal__head">
            <BrandWave width={88} />
            <p className="tracker-modal__eyebrow">Sin iniciar sesión</p>
            <h2 id="tracker-modal-title" className="tracker-modal__title">
              Seguimiento de mi pedido
            </h2>
            <p className="tracker-modal__subtitle">
              Ingresa tu número de folio (por ejemplo <strong>UCQV-001</strong>)
              para consultar el estado actual de tus detalles.
            </p>
          </div>

          <form className="tracker-search" onSubmit={handleSubmit}>
            <input
              type="text"
              className="field__input"
              placeholder="Ej. UCQV-001"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Número de folio de pedido"
              required
            />
            <button
              type="submit"
              className="btn btn--primary"
              disabled={loading}
            >
              {loading ? 'Buscando...' : 'Consultar'}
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
                    setQuery(folio);
                    runLookup(folio);
                  }}
                >
                  #{folio}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div className="tracker-error" role="alert">
              {error}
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

              {/* Línea de progreso */}
              <ol className="tracker-timeline" aria-label="Progreso del pedido">
                {TRACKING_STEPS.map((step, index) => {
                  const isCompleted = index < activeStepIndex;
                  const isCurrent = index === activeStepIndex;
                  const stepLabel =
                    step.key === 'confirmed' &&
                    tracking.statusKey === 'pagado_parcialmente'
                      ? 'Confirmado (pago parcial)'
                      : step.key === 'confirmed' &&
                          ['pagado', 'en_preparacion', 'enviado', 'entregado'].includes(
                            tracking.statusKey
                          )
                        ? 'Pagado completamente'
                        : step.label;

                  return (
                    <li
                      key={step.key}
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

              {/* Fecha de entrega / modalidad */}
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

              {/* Resumen de piezas */}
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
      </div>
    </div>
  );
}
