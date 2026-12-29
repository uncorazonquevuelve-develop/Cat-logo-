/**
 * Motivo gráfico minimalista inspirado directamente en la lámina de identidad
 * visual de UCQV (doble línea orgánica en tono azul grisáceo #B7C8D6).
 */
export function BrandWave({ width = 124, className = '' }) {
  return (
    <div className={`brand-wave ${className}`} aria-hidden="true">
      <svg
        width={width}
        height="22"
        viewBox="0 0 140 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M2 16C26 3 56 3 82 11C104 18 122 15 138 6"
          stroke="#B7C8D6"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M12 19C35 7 62 8 87 16C106 22 121 18 134 11"
          stroke="#95ABB9"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.72"
        />
      </svg>
    </div>
  );
}
