import { resolvePublicUrl } from '../config/assets';
import { CONTACT_CONFIG } from '../config/contact';
import { formatRequestedDate } from '../services/orderService';
import { BrandWave } from './BrandWave';

/**
 * Apartado "Eventos" para los próximos eventos presenciales, bazares o
 * encuentros de Un corazón que vuelve (UCQV).
 * - Si aún no hay eventos publicados en el panel privado, muestra una vista
 *   editorial serena de "Próximamente".
 * - En cuanto se agreguen eventos desde el back privado, aparecen aquí con su
 *   fecha, horario, lugar, descripción y fotografía.
 */
export function EventsSection({ events, upcomingEvents = [] }) {
  const visibleEvents = Array.isArray(upcomingEvents)
    ? upcomingEvents.filter((ev) => ev && ev.visible !== false && ev.title)
    : [];

  const rawEyebrow = events?.eyebrow || '';
  const safeEyebrow =
    !rawEyebrow ||
    /bazar|encuentro|recuerdo/i.test(rawEyebrow)
      ? 'Eventos presenciales'
      : rawEyebrow;

  const rawComingText = events?.comingSoonText || '';
  const safeComingText =
    !rawComingText || /bazar|encuentro/i.test(rawComingText)
      ? 'Muy pronto compartiremos aquí las fechas de nuestros próximos eventos presenciales de Un corazón que vuelve.'
      : rawComingText;

  return (
    <section
      id="eventos"
      className="events-section"
      aria-labelledby="events-heading"
    >
      <div className="container">
        <div className="events-header">
          <p className="about-content__eyebrow">{safeEyebrow}</p>
          <h2 id="events-heading" className="about-content__title">
            {events?.title || 'Eventos'}
          </h2>
          <BrandWave width={96} />
        </div>

        {visibleEvents.length === 0 ? (
          <div className="events-coming-soon">
            <span className="events-coming-soon__tag">
              {events?.comingSoonTitle || 'Próximamente'}
            </span>
            <p className="events-coming-soon__text">{safeComingText}</p>
            <a
              href={CONTACT_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--outline"
            >
              {events?.comingSoonCta ||
                `Síguenos en Instagram (${CONTACT_CONFIG.instagramHandle})`}
            </a>
          </div>
        ) : (
          <div className="events-cards-grid">
            {visibleEvents.map((ev) => (
              <article key={ev.id} className="event-card">
                {ev.image && (
                  <div className="event-card__media">
                    <img
                      src={resolvePublicUrl(ev.image)}
                      alt={ev.title}
                      className="event-card__img"
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="event-card__body">
                  <div className="event-card__meta">
                    {ev.date && (
                      <span className="event-card__date">
                        {formatRequestedDate(ev.date)}
                      </span>
                    )}
                    {ev.badge && (
                      <span className="event-card__badge">{ev.badge}</span>
                    )}
                  </div>
                  <h3 className="event-card__title">{ev.title}</h3>
                  {(ev.time || ev.location) && (
                    <p className="event-card__details">
                      {ev.time ? `${ev.time}` : ''}
                      {ev.time && ev.location ? ' · ' : ''}
                      {ev.location ? ev.location : ''}
                    </p>
                  )}
                  {ev.description && (
                    <p className="event-card__desc">{ev.description}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
