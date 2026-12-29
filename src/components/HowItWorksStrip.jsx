import { BRAND_CONFIG } from '../config/brand';

export function HowItWorksStrip() {
  return (
    <section
      id="como-pedir"
      className="leaf-band-section"
      aria-label="Cómo hacer un pedido"
    >
      <div className="container">
        <div className="leaf-card">
          <h2 className="leaf-card__title">Cómo hacer tu pedido</h2>
          <p className="leaf-card__subtitle">
            “{BRAND_CONFIG.secondaryPhrase}”
          </p>

          <div className="leaf-steps">
            {BRAND_CONFIG.howItWorks.map((item) => (
              <article key={item.step} className="leaf-step">
                <span className="leaf-step__num">{item.step}</span>
                <h3 className="leaf-step__title">{item.title}</h3>
                <p className="leaf-step__desc">{item.description}</p>
              </article>
            ))}
          </div>

          <p className="leaf-card__note">
            Sin pagos automáticos · Confirmamos disponibilidad, envío y total final personalmente.
          </p>
        </div>
      </div>
    </section>
  );
}
