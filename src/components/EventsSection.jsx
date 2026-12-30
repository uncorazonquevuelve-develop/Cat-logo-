import { useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { CONTACT_CONFIG } from '../config/contact';
import { BrandWave } from './BrandWave';

/**
 * Apartado editorial "Eventos" para recuerdos católicos y pedidos especiales
 * (bautizos, primeras comuniones, confirmaciones, bodas, etc.).
 * Todo su contenido y foto son editables desde el panel privado de UCQV.
 */
export function EventsSection({ events, onExploreCatalog }) {
  const [copiedMsg, setCopiedMsg] = useState(false);

  const occasions = Array.isArray(events.occasions)
    ? events.occasions.filter(Boolean)
    : [];

  const handleQuoteOnInstagram = async () => {
    const template =
      'Hola 🤍 Me gustaría cotizar detalles/recuerdos de Un corazón que vuelve para un evento especial. Fecha aproximada: ___ · Tipo de evento: ___ · Cantidad aproximada de piezas: ___';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(template);
        setCopiedMsg(true);
        window.setTimeout(() => setCopiedMsg(false), 4500);
      }
    } catch {
      // Ignorar si el navegador bloquea el portapapeles
    }
  };

  return (
    <section
      id="eventos"
      className="events-section"
      aria-labelledby="events-heading"
    >
      <div className="container">
        <div className="events-grid">
          <div className="events-content">
            <p className="about-content__eyebrow">
              {events.eyebrow || 'Recuerdos con sentido'}
            </p>
            <h2 id="events-heading" className="about-content__title">
              {events.title || 'Eventos'}
            </h2>
            <BrandWave width={96} className="about-content__wave" />

            {events.lead && <p className="about-content__lead">{events.lead}</p>}

            {events.description && (
              <p className="events-content__desc">{events.description}</p>
            )}

            {occasions.length > 0 && (
              <ul className="events-occasions" aria-label="Tipos de eventos">
                {occasions.map((item, idx) => (
                  <li key={`${item}-${idx}`} className="events-occasion-pill">
                    {item}
                  </li>
                ))}
              </ul>
            )}

            {events.note && (
              <p className="events-content__note">{events.note}</p>
            )}

            <div className="events-actions">
              <a
                href={CONTACT_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--primary"
                onClick={handleQuoteOnInstagram}
              >
                Cotizar mi evento por Instagram
              </a>
              <button
                type="button"
                className="btn btn--outline"
                onClick={onExploreCatalog}
              >
                Ver catálogo
              </button>
            </div>

            {copiedMsg && (
              <p className="copy-feedback" style={{ textAlign: 'left', marginTop: '10px' }} role="status">
                Copiamos un mensaje guía para que solo lo pegues en nuestro DM ({CONTACT_CONFIG.instagramHandle}).
              </p>
            )}
          </div>

          <div className="events-media">
            <div className="events-media__frame">
              <img
                src={resolvePublicUrl(events.image)}
                alt={events.imageAlt || events.title}
                className="events-media__img"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
