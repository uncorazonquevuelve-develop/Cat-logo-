import { resolvePublicUrl } from '../config/assets';
import { PRODUCTS as DEFAULT_PRODUCTS } from '../data/products';

/**
 * Bloques editoriales inspirados en la estética arquitectónica de la referencia:
 * 1. Tríptico de 3 piezas destacadas con esquinas orgánicas asimétricas.
 * 2. Banner dividido de colección con curva superior derecha pronunciada.
 */
export function EditorialShowcase({
  products = DEFAULT_PRODUCTS,
  onInspectProduct,
  onExploreCatalog,
}) {
  const featuredIds = ['ros-001', 'ros-002', 'det-001'];
  const featuredProducts = featuredIds
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean);

  const displayFeatured =
    featuredProducts.length >= 3 ? featuredProducts : products.slice(0, 3);

  const positions = ['left', 'center', 'right'];

  const bannerLeft =
    products.find((p) => p.id === 'can-001')?.image ||
    displayFeatured[0]?.image ||
    '/assets/products/rosario-canilla-arena.jpg';
  const bannerRight =
    products.find((p) => p.id === 'den-002')?.image ||
    displayFeatured[1]?.image ||
    '/assets/products/denario-marfil.jpg';

  return (
    <>
      <section className="triptych-section" aria-label="Selección destacada">
        <div className="container">
          <div className="triptych-grid">
            {displayFeatured.map((product, index) => (
              <button
                key={product.id}
                type="button"
                className={`triptych-card triptych-card--${positions[index]}`}
                onClick={() => onInspectProduct(product)}
                aria-label={`Ver detalle de ${product.name}`}
              >
                <div className="triptych-card__frame">
                  <img
                    src={resolvePublicUrl(product.image)}
                    alt={product.name}
                    className="triptych-card__img"
                  />
                </div>
                <span className="triptych-card__caption">{product.name}</span>
              </button>
            ))}
          </div>

          <div className="triptych-footer">
            <button
              type="button"
              className="btn btn--outline"
              onClick={onExploreCatalog}
            >
              Descubrir más
            </button>
          </div>
        </div>
      </section>

      <section className="feature-banner-section" aria-label="Colección de fe">
        <div className="container">
          <div className="feature-banner">
            <div className="feature-banner__panel">
              <img
                src={resolvePublicUrl(bannerLeft)}
                alt="Detalle artesanal de la colección Un corazón que vuelve"
                className="feature-banner__img"
              />
            </div>
            <div className="feature-banner__panel">
              <img
                src={resolvePublicUrl(bannerRight)}
                alt="Denario artesanal sobre lino crema"
                className="feature-banner__img"
              />
            </div>

            <div className="feature-banner__scrim" aria-hidden="true" />

            <div className="feature-banner__overlay">
              <p className="feature-banner__eyebrow">Un corazón que vuelve</p>
              <h2 className="feature-banner__title">Colección de Fe</h2>
              <button
                type="button"
                className="btn btn--outline-light"
                onClick={onExploreCatalog}
              >
                Ver colección
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
