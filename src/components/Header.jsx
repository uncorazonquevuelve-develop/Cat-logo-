import { useEffect, useState } from 'react';
import { resolvePublicUrl } from '../config/assets';
import { BRAND_CONFIG } from '../config/brand';

const SECTION_IDS = ['inicio', 'nosotros', 'como-pedir', 'catalogo'];

export function Header({
  itemCount,
  isOrderOpen,
  isTrackerOpen,
  onOpenOrder,
  onOpenTracker,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('inicio');

  useEffect(() => {
    let rafId = null;

    const updateActiveSection = () => {
      rafId = null;
      const scrollPosition = window.scrollY;
      const viewportHeight = window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;

      // Si estamos al final de la página, resaltar catálogo
      if (scrollPosition + viewportHeight >= docHeight - 60) {
        setActiveSection('catalogo');
        return;
      }

      // Umbral justo debajo del header sticky para detectar la sección actual
      const triggerLine = 150;
      let current = 'inicio';

      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= triggerLine) {
          current = id;
        }
      }

      setActiveSection(current);
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateActiveSection);
    };

    updateActiveSection();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const currentNavKey = isOrderOpen
    ? 'mi-pedido'
    : isTrackerOpen
      ? 'seguimiento'
      : activeSection;

  const handleNavClick = (sectionId) => {
    setMenuOpen(false);
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenOrder = () => {
    setMenuOpen(false);
    onOpenOrder();
  };

  const handleOpenTracker = () => {
    setMenuOpen(false);
    onOpenTracker();
  };

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <div className="header-left">
          <a
            href="#inicio"
            className="brand-link"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('inicio');
            }}
            aria-label={`${BRAND_CONFIG.name} — Ir al inicio`}
          >
            <img
              src={resolvePublicUrl(BRAND_CONFIG.logo.monogramDark)}
              alt={BRAND_CONFIG.logo.alt}
              className="brand-link__monogram"
            />
            <span className="brand-link__text">
              <span className="brand-link__name">{BRAND_CONFIG.name}</span>
              <span className="brand-link__sub">{BRAND_CONFIG.shortName}</span>
            </span>
          </a>

          <nav className="desktop-nav" aria-label="Navegación principal">
            <button
              type="button"
              className={`desktop-nav__link ${
                currentNavKey === 'inicio' ? 'desktop-nav__link--active' : ''
              }`}
              aria-current={currentNavKey === 'inicio' ? 'page' : undefined}
              onClick={() => handleNavClick('inicio')}
            >
              Inicio
            </button>
            <button
              type="button"
              className={`desktop-nav__link ${
                currentNavKey === 'nosotros' ? 'desktop-nav__link--active' : ''
              }`}
              aria-current={currentNavKey === 'nosotros' ? 'page' : undefined}
              onClick={() => handleNavClick('nosotros')}
            >
              Nosotros
            </button>
            <button
              type="button"
              className={`desktop-nav__link ${
                currentNavKey === 'como-pedir' ? 'desktop-nav__link--active' : ''
              }`}
              aria-current={currentNavKey === 'como-pedir' ? 'page' : undefined}
              onClick={() => handleNavClick('como-pedir')}
            >
              Cómo pedir
            </button>
            <button
              type="button"
              className={`desktop-nav__link ${
                currentNavKey === 'catalogo' ? 'desktop-nav__link--active' : ''
              }`}
              aria-current={currentNavKey === 'catalogo' ? 'page' : undefined}
              onClick={() => handleNavClick('catalogo')}
            >
              Catálogo
            </button>
            <button
              type="button"
              className={`desktop-nav__link ${
                currentNavKey === 'seguimiento' ? 'desktop-nav__link--active' : ''
              }`}
              aria-current={currentNavKey === 'seguimiento' ? 'page' : undefined}
              onClick={handleOpenTracker}
            >
              Seguimiento
            </button>
            <button
              type="button"
              className={`desktop-nav__link ${
                currentNavKey === 'mi-pedido' ? 'desktop-nav__link--active' : ''
              }`}
              aria-current={currentNavKey === 'mi-pedido' ? 'page' : undefined}
              onClick={handleOpenOrder}
            >
              {BRAND_CONFIG.order.navLabel}
            </button>
          </nav>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`order-pill ${itemCount > 0 ? 'order-pill--has-items' : ''}`}
            onClick={handleOpenOrder}
            aria-label={
              itemCount > 0
                ? `Abrir mi pedido, ${itemCount} productos seleccionados`
                : 'Abrir mi pedido'
            }
          >
            {itemCount > 0 && <span className="order-pill__dot" aria-hidden="true" />}
            <span>{BRAND_CONFIG.order.navLabel}</span>
            {itemCount > 0 && (
              <span className="order-pill__count">· {itemCount}</span>
            )}
          </button>

          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M6 6L18 18M18 6L6 18" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M4 7H20M4 12H20M4 17H20" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="mobile-nav" aria-label="Navegación móvil">
          <div className="mobile-nav__list">
            <button
              type="button"
              className={`mobile-nav__item ${
                currentNavKey === 'inicio' ? 'mobile-nav__item--active' : ''
              }`}
              onClick={() => handleNavClick('inicio')}
            >
              <span>Inicio</span>
            </button>
            <button
              type="button"
              className={`mobile-nav__item ${
                currentNavKey === 'nosotros' ? 'mobile-nav__item--active' : ''
              }`}
              onClick={() => handleNavClick('nosotros')}
            >
              <span>Nosotros</span>
            </button>
            <button
              type="button"
              className={`mobile-nav__item ${
                currentNavKey === 'como-pedir' ? 'mobile-nav__item--active' : ''
              }`}
              onClick={() => handleNavClick('como-pedir')}
            >
              <span>Cómo pedir</span>
            </button>
            <button
              type="button"
              className={`mobile-nav__item ${
                currentNavKey === 'catalogo' ? 'mobile-nav__item--active' : ''
              }`}
              onClick={() => handleNavClick('catalogo')}
            >
              <span>Catálogo</span>
            </button>
            <button
              type="button"
              className={`mobile-nav__item ${
                currentNavKey === 'seguimiento' ? 'mobile-nav__item--active' : ''
              }`}
              onClick={handleOpenTracker}
            >
              <span>Seguir mi pedido</span>
            </button>
            <button
              type="button"
              className={`mobile-nav__item ${
                currentNavKey === 'mi-pedido' ? 'mobile-nav__item--active' : ''
              }`}
              onClick={handleOpenOrder}
            >
              <span>{BRAND_CONFIG.order.navLabel}</span>
              {itemCount > 0 && <span>· {itemCount}</span>}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
