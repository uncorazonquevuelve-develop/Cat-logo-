import { useEffect } from 'react';

/**
 * Aviso estético de confirmación con la identidad visual de UCQV.
 * Al presionar Esc, se cierra el aviso y el usuario permanece donde estaba
 * (nunca descarta cambios por accidente).
 */
export function ConfirmDialog({
  isOpen,
  eyebrow = 'Cambios pendientes',
  title = 'Tienes cambios sin guardar',
  message = 'Si sales ahora, los cambios que realizaste se perderán. ¿Estás segura de salir?',
  confirmLabel = 'Salir sin guardar',
  cancelLabel = 'Seguir aquí',
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="confirm-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ucqv-confirm-title"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <p className="confirm-dialog__eyebrow">{eyebrow}</p>
        <h3 id="ucqv-confirm-title" className="confirm-dialog__title">
          {title}
        </h3>
        <p className="confirm-dialog__message">{message}</p>
        <div className="confirm-dialog__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={onCancel}
            autoFocus
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn--danger-soft"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
