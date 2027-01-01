import { resolvePublicUrl } from '../config/assets';
import { getProductCoverImage } from '../config/pouchHelper';

/**
 * Bloques editoriales dinámicos que muestran exclusivamente fotografías reales
 * de los productos activos del catálogo (sin imágenes de prueba predefinidas).
 */
export function EditorialShowcase({
  products = [],
  onInspectProduct,
  onExploreCatalog,
}) {
  const productsWithPhotos = products.filter((p) => Boolean(getProductCoverImage(p)));
  if (productsWithPhotos.length === 0) return null;

  const displayFeatured = productsWithPhotos.slice(0, 3);
  const positions = ['left', 'center', 'right'];

  const bannerLeft = getProductCoverImage(
    productsWithPhotos[3] || productsWithPhotos[0]
  );
  const bannerRight = getProductCoverImage(
    productsWithPhotos[4] || productsWithPhotos[1] || productsWithPhotos[0]
  );

  return (
    <>
      {displayFeatured.length >= 3 && (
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
                      src={resolvePublicUrl(getProductCoverImage(product))}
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
      )}

      {bannerLeft && bannerRight && (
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
                  alt="Pieza artesanal de Un corazón que vuelve"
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
      )}
    </>
  );
}
