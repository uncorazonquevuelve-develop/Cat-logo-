import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { BrandWave } from './BrandWave';

/**
 * Sección editorial "Nosotros" explicando la esencia e historia de
 * Un corazón que vuelve (UCQV). Todo el contenido puede editarse desde
 * el panel privado o desde `src/config/brand.js`.
 */
export function AboutSection({ about, onExploreCatalog }) {
  const paragraphs = Array.isArray(about.paragraphs)
    ? about.paragraphs.filter(Boolean)
    : [];
  const hasImage = Boolean(about?.image);

  return (
    <section
      id="nosotros"
      className="about-section"
      aria-labelledby="about-heading"
    >
      <div className="container">
        <div className="about-grid">
          <div className="about-media">
            <div className={`about-media__frame ${!hasImage ? 'media-placeholder' : ''}`}>
              {hasImage ? (
                <img
                  src={resolvePublicUrl(about.image)}
                  alt={about.imageAlt || about.title}
                  className="about-media__img"
                  loading="lazy"
                />
              ) : (
                <img
                  src={resolvePublicUrl(BRAND_CONFIG.logo.monogramDark)}
                  alt={BRAND_CONFIG.logo.alt}
                  className="media-placeholder__mark"
                />
              )}
            </div>
            {about.quote && (
              <p className="about-media__quote">“{about.quote}”</p>
            )}
          </div>

          <div className="about-content">
            <p className="about-content__eyebrow">{about.eyebrow}</p>
            <h2 id="about-heading" className="about-content__title">
              {about.title}
            </h2>
            <BrandWave width={96} className="about-content__wave" />

            {about.lead && <p className="about-content__lead">{about.lead}</p>}

            <div className="about-content__story">
              {paragraphs.map((text, idx) => (
                <p key={idx}>{text}</p>
              ))}
            </div>

            {Array.isArray(about.pillars) && about.pillars.length > 0 && (
              <div className="about-pillars">
                {about.pillars.map((pillar, idx) => (
                  <div key={idx} className="about-pillar">
                    <h3 className="about-pillar__title">{pillar.title}</h3>
                    <p className="about-pillar__text">{pillar.text}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="about-content__cta">
              <button
                type="button"
                className="btn btn--outline"
                onClick={onExploreCatalog}
              >
                Descubrir el catálogo
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
