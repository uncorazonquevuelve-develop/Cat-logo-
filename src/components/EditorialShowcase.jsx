import { resolvePublicUrl } from '../config/assets';
import { getProductCoverImage } from '../config/pouchHelper';

/**
 * Bloques editoriales personalizables desde el Panel Privado (Tríptico + Banner):
 * - Si la dueña configuró imágenes o productos específicos en `showcase`, se usan esos.
 * - Si algún espacio quedó en "Automático", toma como respaldo los productos con foto.
 */
export function EditorialShowcase({
  products = [],
  showcase = null,
  onInspectProduct,
  onExploreCatalog,
}) {
  const productsWithPhotos = products.filter((p) => Boolean(getProductCoverImage(p)));
  const customTriptych = Array.isArray(showcase?.triptych) ? showcase.triptych : [];
  const positions = ['left', 'center', 'right'];

  const displayFeatured = [0, 1, 2]
    .map((idx) => {
      const slot = customTriptych[idx] || {};
      const linkedProduct = slot.productId
        ? products.find((p) => p.id === slot.productId) || null
        : null;
      const fallbackProduct = productsWithPhotos[idx] || null;
      const effectiveProduct = linkedProduct || (!slot.image ? fallbackProduct : null);
      const image =
        slot.image ||
        (effectiveProduct ? getProductCoverImage(effectiveProduct) : '');
      const caption = slot.caption || effectiveProduct?.name || '';

      if (!image) return null;
      return {
        key: `${idx}-${effectiveProduct?.id || image}`,
        image,
        caption,
        product: effectiveProduct,
      };
    })
    .filter(Boolean);

  const bannerLeft =
    showcase?.bannerLeftImage ||
    getProductCoverImage(productsWithPhotos[3] || productsWithPhotos[0]);
  const bannerRight =
    showcase?.bannerRightImage ||
    getProductCoverImage(
      productsWithPhotos[4] || productsWithPhotos[1] || productsWithPhotos[0]
    );
  const bannerTitle = showcase?.bannerTitle || 'Colección de Fe';

  if (displayFeatured.length === 0 && !bannerLeft && !bannerRight) return null;

  return (
    <>
      {displayFeatured.length >= 3 && (
        <section className="triptych-section" aria-label="Selección destacada">
          <div className="container">
            <div className="triptych-grid">
              {displayFeatured.map((entry, index) => (
                <button
                  key={entry.key}
                  type="button"
                  className={`triptych-card triptych-card--${positions[index]}`}
                  onClick={() =>
                    entry.product
                      ? onInspectProduct(entry.product)
                      : onExploreCatalog()
                  }
                  aria-label={
                    entry.caption
                      ? `Ver detalle de ${entry.caption}`
                      : 'Explorar colección'
                  }
                >
                  <div className="triptych-card__frame">
                    <img
                      src={resolvePublicUrl(entry.image)}
                      alt={entry.caption || 'Detalle artesanal UCQV'}
                      className="triptych-card__img"
                    />
                  </div>
                  {entry.caption && (
                    <span className="triptych-card__caption">{entry.caption}</span>
                  )}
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
        <section className="feature-banner-section" aria-label={bannerTitle}>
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
                <h2 className="feature-banner__title">{bannerTitle}</h2>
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
