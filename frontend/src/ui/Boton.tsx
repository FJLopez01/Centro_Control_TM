import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../lib/cx";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: "primario" | "secundario";
  cargando?: boolean;
  textoCargando?: string;
  children: ReactNode;
};

const ESTILOS = {
  primario:
    "h-[50px] w-full border-0 bg-verde-600 text-white uppercase tracking-[.06em] shadow-[0_1px_2px_rgba(0,65,42,.2)] " +
    "hover:bg-verde-700 hover:shadow-[0_6px_16px_rgba(0,107,69,.24)] active:translate-y-px active:bg-verde-800 " +
    "focus-visible:shadow-foco-boton focus-visible:outline-none " +
    "disabled:cursor-not-allowed disabled:bg-gris-200 disabled:text-gris-600 disabled:shadow-none disabled:hover:bg-gris-200",
  secundario:
    "h-12 w-full border border-gris-300 bg-white text-gris-900 hover:border-verde-600 hover:bg-verde-50 hover:text-verde-600 " +
    "focus-visible:shadow-foco focus-visible:outline-none",
};

export function Boton({ variante = "primario", cargando, textoCargando, className, children, disabled, ...resto }: Props) {
  return (
    <button
      {...resto}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={cx(
        "flex cursor-pointer items-center justify-center gap-2.5 rounded-md text-sm leading-5 font-semibold transition-[background,box-shadow,transform] duration-150",
        ESTILOS[variante],
        cargando && "cursor-progress !bg-[#4E9478] !text-white",
        className,
      )}
    >
      {cargando ? (
        <>
          <LoaderCircle size={18} strokeWidth={2.25} className="animate-girar" aria-hidden="true" />
          {textoCargando ?? children}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function BotonEnlace({ className, ...resto }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...resto}
      className={cx(
        "cursor-pointer border-0 bg-transparent px-0 py-1 text-[13px] leading-[18px] font-semibold text-verde-600 " +
          "hover:text-verde-800 hover:underline focus-visible:rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-verde-500",
        className,
      )}
    />
  );
}
