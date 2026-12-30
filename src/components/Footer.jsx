import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';
import { CONTACT_CONFIG } from '../config/contact';
import { buildWhatsAppContactUrl } from '../services/shareService';

export function Footer({ onOpenOrder, onOpenTracker }) {
  const whatsappContactUrl = buildWhatsAppContactUrl();

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          {/* Columna 1: Marca y redes */}
          <div className="site-footer__brand">
            <img
              src={resolvePublicUrl(BRAND_CONFIG.logo.fullLight)}
              alt={BRAND_CONFIG.logo.alt}
              className="site-footer__logo"
            />
            <p className="site-footer__name">{BRAND_CONFIG.name}</p>
            <p className="site-footer__tagline">{BRAND_CONFIG.tagline}</p>

            <div className="site-footer__social">
              <a
                href={CONTACT_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="site-footer__social-link"
              >
                Instagram · {CONTACT_CONFIG.instagramHandle}
              </a>
              {CONTACT_CONFIG.enableWhatsApp && (
                <a
                  href={whatsappContactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="site-footer__social-link"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          {/* Columna 2: Navegación editorial */}
          <div className="site-footer__nav-col">
            <p className="site-footer__col-label">Explorar</p>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={() => scrollToSection('inicio')}
            >
              Inicio
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={() => scrollToSection('nosotros')}
            >
              Nosotros
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={() => scrollToSection('eventos')}
            >
              Eventos
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={() => scrollToSection('catalogo')}
            >
              Catálogo
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={() => scrollToSection('pedidos-especiales')}
            >
              Pedidos especiales
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={() => scrollToSection('como-pedir')}
            >
              Cómo pedir
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={onOpenTracker}
            >
              Seguir mi pedido
            </button>
            <button
              type="button"
              className="site-footer__nav-link"
              onClick={onOpenOrder}
            >
              {BRAND_CONFIG.order.navLabel}
            </button>
          </div>

          {/* Columna 3: Atención personalizada */}
          <div className="site-footer__info-col">
            <p className="site-footer__col-label">Pedidos personales</p>
            <p className="site-footer__note">
              {BRAND_CONFIG.footer.confirmationNote}
            </p>
            <p className="site-footer__note" style={{ opacity: 0.72 }}>
              {CONTACT_CONFIG.enableWhatsApp
                ? `Atención cercana por WhatsApp e Instagram DM (${CONTACT_CONFIG.instagramHandle}).`
                : `Atención cercana por mensaje directo en Instagram (${CONTACT_CONFIG.instagramHandle}).`}
            </p>
          </div>
        </div>

        <p className="site-footer__bottom">
          {BRAND_CONFIG.shortName} · {BRAND_CONFIG.quietPhrase}
        </p>
      </div>
    </footer>
  );
}
