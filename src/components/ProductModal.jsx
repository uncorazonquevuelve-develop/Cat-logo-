import { useEffect, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { formatCurrency } from '../services/orderService';

export function ProductModal({
  product,
  quantityInOrder,
  onClose,
  onAdd,
  onOpenOrder,
}) {
  const [selectedQty, setSelectedQty] = useState(1);

  useEffect(() => {
    setSelectedQty(1);
  }, [product]);

  useEffect(() => {
    if (!product) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [product, onClose]);

  if (!product) return null;

  const handleConfirmAdd = () => {
    onAdd(product, selectedQty);
    onClose();
  };

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="product-modal">
        <button
          type="button"
          className="product-modal__close"
          onClick={onClose}
          aria-label="Cerrar vista de producto"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M6 6L18 18M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>

        <div className="product-modal__grid">
          <div className="product-modal__media">
            <img src={resolvePublicUrl(product.image)} alt={product.name} />
          </div>

          <div className="product-modal__content">
            <p className="product-modal__code">
              {product.code}
              {product.isExample ? ' · Producto de ejemplo' : ''}
            </p>
            <h2 id="product-modal-title" className="product-modal__title">
              {product.name}
            </h2>
            <p className="product-modal__price">
              {formatCurrency(product.price)}
            </p>

            <p className="product-modal__desc">{product.description}</p>

            {product.details && (
              <div className="product-modal__box">
                <strong>Detalles</strong>
                <span>{product.details}</span>
              </div>
            )}

            {product.customizable && product.customizationOptions && (
              <div className="product-modal__box">
                <strong>Personalización opcional</strong>
                <span>{product.customizationOptions}</span>
              </div>
            )}

            <div className="product-modal__actions">
              {product.available ? (
                <>
                  <div className="product-card__in-note">
                    <span className="field__label">Cantidad</span>
                    <div className="qty-control qty-control--compact">
                      <button
                        type="button"
                        className="qty-control__btn"
                        onClick={() =>
                          setSelectedQty((q) => Math.max(1, q - 1))
                        }
                        aria-label="Disminuir cantidad"
                      >
                        −
                      </button>
                      <span className="qty-control__value">{selectedQty}</span>
                      <button
                        type="button"
                        className="qty-control__btn"
                        onClick={() => setSelectedQty((q) => q + 1)}
                        aria-label="Aumentar cantidad"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary btn--full"
                    onClick={handleConfirmAdd}
                  >
                    Agregar a mi pedido ·{' '}
                    {formatCurrency(product.price * selectedQty)}
                  </button>

                  {quantityInOrder > 0 && (
                    <button
                      type="button"
                      className="btn btn--secondary btn--full"
                      onClick={() => {
                        onClose();
                        onOpenOrder();
                      }}
                    >
                      Ver mi pedido ({quantityInOrder} en tu nota)
                    </button>
                  )}
                </>
              ) : (
                <button type="button" className="btn btn--soft btn--full" disabled>
                  Temporalmente agotado · Consúltanos para próximos lotes
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
