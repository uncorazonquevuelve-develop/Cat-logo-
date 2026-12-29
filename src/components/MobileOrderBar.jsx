import { formatCurrency } from '../services/orderService';

/**
 * Barra discreta fija en la parte inferior en móvil únicamente cuando el cliente
 * ha elegido al menos un producto, facilitando abrir "Mi pedido" con un toque.
 */
export function MobileOrderBar({ totalQuantity, subtotal, onOpenOrder }) {
  if (totalQuantity <= 0) return null;

  return (
    <div className="mobile-order-bar" role="region" aria-label="Resumen rápido de pedido">
      <div className="mobile-order-bar__info">
        <span className="mobile-order-bar__count">
          {totalQuantity} {totalQuantity === 1 ? 'detalle en tu nota' : 'detalles en tu nota'}
        </span>
        <span className="mobile-order-bar__subtotal">
          Subtotal {formatCurrency(subtotal)}
        </span>
      </div>

      <button
        type="button"
        className="mobile-order-bar__cta"
        onClick={onOpenOrder}
      >
        Ver mi pedido
      </button>
    </div>
  );
}
