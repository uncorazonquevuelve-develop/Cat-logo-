import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { getProductCoverImage } from '../config/pouchHelper';
import { formatCurrency } from '../services/orderService';
import { getEffectiveCustomFields } from '../utils/customSelection';
import { ConfirmDialog } from './ConfirmDialog';

const WRIST_SIZE_PRESETS = ['14 cm', '15 cm', '16 cm', '17 cm', '18 cm', '19 cm'];

export function ProductModal({
  product,
  pouchProducts = [],
  isSelfPouch = false,
  quantityInOrder,
  onClose,
  onAdd,
  onOpenOrder,
  onDirtyChange,
}) {
  const [selectedQty, setSelectedQty] = useState(1);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [zoomedCustomImage, setZoomedCustomImage] = useState(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [selectedPouchId, setSelectedPouchId] = useState('');
  const [wantsExtraPouch, setWantsExtraPouch] = useState(false);

  // Estado de personalización dinámica por pieza y diseños en stock
  const [orderMode, setOrderMode] = useState('in_stock'); // 'in_stock' | 'custom'
  const [selectedInStockPhotoUrl, setSelectedInStockPhotoUrl] = useState('__base__');
  const [customValues, setCustomValues] = useState({});
  const [customNotes, setCustomNotes] = useState('');
  const [referencePhoto, setReferencePhoto] = useState(null);
  const [customErrors, setCustomErrors] = useState({});

  const variants = useMemo(() => {
    if (!product || !Array.isArray(product.variants)) return [];
    return product.variants.filter((v) => v && v.name);
  }, [product]);

  const hasVariants = variants.length > 0;

  const customFields = useMemo(
    () => getEffectiveCustomFields(product),
    [product]
  );

  const customizationImages = useMemo(() => {
    if (!product || !product.customizable) return [];
    if (!Array.isArray(product.customizationImages)) return [];
    return product.customizationImages
      .map((entry) => {
        if (typeof entry === 'string') {
          return { url: entry, label: '', inStock: false, stock: 0 };
        }
        if (entry && entry.url) {
          const stockNum = Math.max(0, Number.parseInt(entry.stock, 10) || 0);
          const inStock = Boolean(entry.inStock) && stockNum > 0;
          return {
            url: entry.url,
            label: entry.label || '',
            inStock,
            stock: inStock ? stockNum : 0,
          };
        }
        return null;
      })
      .filter(Boolean);
  }, [product]);

  const inStockCustomPhotos = useMemo(
    () => customizationImages.filter((item) => item.inStock && item.stock > 0),
    [customizationImages]
  );

  const gallery = useMemo(() => {
    if (!product) return [];
    const base =
      Array.isArray(product.images) && product.images.length > 0
        ? product.images.filter(Boolean)
        : product.image
          ? [product.image]
          : [];
    const variantImgs = variants.map((v) => v.image).filter(Boolean);
    const inStockCustomUrls = inStockCustomPhotos.map((c) => c.url).filter(Boolean);
    return Array.from(new Set([...base, ...variantImgs, ...inStockCustomUrls]));
  }, [product, variants, inStockCustomPhotos]);

  useEffect(() => {
    setSelectedQty(1);
    setActivePhotoIndex(0);
    setZoomedCustomImage(null);
    setConfirmCloseOpen(false);
    setWantsExtraPouch(false);
    setSelectedPouchId(pouchProducts[0]?.id || '');
    setCustomValues({});
    setCustomNotes('');
    setReferencePhoto(null);
    setCustomErrors({});

    if (variants.length > 0) {
      const firstAvailable = variants.find(
        (v) => v.available !== false && (Number(v.stock) || 0) > 0
      );
      setSelectedVariantId(firstAvailable?.id || variants[0]?.id || '');
    } else {
      setSelectedVariantId('');
    }

    if (product) {
      const hasBase =
        variants.length > 0
          ? variants.some((v) => v.available !== false && (Number(v.stock) || 0) > 0)
          : (Number(product.stock) || 0) > 0;

      if (hasBase) {
        setOrderMode('in_stock');
        setSelectedInStockPhotoUrl('__base__');
      } else if (inStockCustomPhotos.length > 0) {
        setOrderMode('in_stock');
        setSelectedInStockPhotoUrl(inStockCustomPhotos[0].url);
      } else if (product.customizable && product.allowMadeToOrder) {
        setOrderMode('custom');
        setSelectedInStockPhotoUrl('__base__');
      } else {
        setOrderMode('in_stock');
        setSelectedInStockPhotoUrl('__base__');
      }
    }
  }, [product, pouchProducts, variants, inStockCustomPhotos]);

  const hasAnyCustomValue = useMemo(
    () =>
      Object.values(customValues).some((val) =>
        typeof val === 'boolean' ? val : Boolean(String(val || '').trim())
      ),
    [customValues]
  );

  const hasUnsavedChanges =
    Boolean(product) &&
    Boolean(hasAnyCustomValue || customNotes.trim() || wantsExtraPouch);

  useEffect(() => {
    if (onDirtyChange) onDirtyChange(hasUnsavedChanges);
    return () => {
      if (onDirtyChange) onDirtyChange(false);
    };
  }, [hasUnsavedChanges, onDirtyChange]);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setConfirmCloseOpen(true);
    } else {
      onClose();
    }
  }, [hasUnsavedChanges, onClose]);

  useEffect(() => {
    if (!product) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (confirmCloseOpen) return;
        if (zoomedCustomImage) {
          setZoomedCustomImage(null);
        } else {
          requestClose();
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
  }, [product, requestClose, gallery.length, zoomedCustomImage, confirmCloseOpen]);

  if (!product) return null;

  const selectedVariant = hasVariants
    ? variants.find((v) => v.id === selectedVariantId) || variants[0] || null
    : null;
  const selectedVariantOut = selectedVariant
    ? selectedVariant.available === false || (Number(selectedVariant.stock) || 0) === 0
    : false;

  const hasBaseStock = hasVariants
    ? Boolean(selectedVariant) && !selectedVariantOut
    : (Number(product.stock) || 0) > 0;

  const canBuyInStock =
    product.available !== false && (hasBaseStock || inStockCustomPhotos.length > 0);
  const canMadeToOrder =
    product.available !== false && Boolean(product.allowMadeToOrder);
  const canPersonalize =
    product.available !== false &&
    Boolean(product.customizable) &&
    (hasBaseStock || inStockCustomPhotos.length > 0 || canMadeToOrder);

  const isCustomMode = canPersonalize && (orderMode === 'custom' || !canBuyInStock);
  const isMadeToOrderOnly = !canBuyInStock && canMadeToOrder;

  const chosenInStockPhoto =
    !isCustomMode && selectedInStockPhotoUrl !== '__base__'
      ? inStockCustomPhotos.find((c) => c.url === selectedInStockPhotoUrl) ||
        (!hasBaseStock ? inStockCustomPhotos[0] || null : null)
      : null;

  const maxStock = (() => {
    if (isCustomMode || isMadeToOrderOnly) return 20;
    if (chosenInStockPhoto) return Math.max(1, chosenInStockPhoto.stock);
    if (hasVariants) return Math.max(0, Number(selectedVariant?.stock) || 0);
    return Number.isFinite(Number(product.stock)) && Number(product.stock) > 0
      ? Number(product.stock)
      : 99;
  })();

  const canOrderCurrent = (() => {
    if (product.available === false) return false;
    if (isCustomMode) return canPersonalize;
    if (chosenInStockPhoto) return chosenInStockPhoto.stock > 0;
    if (hasVariants) return Boolean(selectedVariant) && !selectedVariantOut;
    return hasBaseStock || canMadeToOrder;
  })();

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

  const setFieldValue = (fieldId, value) => {
    setCustomValues((prev) => ({ ...prev, [fieldId]: value }));
    if (customErrors[fieldId]) {
      setCustomErrors((prev) => ({ ...prev, [fieldId]: '' }));
    }
  };

  const handleSelectVariant = (variant) => {
    setSelectedVariantId(variant.id);
    setSelectedQty(1);
    if (variant.image) {
      const idx = gallery.indexOf(variant.image);
      if (idx !== -1) setActivePhotoIndex(idx);
    }
  };

  const handleSelectInStockPhoto = (photoUrl) => {
    setOrderMode('in_stock');
    setSelectedInStockPhotoUrl(photoUrl);
    setSelectedQty(1);
    setCustomErrors({});
    if (photoUrl === '__base__') {
      setActivePhotoIndex(0);
    } else {
      const idx = gallery.indexOf(photoUrl);
      if (idx !== -1) setActivePhotoIndex(idx);
    }
  };

  const handleUsePhotoAsReference = (item) => {
    setOrderMode('custom');
    setReferencePhoto(item);
    if (item.label) {
      const targetField =
        customFields.find((f) => f.type === 'text' && /cuenta|color/i.test(f.label)) ||
        customFields.find((f) => f.type === 'text');
      if (targetField) {
        setFieldValue(targetField.id, item.label);
      }
    }
  };

  const handleConfirmAdd = () => {
    if (!canOrderCurrent) return;

    // Validar todos los campos obligatorios configurados para esta pieza
    if (isCustomMode) {
      const nextErrors = {};
      for (const field of customFields) {
        if (!field.required) continue;
        const val = customValues[field.id];
        if (field.type === 'checkbox') {
          if (!val) {
            nextErrors[field.id] = `Marca esta opción (${field.label}) para continuar.`;
          }
        } else if (!String(val || '').trim()) {
          nextErrors[field.id] =
            field.type === 'wrist_size'
              ? 'Por favor indica una medida aproximada de tu canilla para elaborarlo a tu talla.'
              : field.type === 'choice'
                ? `Selecciona una opción para "${field.label}".`
                : `Completa "${field.label}" para personalizar esta pieza.`;
        }
      }

      if (Object.keys(nextErrors).length > 0) {
        setCustomErrors(nextErrors);
        return;
      }
    }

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

    if (isCustomMode) {
      const filledFields = [];
      let beadColorVal = '';
      let wristSizeVal = '';

      for (const field of customFields) {
        const raw = customValues[field.id];
        if (field.type === 'checkbox') {
          if (raw) {
            filledFields.push({ label: field.label, value: 'Sí' });
          }
        } else {
          const textVal = String(raw || '').trim();
          if (textVal) {
            filledFields.push({ label: field.label, value: textVal });
            if (field.type === 'wrist_size') wristSizeVal = textVal;
            else if (!beadColorVal && /cuenta|color/i.test(field.label)) {
              beadColorVal = textVal;
            }
          }
        }
      }

      addOptions.customSelection = {
        mode: 'custom',
        madeToOrder: !hasBaseStock || Boolean(product.allowMadeToOrder),
        beadColor: beadColorVal,
        wristSize: wristSizeVal,
        fields: filledFields,
        referenceLabel: referencePhoto?.label || '',
        referenceImage: referencePhoto?.url || '',
        notes: customNotes.trim(),
      };
    } else if (chosenInStockPhoto) {
      addOptions.customSelection = {
        mode: 'in_stock_photo',
        madeToOrder: false,
        beadColor: '',
        wristSize: '',
        fields: [],
        referenceLabel: chosenInStockPhoto.label || 'Diseño en stock',
        referenceImage: chosenInStockPhoto.url,
        notes: '',
      };
    } else if (isMadeToOrderOnly) {
      addOptions.customSelection = {
        mode: 'custom',
        madeToOrder: true,
        beadColor: '',
        wristSize: '',
        fields: [],
        referenceLabel: '',
        referenceImage: '',
        notes: '',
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

  const addButtonLabel = isCustomMode
    ? `Agregar personalizado · ${formatCurrency(totalAddPrice)}`
    : chosenInStockPhoto
      ? `Pedir este diseño en stock · ${formatCurrency(totalAddPrice)}`
      : isMadeToOrderOnly
        ? `Agregar sobre pedido · ${formatCurrency(totalAddPrice)}`
        : `Agregar a mi pedido · ${formatCurrency(totalAddPrice)}`;

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="product-modal">
        <button
          type="button"
          className="product-modal__close"
          onClick={requestClose}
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
                      ? canMadeToOrder
                        ? ' (Sobre pedido)'
                        : ' (Agotado)'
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
                        } ${isOut && !canMadeToOrder ? 'variant-swatch--out' : ''}`}
                        onClick={() => handleSelectVariant(variant)}
                        aria-pressed={isPicked}
                      >
                        <div className="pouch-swatch__img-wrap">
                          <img
                            src={resolvePublicUrl(vImg)}
                            alt={variant.name}
                          />
                          {isOut ? (
                            <span className="variant-swatch__out-tag">
                              {canMadeToOrder ? 'Sobre pedido' : 'Agotado'}
                            </span>
                          ) : isPicked ? (
                            <span className="pouch-swatch__check" aria-hidden="true">
                              ✓
                            </span>
                          ) : null}
                        </div>
                        <span className="pouch-swatch__name">{variant.name}</span>
                        <span className="pouch-swatch__price">
                          {isOut && !canMadeToOrder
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

            {/* FLUJO DE PERSONALIZACIÓN DINÁMICA POR PIEZA Y DISEÑOS EN STOCK */}
            {canPersonalize && (
              <div className="product-modal__box product-modal__box--custom">
                <strong>
                  {canBuyInStock
                    ? '¿Cómo te gustaría pedirlo?'
                    : 'Pedido personalizado · Sobre pedido'}
                </strong>

                {canBuyInStock && (
                  <div className="custom-mode-tabs" role="tablist" aria-label="Modalidad de pedido">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!isCustomMode}
                      className={`custom-mode-tab ${
                        !isCustomMode ? 'custom-mode-tab--active' : ''
                      }`}
                      onClick={() => {
                        setOrderMode('in_stock');
                        setCustomErrors({});
                      }}
                    >
                      En stock (tal cual)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isCustomMode}
                      className={`custom-mode-tab ${
                        isCustomMode ? 'custom-mode-tab--active' : ''
                      }`}
                      onClick={() => {
                        setOrderMode('custom');
                        setCustomErrors({});
                      }}
                    >
                      Personalizar mi pieza
                    </button>
                  </div>
                )}

                {/* MODO 1: EN STOCK (TAL CUAL) */}
                {!isCustomMode && canBuyInStock && (
                  <div className="custom-mode-panel">
                    {inStockCustomPhotos.length > 0 ? (
                      <>
                        <p className="custom-gallery__hint">
                          Estos diseños están listos en stock para pedirlos así como están:
                        </p>
                        <div className="custom-stock-grid">
                          {hasBaseStock && (
                            <div
                              className={`custom-stock-card ${
                                selectedInStockPhotoUrl === '__base__'
                                  ? 'custom-stock-card--selected'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                className="custom-stock-card__select"
                                onClick={() => handleSelectInStockPhoto('__base__')}
                                aria-pressed={selectedInStockPhotoUrl === '__base__'}
                              >
                                <div className="custom-stock-card__img-wrap">
                                  <img
                                    src={resolvePublicUrl(getProductCoverImage(product))}
                                    alt="Diseño principal"
                                  />
                                  <span className="custom-stock-card__tag">En stock</span>
                                  {selectedInStockPhotoUrl === '__base__' && (
                                    <span className="pouch-swatch__check" aria-hidden="true">
                                      ✓
                                    </span>
                                  )}
                                </div>
                                <span className="custom-stock-card__name">
                                  Diseño principal
                                </span>
                                <span className="custom-stock-card__meta">
                                  {Number(product.stock) === 1
                                    ? 'Última pieza'
                                    : `${product.stock} disp.`}
                                </span>
                              </button>
                            </div>
                          )}

                          {inStockCustomPhotos.map((item, idx) => {
                            const isPicked = chosenInStockPhoto?.url === item.url;
                            return (
                              <div
                                key={`${item.url}-${idx}`}
                                className={`custom-stock-card ${
                                  isPicked ? 'custom-stock-card--selected' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  className="custom-stock-card__select"
                                  onClick={() => handleSelectInStockPhoto(item.url)}
                                  aria-pressed={isPicked}
                                >
                                  <div className="custom-stock-card__img-wrap">
                                    <img
                                      src={resolvePublicUrl(item.url)}
                                      alt={item.label || `Diseño en stock ${idx + 1}`}
                                    />
                                    <span className="custom-stock-card__tag">En stock</span>
                                    {isPicked && (
                                      <span className="pouch-swatch__check" aria-hidden="true">
                                        ✓
                                      </span>
                                    )}
                                  </div>
                                  <span className="custom-stock-card__name">
                                    {item.label || `Diseño ${idx + 1}`}
                                  </span>
                                  <span className="custom-stock-card__meta">
                                    {item.stock === 1
                                      ? 'Última pieza'
                                      : `${item.stock} disp.`}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className="custom-stock-card__zoom"
                                  onClick={() => setZoomedCustomImage(item)}
                                  aria-label={`Ampliar foto de ${item.label || `diseño ${idx + 1}`}`}
                                  title="Ver de cerca"
                                >
                                  Ampliar
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="custom-gallery__hint" style={{ margin: 0 }}>
                        Disponible para entrega inmediata tal como se muestra en las
                        fotografías. Si prefieres personalizar esta pieza, selecciona{' '}
                        <strong>Personalizar mi pieza</strong>.
                      </p>
                    )}
                  </div>
                )}

                {/* MODO 2: PERSONALIZAR MI PIEZA (CAMPOS CONFIGURADOS PARA ESTA PIEZA) */}
                {isCustomMode && (
                  <div className="custom-mode-panel">
                    {(!hasBaseStock || product.madeToOrderNote) && (
                      <div className="preorder-banner">
                        <strong>Sobre pedido</strong> ·{' '}
                        {product.madeToOrderNote ||
                          'Elaboramos esta pieza especialmente para ti con las opciones que elijas.'}
                      </div>
                    )}

                    {product.customizationOptions && (
                      <p className="custom-gallery__hint" style={{ margin: 0 }}>
                        {product.customizationOptions}
                      </p>
                    )}

                    {customizationImages.length > 0 && (
                      <div className="custom-gallery">
                        <p className="custom-gallery__hint">
                          Toca cualquier foto para ampliarla. Si alguna dice{' '}
                          <strong>En stock</strong>, también puedes pedirla tal cual:
                        </p>
                        <div className="custom-gallery__grid">
                          {customizationImages.map((item, idx) => (
                            <div
                              key={`${item.url}-${idx}`}
                              className={`custom-gallery__card ${
                                referencePhoto?.url === item.url
                                  ? 'custom-gallery__card--ref'
                                  : ''
                              }`}
                            >
                              <button
                                type="button"
                                className="custom-gallery__item"
                                onClick={() => setZoomedCustomImage(item)}
                              >
                                <div className="custom-stock-card__img-wrap">
                                  <img
                                    src={resolvePublicUrl(item.url)}
                                    alt={item.label || `Opción ${idx + 1}`}
                                  />
                                  {item.inStock && item.stock > 0 && (
                                    <span className="custom-stock-card__tag">
                                      En stock
                                    </span>
                                  )}
                                </div>
                                {item.label && <span>{item.label}</span>}
                              </button>

                              {item.inStock && item.stock > 0 ? (
                                <button
                                  type="button"
                                  className="custom-gallery__action custom-gallery__action--stock"
                                  onClick={() => handleSelectInStockPhoto(item.url)}
                                >
                                  Pedir tal cual
                                </button>
                              ) : item.label ? (
                                <button
                                  type="button"
                                  className="custom-gallery__action"
                                  onClick={() => handleUsePhotoAsReference(item)}
                                >
                                  Usar tono
                                </button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Render dinámico de los campos propios de esta pieza */}
                    {customFields.map((field) => {
                      const val = customValues[field.id] ?? '';
                      const err = customErrors[field.id];

                      if (field.type === 'wrist_size') {
                        return (
                          <div key={field.id} className="custom-field">
                            <label htmlFor={`cf-${field.id}`} className="custom-field__label">
                              {field.label}{' '}
                              {field.required && <span className="custom-field__req">*</span>}
                            </label>
                            <div className="wrist-presets" role="group" aria-label="Medidas aproximadas sugeridas">
                              {WRIST_SIZE_PRESETS.map((size) => (
                                <button
                                  key={size}
                                  type="button"
                                  className={`wrist-preset-chip ${
                                    String(val).trim().toLowerCase() === size.toLowerCase()
                                      ? 'wrist-preset-chip--active'
                                      : ''
                                  }`}
                                  onClick={() => setFieldValue(field.id, size)}
                                >
                                  {size}
                                </button>
                              ))}
                            </div>
                            <input
                              id={`cf-${field.id}`}
                              type="text"
                              className={`field__input ${err ? 'field__input--error' : ''}`}
                              placeholder={
                                field.placeholder ||
                                'O escribe tu medida aprox. (ej. 15.5 cm, muñeca delgada ~15 cm)'
                              }
                              value={val}
                              onChange={(e) => setFieldValue(field.id, e.target.value)}
                            />
                            <p className="custom-field__hint">
                              Mide tu muñeca con una cinta o listón y agrega aprox. 1 cm para
                              mayor comodidad.
                            </p>
                            {err && (
                              <p className="field__error" role="alert">
                                {err}
                              </p>
                            )}
                          </div>
                        );
                      }

                      if (field.type === 'choice') {
                        return (
                          <div key={field.id} className="custom-field">
                            <span className="custom-field__label">
                              {field.label}{' '}
                              {field.required && <span className="custom-field__req">*</span>}
                            </span>
                            <div className="wrist-presets" role="group" aria-label={field.label}>
                              {(field.options || []).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  className={`wrist-preset-chip ${
                                    val === opt ? 'wrist-preset-chip--active' : ''
                                  }`}
                                  onClick={() =>
                                    setFieldValue(field.id, val === opt && !field.required ? '' : opt)
                                  }
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                            {err && (
                              <p className="field__error" role="alert">
                                {err}
                              </p>
                            )}
                          </div>
                        );
                      }

                      if (field.type === 'checkbox') {
                        return (
                          <div key={field.id} className="custom-field">
                            <label className="pouch-addon-toggle">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) => setFieldValue(field.id, e.target.checked)}
                              />
                              <span>
                                {field.label}{' '}
                                {field.required && <span className="custom-field__req">*</span>}
                              </span>
                            </label>
                            {err && (
                              <p className="field__error" role="alert">
                                {err}
                              </p>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div key={field.id} className="custom-field">
                          <label htmlFor={`cf-${field.id}`} className="custom-field__label">
                            {field.label}{' '}
                            {field.required && <span className="custom-field__req">*</span>}
                          </label>
                          <input
                            id={`cf-${field.id}`}
                            type="text"
                            className={`field__input ${err ? 'field__input--error' : ''}`}
                            placeholder={field.placeholder || 'Escribe tu preferencia...'}
                            value={val}
                            onChange={(e) => setFieldValue(field.id, e.target.value)}
                          />
                          {err && (
                            <p className="field__error" role="alert">
                              {err}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    {/* Detalle extra opcional */}
                    <div className="custom-field">
                      <label htmlFor="custom-extra-notes" className="custom-field__label">
                        Otros detalles o nota para esta pieza (opcional)
                      </label>
                      <input
                        id="custom-extra-notes"
                        type="text"
                        className="field__input"
                        placeholder="Algún detalle especial o comentario adicional..."
                        value={customNotes}
                        onChange={(e) => setCustomNotes(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Aviso sobre pedido para productos NO personalizables con stock 0 */}
            {!canPersonalize && isMadeToOrderOnly && (
              <div className="preorder-banner">
                <strong>Sobre pedido</strong> ·{' '}
                {product.madeToOrderNote ||
                  'Esta pieza no está en stock inmediato, pero la elaboramos especialmente para ti al confirmar tu pedido.'}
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
                    {addButtonLabel}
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
            {zoomedCustomImage.inStock && zoomedCustomImage.stock > 0 && (
              <div style={{ marginTop: '10px', textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => {
                    handleSelectInStockPhoto(zoomedCustomImage.url);
                    setZoomedCustomImage(null);
                  }}
                >
                  Pedir este diseño tal cual (en stock)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmCloseOpen}
        eyebrow="Cambios pendientes"
        title="¿Salir sin agregar esta pieza?"
        message="Escribiste detalles de personalización que aún no se han agregado a tu pedido. Si sales ahora, se perderán."
        confirmLabel="Salir sin agregar"
        cancelLabel="Seguir personalizando"
        onCancel={() => setConfirmCloseOpen(false)}
        onConfirm={() => {
          setConfirmCloseOpen(false);
          onClose();
        }}
      />
    </div>
  );
}
