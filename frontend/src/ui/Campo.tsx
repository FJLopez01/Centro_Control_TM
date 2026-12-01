import { CircleAlert } from "lucide-react";
import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "../lib/cx";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  etiqueta: string;
  icono: ReactNode;
  error?: string;
  /** Botón dentro del campo, p. ej. mostrar/ocultar contraseña. */
  accion?: ReactNode;
};

export const Campo = forwardRef<HTMLInputElement, Props>(function Campo(
  { id, etiqueta, icono, error, accion, readOnly, ...resto },
  ref,
) {
  const idMensaje = `${id}-msg`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] leading-[18px] font-medium text-gris-900">
        {etiqueta}
      </label>
      <div
        className={cx(
          "flex h-12 items-center gap-2.5 rounded-md border px-3.5 transition-[border-color,box-shadow] duration-150",
          readOnly
            ? "border-gris-200 bg-gris-50 text-gris-400"
            : error
              ? "border-error bg-white text-error focus-within:shadow-foco-error"
              : "border-gris-300 bg-white text-gris-600 hover:border-gris-400 focus-within:border-verde-500 focus-within:text-verde-600 focus-within:shadow-foco",
        )}
      >
        {icono}
        <input
          id={id}
          ref={ref}
          readOnly={readOnly}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idMensaje : undefined}
          className={cx(
            "h-full min-w-0 flex-1 border-0 bg-transparent text-[15px] leading-[22px] outline-none placeholder:text-gris-500",
            readOnly ? "text-gris-600" : "text-gris-900",
          )}
          {...resto}
        />
        {accion}
      </div>
      {error && (
        <p id={idMensaje} className="m-0 flex animate-aparecer items-center gap-1.5 text-xs leading-4 text-error-mensaje">
          <CircleAlert size={14} strokeWidth={2} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
});
