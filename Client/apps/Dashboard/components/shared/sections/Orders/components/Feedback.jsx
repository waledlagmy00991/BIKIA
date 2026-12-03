import { useEffect, useRef } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import '../styles/seller-orders.css';

export function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(onClose, 4500);
    return () => clearTimeout(id);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div className={`so-toast ${toast.type === 'error' ? 'so-toastError' : ''}`} role={toast.type === 'error' ? 'alert' : 'status'}>
      {toast.text}
    </div>
  );
}

// Generic modal: used for confirmations and the order details view.
export function Modal({ title, onClose, children, footer, wide = false, closeLabel = 'Close' }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="so-backdrop" onClick={onClose}>
      <div ref={ref} tabIndex={-1} className={`so-modal ${wide ? 'so-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="so-head">
          <h2>{title}</h2>
          <button type="button" className="so-x" onClick={onClose} aria-label={closeLabel}>×</button>
        </div>
        <div className="so-body">{children}</div>
        {footer && <div className="so-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, text, confirmLabel, cancelLabel, danger = false, confirmDisabled = false, onConfirm, onCancel, children }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      closeLabel={cancelLabel}
      footer={
        <>
          <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm" onClick={onCancel}>{cancelLabel}</FlairButton>
          <FlairButton type="button" className={`ux-btnFlair ux-btnFlairSm ${danger ? 'ux-btnFlairDanger' : ''}`} onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</FlairButton>
        </>
      }
    >
      <p className="so-text">{text}</p>
      {children}
    </Modal>
  );
}
