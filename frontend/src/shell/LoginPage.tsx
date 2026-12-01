import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CircleCheck, Eye, EyeOff, Lock, Mail, ShieldCheck, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { CLAVE_YO, iniciarSesion, solicitarRecuperacion, useYo } from "../api/auth";
import { ApiError } from "../api/cliente";
import { useEstadoSistema } from "../api/sistema";
import { Aviso } from "../ui/Aviso";
import { Boton, BotonEnlace } from "../ui/Boton";
import { Campo } from "../ui/Campo";
import { PanelInstitucional } from "./PanelInstitucional";

const MSG_CORREO_VACIO = "Ingresa tu correo electrónico.";
const MSG_CORREO_INVALIDO = "Ingresa un correo válido, por ejemplo usuario@trenmaya.gob.mx.";
const correo = z.string().trim().min(1, MSG_CORREO_VACIO).email(MSG_CORREO_INVALIDO);

const esquema = z.object({
  correo,
  contrasena: z.string().min(1, "Ingresa tu contraseña."),
  recordar: z.boolean(),
});
type Datos = z.infer<typeof esquema>;

type Vista = "login" | "exito" | "recuperar" | "enviado";
type AvisoLogin = { tipo: "error" | "advertencia"; titulo?: string; texto: string } | null;

const ESPERA_REDIRECCION_MS = 1200; // regla del DS: máximo 1,5 s visible

export default function LoginPage() {
  const yo = useYo();
  const [vista, setVista] = useState<Vista>("login");
  const [correoRecuperacion, setCorreoRecuperacion] = useState("");

  if (yo.data && vista !== "exito") return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-screen flex-wrap bg-white font-sans text-gris-900">
      <PanelInstitucional />
      <main className="flex flex-[45_1_440px] flex-col items-center justify-center bg-white px-14 py-12 max-[999px]:px-5 max-[999px]:pt-8 max-[999px]:pb-10">
        <div className="flex w-full max-w-[400px] flex-col gap-8">
          {vista === "login" && (
            <FormularioLogin
              alEntrar={() => setVista("exito")}
              alRecuperar={(c) => {
                setCorreoRecuperacion(c);
                setVista("recuperar");
              }}
            />
          )}
          {vista === "exito" && <AccesoConcedido correo={yo.data?.correo ?? ""} />}
          {vista === "recuperar" && (
            <Recuperacion
              correoInicial={correoRecuperacion}
              alVolver={() => setVista("login")}
              alEnviar={(c) => {
                setCorreoRecuperacion(c);
                setVista("enviado");
              }}
            />
          )}
          {vista === "enviado" && <SolicitudEnviada correo={correoRecuperacion} alVolver={() => setVista("login")} />}
          <PieFormulario />
        </div>
      </main>
    </div>
  );
}

