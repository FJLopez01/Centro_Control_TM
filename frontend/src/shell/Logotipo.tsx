import { cx } from "../lib/cx";

/** Espacio reservado para el logotipo oficial (borde punteado dorado, según el DS). Sustituir por el archivo oficial. */
export function Logotipo({ tamano, sobreVerde = false }: { tamano: number; sobreVerde?: boolean }) {
  return (
    <div
      role="img"
      aria-label="Espacio reservado para el logotipo oficial del Tren Maya"
      style={{ width: tamano, height: tamano }}
      className={cx(
        "flex shrink-0 flex-col items-center justify-center border-[1.5px] border-dashed text-center font-semibold tracking-[.08em]",
        sobreVerde
          ? "rounded-lg border-dorado-500/85 bg-white/5 text-[9px] leading-3 text-dorado-300"
          : "rounded-md border-dorado-500 text-[7px] font-bold text-dorado-700",
      )}
    >
      LOGO
      {sobreVerde && (
        <>
          <br />
          OFICIAL
        </>
      )}
    </div>
  );
}
