import { dia, DIAS_SEMANA, diaSemana, fechaLarga } from "../vacaciones/reglas";
import { listaDias, type DiaFranja } from "./reglas";

/** Tira de días con licencia, vacaciones y cruce. */
export function Franja({
  dias,
  cruce,
  chica = false,
}: {
  dias: readonly DiaFranja[];
  cruce: readonly string[];
  chica?: boolean;
}) {
  return (
    <div
      className={`strip${chica ? " sm" : ""}`}
      role="img"
      aria-label={`Días que se cruzan: ${listaDias(cruce)}`}
    >
      {dias.map((d) => (
        <span
          key={d.fecha}
          className={`sd ${d.clase}`}
          title={fechaLarga(d.fecha)}
        >
          <small>{DIAS_SEMANA[diaSemana(dia(d.fecha))]!.charAt(0)}</small>
          {Number(d.fecha.slice(8))}
        </span>
      ))}
    </div>
  );
}