function FormularioLogin({ alEntrar, alRecuperar }: { alEntrar: () => void; alRecuperar: (correo: string) => void }) {
  const queryClient = useQueryClient();
  const [mostrar, setMostrar] = useState(false);
  const [aviso, setAviso] = useState<AvisoLogin>(null);
  const [bloqueado, setBloqueado] = useState(false);

  const { register, handleSubmit, setError, getValues, watch, formState } = useForm<Datos>({
    resolver: zodResolver(esquema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: { correo: "", contrasena: "", recordar: false },
  });

  // El aviso general se retira en cuanto la persona corrige algún dato.
  useEffect(() => {
    const sub = watch(() => setAviso(null));
    return () => sub.unsubscribe();
  }, [watch]);

  const entrar = useMutation({
    mutationFn: iniciarSesion,
    onSuccess: (usuario) => {
      queryClient.setQueryData(CLAVE_YO, usuario);
      alEntrar();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.codigo === "credenciales") {
        setAviso({ tipo: "error", titulo: "Credenciales incorrectas.", texto: "El correo o la contraseña no coinciden. Verifica tus datos e inténtalo de nuevo." });
        setError("contrasena", { message: "La contraseña no es correcta." }, { shouldFocus: true });
      } else if (e instanceof ApiError && e.codigo === "bloqueado") {
        setAviso({ tipo: "advertencia", texto: e.message });
        setBloqueado(true);
        const minutos = Number(e.datos?.minutos ?? 15);
        window.setTimeout(() => setBloqueado(false), minutos * 60_000);
      } else {
        setAviso({ tipo: "error", texto: e instanceof Error ? e.message : "Ocurrió un error inesperado." });
      }
    },
  });

  const cargando = entrar.isPending;
  const err = formState.errors;
  const enviar = handleSubmit((datos) => {
    if (!cargando) entrar.mutate({ ...datos, correo: datos.correo.trim() });
  });

  return (
    <div className="flex animate-aparecer flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[30px] leading-[38px] font-bold tracking-[-.01em]">Bienvenido</h2>
        <p className="m-0 text-[15px] leading-[22px] text-gris-700">Ingresa tus credenciales para acceder al sistema.</p>
      </div>

      {aviso && (
        <Aviso tipo={aviso.tipo} titulo={aviso.titulo}>
          {aviso.texto}
        </Aviso>
      )}

      <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
        <Campo
          id="correo"
          etiqueta="Correo electrónico"
          type="text"
          inputMode="email"
          autoComplete="username"
          placeholder="usuario@trenmaya.gob.mx"
          icono={<Mail size={18} strokeWidth={1.75} aria-hidden="true" />}
          error={err.correo?.message}
          readOnly={cargando}
          {...register("correo")}
        />
        <Campo
          id="contrasena"
          etiqueta="Contraseña"
          type={mostrar ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Ingresa tu contraseña"
          icono={<Lock size={18} strokeWidth={1.75} aria-hidden="true" />}
          error={err.contrasena?.message}
          readOnly={cargando}
          accion={
            <button
              type="button"
              onClick={() => setMostrar((v) => !v)}
              aria-label={mostrar ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={mostrar}
              className="-mr-2 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent text-gris-700 hover:bg-gris-100 hover:text-verde-600 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-verde-500"
            >
              {mostrar ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
            </button>
          }
          {...register("contrasena")}
        />

        <div className="-mt-1 flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm leading-5 text-gris-900">
            <input type="checkbox" className="m-0 h-[18px] w-[18px] cursor-pointer accent-verde-600" {...register("recordar")} />
            Recordar mi sesión
          </label>
          <BotonEnlace onClick={() => alRecuperar(getValues("correo").trim())}>¿Olvidaste tu contraseña?</BotonEnlace>
        </div>

        <Boton type="submit" cargando={cargando} textoCargando="VERIFICANDO…" disabled={bloqueado}>
          INICIAR SESIÓN
        </Boton>
      </form>
    </div>
  );
}

function AccesoConcedido({ correo }: { correo: string }) {
  const navigate = useNavigate();
  useEffect(() => {
    const t = window.setTimeout(() => navigate("/", { replace: true }), ESPERA_REDIRECCION_MS);
    return () => window.clearTimeout(t);
  }, [navigate]);

  return (
    <div role="status" className="flex animate-aparecer flex-col items-start gap-5">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-verde-100 text-verde-600">
        <CircleCheck size={28} strokeWidth={2} aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[28px] leading-9 font-bold">Acceso concedido</h2>
        <p className="m-0 text-[15px] leading-[22px] text-gris-700">
          Bienvenido, <strong className="font-semibold text-gris-900">{correo}</strong>. Estamos preparando tu panel de trabajo.
        </p>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-[2px] bg-verde-100">
        <div className="h-full w-[70%] animate-aparecer rounded-[2px] bg-verde-500" />
      </div>
    </div>
  );
}

function Recuperacion({
  correoInicial,
  alVolver,
  alEnviar,
}: {
  correoInicial: string;
  alVolver: () => void;
  alEnviar: (correo: string) => void;
}) {
  const [valor, setValor] = useState(correoInicial);
  const [error, setError] = useState("");
  const [errorEnvio, setErrorEnvio] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const solicitar = useMutation({ mutationFn: solicitarRecuperacion });

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const r = correo.safeParse(valor);
    if (!r.success) {
      setError(r.error.issues[0]?.message ?? MSG_CORREO_INVALIDO);
      campo.current?.focus();
      return;
    }
    solicitar.mutate(r.data, {
      onSuccess: () => alEnviar(r.data),
      onError: (err) => setErrorEnvio(err instanceof Error ? err.message : "Ocurrió un error inesperado."),
    });
  };

  return (
    <div className="flex animate-aparecer flex-col gap-7">
      <BotonEnlace onClick={alVolver} className="inline-flex items-center gap-1.5 self-start">
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
        Volver al inicio de sesión
      </BotonEnlace>
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[28px] leading-9 font-bold">Recuperar contraseña</h2>
        <p className="m-0 text-[15px] leading-[22px] text-gris-700">
          Ingresa tu correo institucional. El administrador del sistema recibirá tu solicitud para restablecer tu contraseña.
        </p>
      </div>
      {errorEnvio && <Aviso tipo="error">{errorEnvio}</Aviso>}
      <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
        <Campo
          ref={campo}
          id="correo-recuperacion"
          etiqueta="Correo electrónico"
          type="text"
          inputMode="email"
          placeholder="usuario@trenmaya.gob.mx"
          icono={<Mail size={18} strokeWidth={1.75} aria-hidden="true" />}
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            setError("");
            setErrorEnvio("");
          }}
          error={error}
        />
        <Boton type="submit" cargando={solicitar.isPending} textoCargando="ENVIANDO…">
          ENVIAR SOLICITUD
        </Boton>
      </form>
    </div>
  );
}

function SolicitudEnviada({ correo, alVolver }: { correo: string; alVolver: () => void }) {
  return (
    <div role="status" className="flex animate-aparecer flex-col gap-5">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-info-fondo text-info">
        <Mail size={26} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[28px] leading-9 font-bold">Solicitud registrada</h2>
        <p className="m-0 text-[15px] leading-[22px] text-gris-700">
          Si <strong className="font-semibold text-gris-900">{correo}</strong> está registrado, el administrador del sistema
          restablecerá tu contraseña y te la hará llegar.
        </p>
      </div>
      <Boton type="button" onClick={alVolver}>
        VOLVER AL INICIO DE SESIÓN
      </Boton>
    </div>
  );
}

function PieFormulario() {
  const estado = useEstadoSistema();
  const cifrada = estado.data?.conexion_cifrada;
  return (
    <div className="flex flex-col gap-3.5 border-t border-gris-150 pt-6">
      <p className="m-0 text-[13px] leading-[18px] font-medium text-gris-700">Acceso exclusivo para personal autorizado.</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {estado.data &&
          (cifrada ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-exito-fondo px-2.5 py-1.5 text-xs leading-4 font-semibold text-exito-texto">
              <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
              Conexión segura · Cifrado TLS
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-gris-100 px-2.5 py-1.5 text-xs leading-4 font-semibold text-gris-700">
              <ShieldAlert size={14} strokeWidth={2} aria-hidden="true" />
              Conexión sin cifrar
            </span>
          ))}
        <span className="text-xs leading-4 text-gris-600">v{estado.data?.version ?? "—"} · CGOFP</span>
      </div>
    </div>
  );
}
