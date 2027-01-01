/**
 * Formatea en texto claro la selección de personalización (o foto en stock tal cual)
 * de un producto dentro de Mi pedido, la Nota de pedido y el mensaje para Instagram.
 */
export function formatCustomSelectionText(customSelection) {
  if (!customSelection || typeof customSelection !== 'object') return '';

  if (customSelection.mode === 'in_stock_photo') {
    return customSelection.referenceLabel
      ? `Diseño en stock (tal cual): ${customSelection.referenceLabel}`
      : 'Diseño en stock (tal cual)';
  }

  const parts = [];
  if (customSelection.madeToOrder) parts.push('Sobre pedido');

  if (Array.isArray(customSelection.fields) && customSelection.fields.length > 0) {
    for (const f of customSelection.fields) {
      if (f?.label && f?.value) {
        parts.push(`${f.label}: ${f.value}`);
      }
    }
  } else {
    if (customSelection.beadColor) parts.push(`Cuentas: ${customSelection.beadColor}`);
    if (customSelection.wristSize) parts.push(`Canilla aprox.: ${customSelection.wristSize}`);
  }

  if (customSelection.referenceLabel) parts.push(`Ref.: ${customSelection.referenceLabel}`);
  if (customSelection.notes) parts.push(customSelection.notes);

  if (parts.length === 0) return '';
  return `Personalizado (${parts.join(' · ')})`;
}

/**
 * Resuelve los campos de personalización efectivos de un producto.
 * Soporta el nuevo arreglo `product.customFields` y mantiene 100% compatibilidad
 * con productos configurados antes con `customRequireBeadColor` / `customRequireWristSize`.
 */
export function getEffectiveCustomFields(product) {
  if (!product || !product.customizable) return [];

  if (Array.isArray(product.customFields) && product.customFields.length > 0) {
    return product.customFields
      .filter((f) => f && String(f.label || '').trim())
      .map((f, idx) => ({
        id: String(f.id || `cf-${idx + 1}`),
        label: String(f.label).trim(),
        type: f.type || 'text',
        required: Boolean(f.required),
        placeholder: String(f.placeholder || '').trim(),
        options: Array.isArray(f.options) ? f.options.filter(Boolean) : [],
      }));
  }

  // Respaldo retrocompatible para productos ya guardados en Supabase
  const fallback = [];
  if (product.customRequireBeadColor !== false) {
    fallback.push({
      id: 'legacy-bead-color',
      label: 'Color de las cuentas',
      type: 'text',
      required: true,
      placeholder: 'Ej. Azul cielo con perla, verde salvia, rosa palo...',
      options: [],
    });
  }
  if (product.customRequireWristSize) {
    fallback.push({
      id: 'legacy-wrist-size',
      label: 'Medida aproximada de tu canilla',
      type: 'wrist_size',
      required: true,
      placeholder: 'O escribe tu medida aprox. (ej. 15.5 cm, muñeca delgada ~15 cm)',
      options: [],
    });
  }
  return fallback;
}
