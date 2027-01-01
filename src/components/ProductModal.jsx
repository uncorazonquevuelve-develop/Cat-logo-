import { useEffect, useMemo, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { getProductCoverImage } from '../config/pouchHelper';
import { formatCurrency } from '../services/orderService';

export function ProductModal({
  product,
  pouchProducts = [],
  isSelfPouch = false,
  quantityInOrder,
  onClose,
  onAdd,
  onOpenOrder,
}) {
  const [selectedQty, setSelectedQty] = useState(1);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [zoomedCustomImage, setZoomedCustomImage] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [selectedPouchId, setSelectedPouchId] = useState('');
  const [wantsExtraPouch, setWantsExtraPouch] = useState(false);

  const variants = useMemo(() => {
    if (!product || !Array.isArray(product.variants)) return [];
    return product.variants.filter((v) => v && v.name);
  }, [product]);

  const hasVariants = variants.length > 0;

  const gallery = useMemo(() => {
    if (!product) return [];
    const base =
      Array.isArray(product.images) && product.images.length > 0
        ? product.images.filter(Boolean)
        : product.image
          ? [product.image]
          : [];
    const variantImgs = variants.map((v) => v.image).filter(Boolean);
    return Array.from(new Set([...base, ...variantImgs]));
  }, [product, variants]);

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
    setWantsExtraPouch(false);
    setSelectedPouchId(pouchProducts[0]?.id || '');

    if (variants.length > 0) {
      const firstAvailable = variants.find(
        (v) => v.available !== false && (Number(v.stock) || 0) > 0
      );
      setSelectedVariantId(firstAvailable?.id || variants[0]?.id || '');
    } else {
      setSelectedVariantId('');
    }
  }, [product, pouchProducts, variants]);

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

  const selectedVariant = hasVariants
    ? variants.find((v) => v.id === selectedVariantId) || variants[0] || null
    : null;
  const selectedVariantOut = selectedVariant
    ? selectedVariant.available === false || (Number(selectedVariant.stock) || 0) === 0
    : false;
  const maxStock = hasVariants
    ? Math.max(0, Number(selectedVariant?.stock) || 0)
    : Number.isFinite(Number(product.stock)) && Number(product.stock) > 0
      ? Number(product.stock)
      : 99;

  const canOrderCurrent = hasVariants
    ? Boolean(selectedVariant) && !selectedVariantOut && product.available !== false
    : Boolean(product.available);

  const activeUnitPrice =
    hasVariants && selectedVariant && selectedVariant.price !== undefined
      ? Number(selectedVariant.price)
      : Number(product.price) || 0;

  const activePhoto = gallery[activePhotoIndex] || product.image;
  const selectedPouch =
    pouchProducts.find((p) => p.id === selectedPouchId) || pouchProducts[0] || null;
  const showIncludedPouch = Boolean(product.includesPouch) && !isSelfPouch;
  const showOptionalPouchAddon =
    !product.includesPouch && !isSelfPouch && pouchProducts.length > 0;

  const extraPouchCost =
    showOptionalPouchAddon && wantsExtraPouch && selectedPouch
      ? selectedPouch.price * selectedQty
      : 0;
  const totalAddPrice = activeUnitPrice * selectedQty + extraPouchCost;

  const handleSelectVariant = (variant) => {
    setSelectedVariantId(variant.id);
    setSelectedQty(1);
    if (variant.image) {
      const idx = gallery.indexOf(variant.image);
      if (idx !== -1) setActivePhotoIndex(idx);
    }
  };

  const handleConfirmAdd = () => {
    if (!canOrderCurrent) return;

    const addOptions = {
      unitPrice: activeUnitPrice,
    };

    if (hasVariants && selectedVariant) {
      addOptions.variantChoice = {
        id: selectedVariant.id,
        name: selectedVariant.name,
        image: selectedVariant.image || getProductCoverImage(product),
      };
    }

    if (showIncludedPouch && selectedPouch) {
      addOptions.pouchChoice = {
        id: selectedPouch.id,
        name: selectedPouch.name,
        image: getProductCoverImage(selectedPouch),
        included: true,
      };
    }

    onAdd(product, selectedQty, addOptions);

    if (showOptionalPouchAddon && wantsExtraPouch && selectedPouch) {
      onAdd(selectedPouch, selectedQty);
    }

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
              {activePhoto ? (
                <img
                  src={resolvePublicUrl(activePhoto)}
                  alt={`${product.name} — foto ${activePhotoIndex + 1}`}
                />
              ) : (
                <div className="media-placeholder media-placeholder--fill">
                  <img
                    src={resolvePublicUrl(BRAND_CONFIG.logo.monogramDark)}
                    alt={product.name}
                    className="media-placeholder__mark"
                  />
                </div>
              )}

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
            <h2 id="product-modal-title" className="product-modal__title">
              {product.name}
            </h2>
            <p className="product-modal__price">
              {formatCurrency(activeUnitPrice)}
            </p>

            <p className="product-modal__desc">{product.description}</p>

            {/* SELECTOR DE MODELOS / VARIANTES INDIVIDUALES */}
            {hasVariants && (
              <div className="product-modal__box product-modal__box--variants">
                <strong>Elige el modelo que prefieras</strong>
                <p className="pouch-picker__label" style={{ marginTop: '4px' }}>
                  Seleccionado:{' '}
                  <em>
                    {selectedVariant?.name || ''}
                    {selectedVariantOut
                      ? ' (Agotado)'
                      : selectedVariant?.stock > 0
                        ? ` · ${selectedVariant.stock} ${selectedVariant.stock === 1 ? 'disponible' : 'disponibles'}`
                        : ''}
                  </em>
                </p>

                <div className="variant-picker__grid">
                  {variants.map((variant) => {
                    const isOut =
                      variant.available === false || (Number(variant.stock) || 0) === 0;
                    const isPicked = selectedVariant?.id === variant.id;
                    const vImg = variant.image || getProductCoverImage(product);

                    return (
                      <button
                        key={variant.id || variant.name}
                        type="button"
                        className={`variant-swatch ${
                          isPicked ? 'variant-swatch--selected' : ''
                        } ${isOut ? 'variant-swatch--out' : ''}`}
                        onClick={() => handleSelectVariant(variant)}
                        aria-pressed={isPicked}
                      >
                        <div className="pouch-swatch__img-wrap">
                          <img
                            src={resolvePublicUrl(vImg)}
                            alt={variant.name}
                          />
                          {isOut ? (
                            <span className="variant-swatch__out-tag">Agotado</span>
                          ) : isPicked ? (
                            <span className="pouch-swatch__check" aria-hidden="true">
                              ✓
                            </span>
                          ) : null}
                        </div>
                        <span className="pouch-swatch__name">{variant.name}</span>
                        <span className="pouch-swatch__price">
                          {isOut
                            ? 'Sin existencia'
                            : formatCurrency(variant.price ?? product.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {product.details && (
              <div className="product-modal__box">
                <strong>Detalles</strong>
                <span>{product.details}</span>
              </div>
            )}

            {/* CASO A: El producto SÍ incluye bolsita tipo monedero */}
            {showIncludedPouch && (
              <div className="product-modal__box product-modal__box--pouch">
                <strong>Incluye bolsita tipo monedero</strong>
                <span>
                  {product.pouchNote ||
                    'Este detalle incluye una bolsita tipo monedero sin costo adicional. Elige el color que más te guste.'}
                </span>

                {pouchProducts.length > 0 ? (
                  <div className="pouch-picker">
                    <p className="pouch-picker__label">
                      Color de tu monedero incluido:{' '}
                      <em>{selectedPouch?.name || ''}</em>
                    </p>
                    <div className="pouch-picker__grid">
                      {pouchProducts.map((pouch) => {
                        const isPicked = selectedPouch?.id === pouch.id;
                        return (
                          <button
                            key={pouch.id}
                            type="button"
                            className={`pouch-swatch ${
                              isPicked ? 'pouch-swatch--selected' : ''
                            }`}
                            onClick={() => setSelectedPouchId(pouch.id)}
                            aria-pressed={isPicked}
                          >
                            <div className="pouch-swatch__img-wrap">
                              <img
                                src={resolvePublicUrl(getProductCoverImage(pouch))}
                                alt={pouch.name}
                              />
                              {isPicked && (
                                <span className="pouch-swatch__check" aria-hidden="true">
                                  ✓
                                </span>
                              )}
                            </div>
                            <span className="pouch-swatch__name">{pouch.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="pouch-picker__empty">
                    Al generar tu pedido puedes indicarnos el tono que prefieres en
                    las notas.
                  </p>
                )}
              </div>
            )}

            {/* CASO B: El producto NO incluye monedero, pero puede comprarlo aparte */}
            {showOptionalPouchAddon && (
              <div className="product-modal__box product-modal__box--pouch-addon">
                <strong>¿Te gustaría agregar una bolsita tipo monedero?</strong>
                <label className="pouch-addon-toggle">
                  <input
                    type="checkbox"
                    checked={wantsExtraPouch}
                    onChange={(e) => setWantsExtraPouch(e.target.checked)}
                  />
                  <span>
                    Sí, agregar bolsita monedero{' '}
                    {selectedPouch ? `(+${formatCurrency(selectedPouch.price)} c/u)` : ''}
                  </span>
                </label>

                {wantsExtraPouch && (
                  <div className="pouch-picker">
                    <p className="pouch-picker__label">
                      Elige el color de tu bolsita:{' '}
                      <em>{selectedPouch?.name || ''}</em>
                    </p>
                    <div className="pouch-picker__grid">
                      {pouchProducts.map((pouch) => {
                        const isPicked = selectedPouch?.id === pouch.id;
                        return (
                          <button
                            key={pouch.id}
                            type="button"
                            className={`pouch-swatch ${
                              isPicked ? 'pouch-swatch--selected' : ''
                            }`}
                            onClick={() => setSelectedPouchId(pouch.id)}
                            aria-pressed={isPicked}
                          >
                            <div className="pouch-swatch__img-wrap">
                              <img
                                src={resolvePublicUrl(getProductCoverImage(pouch))}
                                alt={pouch.name}
                              />
                              {isPicked && (
                                <span className="pouch-swatch__check" aria-hidden="true">
                                  ✓
                                </span>
                              )}
                            </div>
                            <span className="pouch-swatch__name">{pouch.name}</span>
                            <span className="pouch-swatch__price">
                              +{formatCurrency(pouch.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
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
              {canOrderCurrent ? (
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
                        onClick={() =>
                          setSelectedQty((q) => Math.min(maxStock, q + 1))
                        }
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
                    Agregar a mi pedido · {formatCurrency(totalAddPrice)}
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
                  {hasVariants && selectedVariantOut
                    ? `"${selectedVariant.name}" está agotado · Elige otro modelo disponible`
                    : 'Temporalmente agotado · Consúltanos para próximos lotes'}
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
