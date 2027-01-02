import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { getProductCoverImage } from '../config/pouchHelper';
import { formatCurrency } from '../services/orderService';

const EDITORIAL_SHAPES = [
  'square',
  'arch',
  'curve-tl',
  'curve-tl',
  'curve-bl',
  'curve-tr',
];

export function ProductCard({
  product,
  index = 0,
  quantityInOrder,
  hasPouchOptions = false,
  isSelfPouch = false,
  onAdd,
  onUpdateQuantity,
  onInspect,
}) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const hasVariants = variants.length > 0;
  const availableVariants = variants.filter(
    (v) => v.available !== false && (Number(v.stock) || 0) > 0
  );
  const soldOutVariantsCount = variants.length - availableVariants.length;

  const customImages = Array.isArray(product.customizationImages)
    ? product.customizationImages
    : [];
  const inStockCustomPhotos = product.customizable
    ? customImages.filter((c) => c && c.inStock && (Number(c.stock) || 0) > 0)
    : [];

  const hasBaseStock = hasVariants
    ? availableVariants.length > 0
    : (Number(product.stock) || 0) > 0;
  const hasImmediateStock = hasBaseStock || inStockCustomPhotos.length > 0;
  const canMadeToOrder =
    Boolean(product.allowMadeToOrder) && product.available !== false;
  const isAvailable =
    product.available !== false && (hasImmediateStock || canMadeToOrder);
  const isMadeToOrderOnly = isAvailable && !hasImmediateStock && canMadeToOrder;

  const availabilityText = !isAvailable
    ? 'Agotado'
    : isMadeToOrderOnly
      ? product.availabilityLabel &&
        product.availabilityLabel.toLowerCase() !== 'disponible'
        ? product.availabilityLabel
        : 'Sobre pedido'
      : hasVariants && soldOutVariantsCount > 0
        ? `${availableVariants.length} disp. · ${soldOutVariantsCount} agotado`
        : product.availabilityLabel || 'Disponible';

  const shape = EDITORIAL_SHAPES[index % EDITORIAL_SHAPES.length];

  const gallery =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : product.image
        ? [product.image]
        : [];
  const coverImage = getProductCoverImage(product);
  const needsPouchSelection =
    Boolean(product.includesPouch) && !isSelfPouch && hasPouchOptions;
  const needsCustomModal =
    Boolean(product.customizable) || Boolean(product.allowMadeToOrder);
  const mustOpenModalToSelect =
    hasVariants || needsPouchSelection || needsCustomModal;

  const variantPrices = hasVariants
    ? variants.map((v) => Number(v.price) || Number(product.price) || 0)
    : [];
  const minPrice = hasVariants ? Math.min(...variantPrices) : product.price;
  const maxPrice = hasVariants ? Math.max(...variantPrices) : product.price;
  const priceDisplay =
    hasVariants && minPrice !== maxPrice
      ? `Desde ${formatCurrency(minPrice)}`
      : formatCurrency(minPrice);

  return (
    <article
      className={`product-card product-card--shape-${shape}${
        !isAvailable ? ' product-card--sold-out' : ''
      }`}
    >
      <button
        type="button"
        className="product-card__media"
        onClick={() => onInspect(product)}
        aria-label={`Ver detalle de ${product.name}`}
      >
        {coverImage ? (
          <img
            src={resolvePublicUrl(coverImage)}
            alt={product.name}
            className="product-card__image"
            loading="lazy"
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
        {!isAvailable && (
          <span className="sold-out-ribbon" aria-hidden="true">
            Agotado
          </span>
        )}
        <div className="product-card__badges">
          <span
            className={`status-badge ${
              !isAvailable
                ? 'status-badge--unavailable'
                : isMadeToOrderOnly
                  ? 'status-badge--preorder'
                  : 'status-badge--available'
            }`}
          >
            {availabilityText}
          </span>
          <div className="product-card__badge-right">
            {hasVariants && (
              <span className="photo-count-badge">
                {variants.length} modelos
              </span>
            )}
            {!hasVariants && gallery.length > 1 && (
              <span className="photo-count-badge">{gallery.length} fotos</span>
            )}
            {product.customizable && (
              <span className="custom-badge">Personalizable</span>
            )}
          </div>
        </div>
      </button>

      <div className="product-card__body">
        <div className="product-card__top">
          <button
            type="button"
            className="product-card__title-btn"
            onClick={() => onInspect(product)}
          >
            <h3 className="product-card__title">{product.name}</h3>
          </button>
          <span className="product-card__price">{priceDisplay}</span>
        </div>

        <p className="product-card__desc">{product.description}</p>

        {hasVariants && (
          <div className="product-card__variants-pills">
            {variants.map((v) => {
              const vOut = v.available === false || (Number(v.stock) || 0) === 0;
              return (
                <span
                  key={v.id || v.name}
                  className={`variant-mini-pill ${vOut ? 'variant-mini-pill--out' : ''}`}
                >
                  {v.name}
                  {vOut ? ' · Agotado' : ''}
                </span>
              );
            })}
          </div>
        )}

        {product.includesPouch && !isSelfPouch && (
          <p className="product-card__pouch-note">
            <span className="product-card__pouch-dot" aria-hidden="true" />
            <span>Incluye bolsita tipo monedero</span>
          </p>
        )}

        <div className="product-card__footer">
          {!isAvailable ? (
            <button type="button" className="btn btn--soft btn--full" disabled>
              Temporalmente agotado
            </button>
          ) : mustOpenModalToSelect ? (
            <button
              type="button"
              className="btn btn--outline btn--full"
              onClick={() => onInspect(product)}
            >
              {quantityInOrder > 0
                ? `En tu pedido (${quantityInOrder}) · Elegir otro`
                : isMadeToOrderOnly
                  ? product.customizable
                    ? 'Personalizar sobre pedido'
                    : 'Pedir sobre pedido'
                  : product.customizable
                    ? 'Elegir o personalizar'
                    : hasVariants
                      ? 'Elegir modelo y agregar'
                      : 'Elegir monedero y agregar'}
            </button>
          ) : quantityInOrder > 0 ? (
            <div className="product-card__in-note">
              <span className="product-card__in-note-label">En tu pedido</span>
              <div className="qty-control qty-control--compact">
                <button
                  type="button"
                  className="qty-control__btn"
                  onClick={() => onUpdateQuantity(product.id, quantityInOrder - 1)}
                  aria-label={`Disminuir cantidad de ${product.name}`}
                >
                  −
                </button>
                <span className="qty-control__value" aria-live="polite">
                  {quantityInOrder}
                </span>
                <button
                  type="button"
                  className="qty-control__btn"
                  onClick={() => onUpdateQuantity(product.id, quantityInOrder + 1)}
                  aria-label={`Aumentar cantidad de ${product.name}`}
                >
                  +
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn--outline btn--full"
              onClick={() => onAdd(product, 1)}
            >
              Agregar a mi pedido
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
