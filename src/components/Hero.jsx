import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';

export function Hero({ hero = BRAND_CONFIG.hero, loading = false, onExploreCatalog }) {
  const hasImage = Boolean(hero?.image);

  return (
    <section id="inicio" className="hero-editorial">
      <div className="container hero-editorial__layout">
        {/* Columna izquierda editorial: texto sereno arriba + botón fino abajo */}
        <div className="hero-editorial__aside">
          <p className="hero-editorial__blurb">
            {hero.subtitle}{' '}
            Piezas elegidas con calma, sencillez e intención para acompañar lo cotidiano.
          </p>

          <div className="hero-editorial__cta-group">
            <p className="hero-editorial__lead">{hero.lead}</p>
            <button
              type="button"
              className="btn btn--outline"
              onClick={onExploreCatalog}
            >
              {hero.primaryCta}
            </button>
          </div>
        </div>

        {/* Escenario central-derecho: arco fotográfico + título editorial superpuesto */}
        <div className="hero-editorial__stage">
          <div className={`hero-arch ${!hasImage ? 'media-placeholder' : ''} ${loading && !hasImage ? 'media-placeholder--loading' : ''}`}>
            {hasImage ? (
              <img
                src={resolvePublicUrl(hero.image)}
                alt={hero.imageAlt}
                className="hero-arch__img"
              />
            ) : (
              <img
                src={resolvePublicUrl(BRAND_CONFIG.logo.monogramDark)}
                alt={BRAND_CONFIG.logo.alt}
                className="media-placeholder__mark"
              />
            )}
          </div>

          <div className="hero-editorial__title-block">
            <span className="hero-editorial__logo-tag">
              {BRAND_CONFIG.shortName} · Catálogo digital
            </span>
            <h1 className="hero-editorial__title">
              Un corazón
              <span className="hero-editorial__title-line">que vuelve</span>
            </h1>
            <p className="hero-editorial__whisper">
              “{hero.quietPhrase || BRAND_CONFIG.quietPhrase}”
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
