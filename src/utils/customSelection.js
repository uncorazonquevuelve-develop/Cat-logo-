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
  if (customSelection.beadColor) parts.push(`Cuentas: ${customSelection.beadColor}`);
  if (customSelection.wristSize) parts.push(`Canilla aprox.: ${customSelection.wristSize}`);
  if (customSelection.referenceLabel) parts.push(`Ref.: ${customSelection.referenceLabel}`);
  if (customSelection.notes) parts.push(customSelection.notes);

  if (parts.length === 0) return '';
  return `Personalizado (${parts.join(' · ')})`;
}
