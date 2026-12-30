import { useEffect, useMemo, useState } from 'react';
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
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [zoomedCustomImage, setZoomedCustomImage] = useState(null);

  const gallery = useMemo(() => {
    if (!product) return [];
    if (Array.isArray(product.images) && product.images.length > 0) {
      return product.images.filter(Boolean);
    }
    return product.image ? [product.image] : [];
  }, [product]);

  const customizationImages = useMemo(() => {
    if (!product || !product.customizable) return [];
    if (!Array.isArray(product.customizationImages)) return [];
    return product.customizationImages
      .map((entry) =>
        typeof entry === 'string'
          ? { url: entry, label: '' }
          : entry && entry.url
            ? { url: entry.url, label: entry.label || '' }
            : null
      )
      .filter(Boolean);
  }, [product]);

  useEffect(() => {
    setSelectedQty(1);
    setActivePhotoIndex(0);
    setZoomedCustomImage(null);
  }, [product]);

  useEffect(() => {
    if (!product) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (zoomedCustomImage) {
          setZoomedCustomImage(null);
        } else {
          onClose();
        }
      } else if (event.key === 'ArrowRight' && gallery.length > 1) {
        setActivePhotoIndex((i) => (i + 1) % gallery.length);
      } else if (event.key === 'ArrowLeft' && gallery.length > 1) {
        setActivePhotoIndex((i) => (i - 1 + gallery.length) % gallery.length);
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [product, onClose, gallery.length, zoomedCustomImage]);

  if (!product) return null;

  const activePhoto = gallery[activePhotoIndex] || product.image;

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
          <div className="product-modal__gallery">
            <div className="product-modal__media">
              <img
                src={resolvePublicUrl(activePhoto)}
                alt={`${product.name} — foto ${activePhotoIndex + 1}`}
              />

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    className="gallery-arrow gallery-arrow--prev"
                    onClick={() =>
                      setActivePhotoIndex(
                        (i) => (i - 1 + gallery.length) % gallery.length
                      )
                    }
                    aria-label="Foto anterior"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="gallery-arrow gallery-arrow--next"
                    onClick={() =>
                      setActivePhotoIndex((i) => (i + 1) % gallery.length)
                    }
                    aria-label="Siguiente foto"
                  >
                    ›
                  </button>
                  <span className="gallery-counter">
                    {activePhotoIndex + 1} / {gallery.length}
                  </span>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="product-modal__thumbs" role="tablist" aria-label="Fotografías del producto">
                {gallery.map((photoUrl, idx) => (
                  <button
                    key={`${photoUrl}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={idx === activePhotoIndex}
                    className={`product-modal__thumb ${
                      idx === activePhotoIndex ? 'product-modal__thumb--active' : ''
                    }`}
                    onClick={() => setActivePhotoIndex(idx)}
                  >
                    <img
                      src={resolvePublicUrl(photoUrl)}
                      alt={`Miniatura ${idx + 1} de ${product.name}`}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="product-modal__content">
            <p className="product-modal__code">{product.code}</p>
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

            {product.customizable &&
              (product.customizationOptions || customizationImages.length > 0) && (
                <div className="product-modal__box">
                  <strong>Personalización opcional</strong>
                  {product.customizationOptions && (
                    <span>{product.customizationOptions}</span>
                  )}

                  {customizationImages.length > 0 && (
                    <div className="custom-gallery">
                      <p className="custom-gallery__hint">
                        Toca una imagen para ver de cerca lo que puedes personalizar:
                      </p>
                      <div className="custom-gallery__grid">
                        {customizationImages.map((item, idx) => (
                          <button
                            key={`${item.url}-${idx}`}
                            type="button"
                            className="custom-gallery__item"
                            onClick={() => setZoomedCustomImage(item)}
                          >
                            <img
                              src={resolvePublicUrl(item.url)}
                              alt={item.label || `Opción de personalización ${idx + 1}`}
                            />
                            {item.label && <span>{item.label}</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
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

      {/* Vista ampliada de imagen de personalización */}
      {zoomedCustomImage && (
        <div
          className="custom-zoom-backdrop"
          onClick={(e) => {
            e.stopPropagation();
            setZoomedCustomImage(null);
          }}
        >
          <div className="custom-zoom-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="product-modal__close"
              onClick={() => setZoomedCustomImage(null)}
              aria-label="Cerrar vista ampliada"
            >
              ✕
            </button>
            <img
              src={resolvePublicUrl(zoomedCustomImage.url)}
              alt={zoomedCustomImage.label || 'Opción de personalización'}
            />
            {zoomedCustomImage.label && (
              <p className="custom-zoom-card__caption">{zoomedCustomImage.label}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
