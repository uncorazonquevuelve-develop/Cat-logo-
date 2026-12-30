import { resolvePublicUrl } from '../config/assets';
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
  const isAvailable = product.available;
  const availabilityText =
    product.availabilityLabel || (isAvailable ? 'Disponible' : 'Agotado');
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

  return (
    <article className={`product-card product-card--shape-${shape}`}>
      <button
        type="button"
        className="product-card__media"
        onClick={() => onInspect(product)}
        aria-label={`Ver detalle de ${product.name}`}
      >
        <img
          src={resolvePublicUrl(coverImage)}
          alt={product.name}
          className="product-card__image"
          loading="lazy"
        />
        <div className="product-card__badges">
          <span
            className={`status-badge ${
              isAvailable ? 'status-badge--available' : 'status-badge--unavailable'
            }`}
          >
            {availabilityText}
          </span>
          <div className="product-card__badge-right">
            {gallery.length > 1 && (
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
          <span className="product-card__price">
            {formatCurrency(product.price)}
          </span>
        </div>

        <p className="product-card__code">{product.code}</p>

        <p className="product-card__desc">{product.description}</p>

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
          ) : needsPouchSelection ? (
            <button
              type="button"
              className="btn btn--outline btn--full"
              onClick={() => onInspect(product)}
            >
              {quantityInOrder > 0
                ? `En tu pedido (${quantityInOrder}) · Elegir tono`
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
