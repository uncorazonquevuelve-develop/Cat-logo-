import { useEffect, useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
import { CONTACT_CONFIG } from '../config/contact';
import { validateCustomerData } from '../services/orderService';
import { BrandWave } from './BrandWave';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const EMPTY_INQUIRY = {
  name: '',
  phone: '',
  email: '',
  instagram: '',
  city: '',
  occasion: 'Bautizo',
  eventDate: '',
  quantity: '',
  details: '',
};

/**
 * Apartado inferior dedicado a recuerdos y pedidos especiales para celebraciones
 * (bautizos, primeras comuniones, confirmaciones, bodas, etc.) con formulario
 * directo que guarda la solicitud en tu panel privado y avisa por Telegram.
 */
export function SpecialOrderSection({
  specialOrders = BRAND_CONFIG.specialOrders,
  onDirtyChange,
}) {
  const [form, setForm] = useState(EMPTY_INQUIRY);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const hasUnsavedInquiry =
    !submittedRecord &&
    Boolean(
      form.name.trim() ||
        form.phone.trim() ||
        form.email.trim() ||
        form.instagram.trim() ||
        form.city.trim() ||
        form.eventDate.trim() ||
        form.quantity.trim() ||
        form.details.trim()
    );

  useEffect(() => {
    if (onDirtyChange) onDirtyChange(hasUnsavedInquiry);
    return () => {
      if (onDirtyChange) onDirtyChange(false);
    };
  }, [hasUnsavedInquiry, onDirtyChange]);

  const occasions =
    Array.isArray(specialOrders?.occasions) && specialOrders.occasions.length > 0
      ? specialOrders.occasions
      : BRAND_CONFIG.specialOrders.occasions;

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const buildFallbackSummary = (data) => {
    const lines = [
      'Hola 🤍 Me gustaría cotizar recuerdos / pedido especial en Un corazón que vuelve.',
      '',
      `Ocasión: ${data.occasion}`,
      data.eventDate ? `Fecha aproximada: ${data.eventDate}` : '',
      data.quantity ? `Cantidad aproximada: ${data.quantity}` : '',
      `Nombre: ${data.name}`,
      `Teléfono: ${data.phone}`,
      `Correo: ${data.email}`,
      data.instagram ? `Instagram: ${data.instagram}` : '',
      `Ciudad / Estado: ${data.city}`,
      data.details ? `Detalles: ${data.details}` : '',
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationErrors = validateCustomerData(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      let savedInquiry = null;
      try {
        const res = await fetch(`${API_BASE}/api/inquiries`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
        if (res.ok) {
          const data = await res.json();
          savedInquiry = data.inquiry;
        }
      } catch {
        // Si el backend no responde, igual confirmamos y damos opción de copiar a IG
      }

      setSubmittedRecord(
        savedInquiry || {
          id: 'SOLICITUD',
          ...form,
        }
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyForInstagram = async () => {
    if (!submittedRecord) return;
    const text = buildFallbackSummary(submittedRecord);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedSummary(true);
        window.setTimeout(() => setCopiedSummary(false), 4000);
      }
    } catch {
      // Ignorar silenciosamente
    }
  };

  return (
    <section
      id="pedidos-especiales"
      className="special-orders-section"
      aria-labelledby="special-orders-heading"
    >
      <div className="container">
        <div className="special-orders-layout">
          <div className="special-orders-info">
            <p className="about-content__eyebrow">
              {specialOrders?.eyebrow || 'Recuerdos con sentido'}
            </p>
            <h2 id="special-orders-heading" className="about-content__title">
              {specialOrders?.title || 'Pedidos especiales y recuerdos'}
            </h2>
            <BrandWave width={96} className="about-content__wave" />

            <p className="about-content__lead">
              {specialOrders?.lead || BRAND_CONFIG.specialOrders.lead}
            </p>
            <p className="events-content__desc">
              {specialOrders?.description ||
                BRAND_CONFIG.specialOrders.description}
            </p>

            <ul className="events-occasions" aria-label="Celebraciones que acompañamos">
              {occasions.map((occ) => (
                <li key={occ} className="events-occasion-pill">
                  {occ}
                </li>
              ))}
            </ul>

            <p className="events-content__note">
              {specialOrders?.note || BRAND_CONFIG.specialOrders.note}
            </p>
          </div>

          <div className="special-orders-card">
            {submittedRecord ? (
              <div className="special-orders-success">
                <BrandWave width={80} />
                <h3>¡Recibimos tu solicitud! 🤍</h3>
                <p>
                  Gracias por pensar en <strong>Un corazón que vuelve</strong>{' '}
                  para tu celebración. Revisaremos tus datos y nos pondremos en
                  contacto contigo muy pronto para cotizar y enviarte nuestras
                  opciones.
                </p>
                {submittedRecord.id && submittedRecord.id !== 'SOLICITUD' && (
                  <p className="special-orders-ref">
                    Referencia: <strong>{submittedRecord.id}</strong>
                  </p>
                )}

                <div className="share-actions" style={{ marginTop: '18px' }}>
                  <a
                    href={CONTACT_CONFIG.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--primary btn--full"
                    onClick={handleCopyForInstagram}
                  >
                    También escribir por Instagram ({CONTACT_CONFIG.instagramHandle})
                  </a>
                  <button
                    type="button"
                    className="btn btn--outline btn--full"
                    onClick={() => {
                      setSubmittedRecord(null);
                      setForm(EMPTY_INQUIRY);
                      setErrors({});
                    }}
                  >
                    Enviar otra solicitud
                  </button>
                </div>

                {copiedSummary && (
                  <p className="copy-feedback" style={{ marginTop: '10px' }}>
                    Copiamos tu resumen al portapapeles por si deseas pegarlo en DM.
                  </p>
                )}
              </div>
            ) : (
              <form className="order-form" onSubmit={handleSubmit} noValidate>
                <p className="special-orders-card__title">
                  Cuéntanos sobre tu celebración
                </p>

                <div className="special-form-row">
                  <div className="field">
                    <label htmlFor="so-name" className="field__label">
                      <span>Nombre *</span>
                    </label>
                    <input
                      id="so-name"
                      type="text"
                      className={`field__input ${errors.name ? 'field__input--invalid' : ''}`}
                      placeholder="Tu nombre"
                      value={form.name}
                      onChange={handleChange('name')}
                      required
                    />
                    {errors.name && <span className="field__error">{errors.name}</span>}
                  </div>

                  <div className="field">
                    <label htmlFor="so-phone" className="field__label">
                      <span>Teléfono *</span>
                    </label>
                    <input
                      id="so-phone"
                      type="tel"
                      inputMode="tel"
                      className={`field__input ${errors.phone ? 'field__input--invalid' : ''}`}
                      placeholder="10 dígitos"
                      value={form.phone}
                      onChange={handleChange('phone')}
                      required
                    />
                    {errors.phone && <span className="field__error">{errors.phone}</span>}
                  </div>
                </div>

                <div className="special-form-row">
                  <div className="field">
                    <label htmlFor="so-email" className="field__label">
                      <span>Correo electrónico *</span>
                    </label>
                    <input
                      id="so-email"
                      type="email"
                      inputMode="email"
                      className={`field__input ${errors.email ? 'field__input--invalid' : ''}`}
                      placeholder="nombre@correo.com"
                      value={form.email}
                      onChange={handleChange('email')}
                      required
                    />
                    {errors.email && <span className="field__error">{errors.email}</span>}
                  </div>

                  <div className="field">
                    <label htmlFor="so-instagram" className="field__label">
                      <span>Instagram</span>
                      <span className="field__tag">Opcional</span>
                    </label>
                    <input
                      id="so-instagram"
                      type="text"
                      className={`field__input ${errors.instagram ? 'field__input--invalid' : ''}`}
                      placeholder="@tuusuario"
                      value={form.instagram}
                      onChange={handleChange('instagram')}
                    />
                    {errors.instagram && <span className="field__error">{errors.instagram}</span>}
                  </div>
                </div>

                <div className="special-form-row">
                  <div className="field">
                    <label htmlFor="so-occasion" className="field__label">
                      <span>Tipo de celebración *</span>
                    </label>
                    <select
                      id="so-occasion"
                      className="field__input"
                      value={form.occasion}
                      onChange={handleChange('occasion')}
                    >
                      {occasions.map((occ) => (
                        <option key={occ} value={occ}>
                          {occ}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="so-city" className="field__label">
                      <span>Ciudad / Estado *</span>
                    </label>
                    <input
                      id="so-city"
                      type="text"
                      className={`field__input ${errors.city ? 'field__input--invalid' : ''}`}
                      placeholder={CONTACT_CONFIG.defaultCityPlaceholder}
                      value={form.city}
                      onChange={handleChange('city')}
                      required
                    />
                    {errors.city && <span className="field__error">{errors.city}</span>}
                  </div>
                </div>

                <div className="special-form-row">
                  <div className="field">
                    <label htmlFor="so-date" className="field__label">
                      <span>Fecha del evento</span>
                      <span className="field__tag">Opcional</span>
                    </label>
                    <input
                      id="so-date"
                      type="date"
                      min={new Date().toISOString().split('T')[0]}
                      className="field__input"
                      value={form.eventDate}
                      onChange={handleChange('eventDate')}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="so-qty" className="field__label">
                      <span>Piezas aproximadas</span>
                      <span className="field__tag">Opcional</span>
                    </label>
                    <input
                      id="so-qty"
                      type="text"
                      className="field__input"
                      placeholder="Ej. 30 recuerdos"
                      value={form.quantity}
                      onChange={handleChange('quantity')}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="so-details" className="field__label">
                    <span>¿Qué tienes en mente?</span>
                    <span className="field__tag">Opcional</span>
                  </label>
                  <textarea
                    id="so-details"
                    className="field__textarea"
                    placeholder="Tipo de detalle (rosarios, denarios, pulseras...), colores, tarjeta personalizada o bolsitas monedero."
                    value={form.details}
                    onChange={handleChange('details')}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn--primary btn--full"
                  disabled={submitting}
                >
                  {submitting
                    ? 'Enviando solicitud...'
                    : 'Enviar solicitud para que me contacten'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
