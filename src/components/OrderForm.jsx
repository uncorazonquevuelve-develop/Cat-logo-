import { useEffect, useState } from 'react';
import { CONTACT_CONFIG } from '../config/contact';
import {
  formatCurrency,
  validateCustomerData,
} from '../services/orderService';

export function OrderForm({
  totals,
  customerDraft,
  editingFolio,
  onChangeCustomer,
  onBack,
  onSubmit,
  isSubmitting,
}) {
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    setErrors({});
    setTouched({});
  }, [editingFolio]);

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    const nextCustomer = { ...customerDraft, [field]: value };
    onChangeCustomer(nextCustomer);

    if (touched[field] || errors[field]) {
      const nextErrors = validateCustomerData(nextCustomer);
      setErrors((prev) => ({ ...prev, [field]: nextErrors[field] || '' }));
    }
  };

  const handleBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateCustomerData(customerDraft);
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] || '' }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationErrors = validateCustomerData(customerDraft);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setTouched({
        name: true,
        phone: true,
        email: true,
        instagram: true,
        city: true,
      });

      const firstInvalidField = Object.keys(validationErrors)[0];
      const fieldEl = document.getElementById(`customer-${firstInvalidField}`);
      if (fieldEl) fieldEl.focus();
      return;
    }

    onSubmit(customerDraft);
  };

  return (
    <form className="order-form" onSubmit={handleSubmit} noValidate>
      {editingFolio && (
        <div className="editing-banner" role="status">
          Editando nota <strong>#{editingFolio}</strong> · Al guardar se
          actualizará tu pedido conservando el mismo folio.
        </div>
      )}

      <p className="order-form__intro">
        Compártenos tus datos de contacto para preparar tu nota de pedido con
        folio. No solicitamos tarjetas ni datos bancarios.
      </p>

      <div className="order-form__mini-recap">
        <span>
          {totals.totalQuantity}{' '}
          {totals.totalQuantity === 1 ? 'detalle' : 'detalles'} seleccionados
        </span>
        <strong>Subtotal: {formatCurrency(totals.subtotal)}</strong>
      </div>

      <div className="field">
        <label htmlFor="customer-name" className="field__label">
          <span>Nombre *</span>
        </label>
        <input
          id="customer-name"
          type="text"
          className={`field__input ${errors.name ? 'field__input--invalid' : ''}`}
          placeholder="Ej. María Fernanda"
          value={customerDraft.name}
          onChange={handleChange('name')}
          onBlur={handleBlur('name')}
          autoComplete="name"
          aria-invalid={Boolean(errors.name)}
          required
        />
        {errors.name && <span className="field__error">{errors.name}</span>}
      </div>

      <div className="field">
        <label htmlFor="customer-phone" className="field__label">
          <span>Teléfono *</span>
          <span className="field__tag">10 dígitos</span>
        </label>
        <input
          id="customer-phone"
          type="tel"
          inputMode="tel"
          className={`field__input ${errors.phone ? 'field__input--invalid' : ''}`}
          placeholder="Ej. 449 123 4567"
          value={customerDraft.phone}
          onChange={handleChange('phone')}
          onBlur={handleBlur('phone')}
          autoComplete="tel"
          aria-invalid={Boolean(errors.phone)}
          required
        />
        {errors.phone && <span className="field__error">{errors.phone}</span>}
      </div>

      <div className="field">
        <label htmlFor="customer-email" className="field__label">
          <span>Correo electrónico *</span>
        </label>
        <input
          id="customer-email"
          type="email"
          inputMode="email"
          className={`field__input ${errors.email ? 'field__input--invalid' : ''}`}
          placeholder="Ej. maria@correo.com"
          value={customerDraft.email}
          onChange={handleChange('email')}
          onBlur={handleBlur('email')}
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          required
        />
        {errors.email && <span className="field__error">{errors.email}</span>}
      </div>

      <div className="field">
        <label htmlFor="customer-instagram" className="field__label">
          <span>Instagram</span>
          <span className="field__tag">Recomendado</span>
        </label>
        <input
          id="customer-instagram"
          type="text"
          className={`field__input ${errors.instagram ? 'field__input--invalid' : ''}`}
          placeholder="Ej. @tuusuario"
          value={customerDraft.instagram}
          onChange={handleChange('instagram')}
          onBlur={handleBlur('instagram')}
          aria-invalid={Boolean(errors.instagram)}
        />
        {errors.instagram && (
          <span className="field__error">{errors.instagram}</span>
        )}
      </div>

      <div className="field">
        <label htmlFor="customer-city" className="field__label">
          <span>Ciudad / Estado *</span>
        </label>
        <input
          id="customer-city"
          type="text"
          className={`field__input ${errors.city ? 'field__input--invalid' : ''}`}
          placeholder={CONTACT_CONFIG.defaultCityPlaceholder}
          value={customerDraft.city}
          onChange={handleChange('city')}
          onBlur={handleBlur('city')}
          aria-invalid={Boolean(errors.city)}
          required
        />
        {errors.city && <span className="field__error">{errors.city}</span>}
      </div>

      <div className="field">
        <label htmlFor="customer-requestedDate" className="field__label">
          <span>¿Lo necesitas para una fecha en específico?</span>
          <span className="field__tag">Opcional</span>
        </label>
        <input
          id="customer-requestedDate"
          type="date"
          className="field__input"
          min={new Date().toISOString().split('T')[0]}
          value={customerDraft.requestedDate || ''}
          onChange={handleChange('requestedDate')}
        />
        <span className="field__tag">
          Si es para un regalo o evento especial, indícanos la fecha para
          confirmar tiempos contigo.
        </span>
      </div>

      <div className="field">
        <label htmlFor="customer-customization" className="field__label">
          <span>¿Deseas personalización?</span>
          <span className="field__tag">Opcional</span>
        </label>
        <input
          id="customer-customization"
          type="text"
          className="field__input"
          placeholder="Inicial, medalla preferida, dedicatoria..."
          value={customerDraft.customization}
          onChange={handleChange('customization')}
        />
      </div>

      <div className="field">
        <label htmlFor="customer-notes" className="field__label">
          <span>Notas adicionales</span>
          <span className="field__tag">Opcional</span>
        </label>
        <textarea
          id="customer-notes"
          className="field__textarea"
          placeholder="¿Es para un regalo o una fecha especial? Cuéntanos aquí."
          value={customerDraft.notes}
          onChange={handleChange('notes')}
        />
      </div>

      <button
        type="submit"
        className="btn btn--primary btn--full"
        disabled={isSubmitting}
      >
        {isSubmitting
          ? 'Guardando nota...'
          : editingFolio
            ? `Guardar cambios (#${editingFolio})`
            : 'Generar mi pedido'}
      </button>

      <button
        type="button"
        className="btn btn--ghost btn--full"
        onClick={onBack}
      >
        ← Volver a revisar mis productos
      </button>
    </form>
  );
}
