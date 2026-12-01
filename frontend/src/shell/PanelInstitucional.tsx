import { Image } from "lucide-react";
import { Logotipo } from "./Logotipo";

/** Panel A del inicio de sesión: identidad institucional con motivo ferroviario. */
export function PanelInstitucional() {
  return (
    <section
      aria-label="Identificación institucional"
      className="relative flex flex-[55_1_520px] flex-col justify-between gap-10 overflow-hidden px-16 py-12 text-white max-[999px]:min-h-0 max-[999px]:px-6 max-[999px]:pt-7 max-[999px]:pb-8 min-[1000px]:min-h-screen"
      style={{
        background:
          "linear-gradient(160deg, rgba(0,65,42,.94) 0%, rgba(0,84,58,.88) 55%, rgba(0,107,69,.82) 100%), #0B3D2B",
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "repeating-linear-gradient(135deg, rgba(255,255,255,.025) 0 2px, transparent 2px 22px)" }}
      />

      {/* Vías en perspectiva */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 900"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] w-full max-[999px]:hidden"
      >
        <g stroke="#FFFFFF" strokeOpacity=".16" strokeWidth="2" fill="none">
          <line x1="180" y1="900" x2="400" y2="520" />
          <line x1="620" y1="900" x2="400" y2="520" />
        </g>
        <g stroke="#FFFFFF" strokeOpacity=".09" strokeWidth="6" strokeLinecap="round">
          {[
            [154, 900, 646],
            [206, 820, 594],
            [248, 755, 552],
            [282, 702, 518],
            [309, 660, 491],
            [332, 625, 468],
            [350, 597, 450],
            [365, 574, 435],
            [377, 556, 423],
          ].map(([x1, y, x2]) => (
            <line key={y} x1={x1} y1={y} x2={x2} y2={y} />
          ))}
        </g>
        <line x1="0" y1="520" x2="800" y2="520" stroke="#C9A44C" strokeOpacity=".35" strokeWidth="1" />
      </svg>

      {/* Red de estaciones (abstracta) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 240"
        className="pointer-events-none absolute top-[120px] -right-10 h-[252px] w-[420px] max-[999px]:hidden"
      >
        <polyline points="10,200 90,150 170,160 240,90 320,70 390,20" fill="none" stroke="#C9A44C" strokeOpacity=".55" strokeWidth="1.5" />
        <polyline points="90,150 120,230" fill="none" stroke="#FFFFFF" strokeOpacity=".2" strokeWidth="1.5" strokeDasharray="4 5" />
        <polyline points="240,90 300,180 390,190" fill="none" stroke="#FFFFFF" strokeOpacity=".2" strokeWidth="1.5" strokeDasharray="4 5" />
        <g fill="#0B3D2B" stroke="#C9A44C" strokeWidth="2">
          <circle cx="90" cy="150" r="5" />
          <circle cx="170" cy="160" r="5" />
          <circle cx="240" cy="90" r="6" />
          <circle cx="320" cy="70" r="5" />
        </g>
        <g fill="#FFFFFF" fillOpacity=".5">
          <circle cx="120" cy="230" r="3" />
          <circle cx="300" cy="180" r="3" />
          <circle cx="390" cy="190" r="3" />
        </g>
      </svg>

      <header className="relative flex items-center gap-[18px]">
        <Logotipo tamano={64} sobreVerde />
        <div className="flex flex-col gap-1">
          <div className="text-xl leading-6 font-bold tracking-[.16em]">TREN MAYA</div>
          <div className="max-w-[360px] text-[11px] leading-4 font-medium tracking-[.08em] text-white/80">
            COORDINACIÓN GENERAL DE OPERACIÓN FERROVIARIA DE PASAJEROS
          </div>
        </div>
      </header>

      <div className="relative flex max-w-[560px] flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="h-0.5 w-10 bg-dorado-500" />
          <span className="text-xs leading-4 font-semibold tracking-[.14em] text-dorado-300">PLATAFORMA INSTITUCIONAL</span>
        </div>
        <h1 className="m-0 text-[44px] leading-[52px] font-bold tracking-[-.01em] max-[999px]:text-[26px] max-[999px]:leading-8">
          SISTEMA DE CONTROL
          <br />
          DE CGOFP
        </h1>
        <p className="m-0 max-w-[460px] text-lg leading-7 text-white/90 max-[999px]:hidden">
          Gestión, coordinación y control de la operación ferroviaria de pasajeros.
        </p>
      </div>

      <footer className="relative flex flex-wrap items-center justify-between gap-4 text-xs leading-4 text-white/75 max-[999px]:hidden">
        <span>Uso interno · Tren Maya</span>
        <span className="inline-flex items-center gap-2 rounded-sm border border-dashed border-white/35 px-2.5 py-1.5">
          <Image size={14} strokeWidth={1.75} aria-hidden="true" />
          Fotografía de fondo: tren en circulación (archivo oficial)
        </span>
      </footer>
    </section>
  );
}
