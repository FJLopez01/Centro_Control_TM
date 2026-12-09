/** Sello de tres círculos: un color por módulo. */
export function Logo({ ancho = 40 }: { ancho?: number }) {
  return (
    <svg width={ancho} height={(ancho * 30) / 44} viewBox="0 0 44 30" aria-hidden="true" focusable="false">
      <circle cx="11" cy="15" r="10" fill="var(--color-col)" />
      <circle cx="22" cy="15" r="10" fill="var(--color-vac)" style={{ mixBlendMode: 'multiply' }} />
      <circle cx="33" cy="15" r="10" fill="var(--color-inc)" style={{ mixBlendMode: 'multiply' }} />
    </svg>
  );
}
