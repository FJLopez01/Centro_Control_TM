import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import LoginPage from "./LoginPage";

type Respuesta = { status: number; body?: unknown };

function simularApi(rutas: Record<string, Respuesta>) {
  const fetchMock = vi.fn(async (url: string) => {
    const r = rutas[url.replace(/^\/api/, "")] ?? { status: 404, body: {} };
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
      status: r.status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const BASE: Record<string, Respuesta> = {
  "/auth/yo": { status: 401, body: { detail: { codigo: "sin_sesion", mensaje: "" } } },
  "/sistema/estado": { status: 200, body: { version: "0.1.0", version_minima: "0.1.0", actualizada: true, conexion_cifrada: false } },
};

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/login"]}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

test("enviar vacío muestra los mensajes obligatorios y no llama al API", async () => {
  const fetchMock = simularApi(BASE);
  montar();
  await userEvent.click(screen.getByRole("button", { name: "INICIAR SESIÓN" }));
  expect(await screen.findByText("Ingresa tu correo electrónico.")).toBeInTheDocument();
  expect(screen.getByText("Ingresa tu contraseña.")).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/auth/iniciar"))).toBe(false);
});

test("correo con formato incorrecto explica cómo corregir", async () => {
  simularApi(BASE);
  montar();
  await userEvent.type(screen.getByLabelText("Correo electrónico"), "usuario@trenmaya");
  await userEvent.tab();
  expect(await screen.findByText(/Ingresa un correo válido/)).toBeInTheDocument();
});

test("credenciales incorrectas muestran el aviso genérico", async () => {
  simularApi({
    ...BASE,
    "/auth/iniciar": { status: 401, body: { detail: { codigo: "credenciales", mensaje: "El correo o la contraseña no coinciden." } } },
  });
  montar();
  await userEvent.type(screen.getByLabelText("Correo electrónico"), "ana@trenmaya.gob.mx");
  await userEvent.type(screen.getByLabelText("Contraseña"), "incorrecta");
  await userEvent.click(screen.getByRole("button", { name: "INICIAR SESIÓN" }));
  expect(await screen.findByText("Credenciales incorrectas.")).toBeInTheDocument();
  expect(screen.getByText("La contraseña no es correcta.")).toBeInTheDocument();
});

test("cuenta bloqueada deshabilita el botón", async () => {
  simularApi({
    ...BASE,
    "/auth/iniciar": {
      status: 423,
      body: { detail: { codigo: "bloqueado", mensaje: "Acceso bloqueado temporalmente.", minutos: 15 } },
    },
  });
  montar();
  await userEvent.type(screen.getByLabelText("Correo electrónico"), "ana@trenmaya.gob.mx");
  await userEvent.type(screen.getByLabelText("Contraseña"), "lo-que-sea");
  await userEvent.click(screen.getByRole("button", { name: "INICIAR SESIÓN" }));
  expect(await screen.findByText("Acceso bloqueado temporalmente.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "INICIAR SESIÓN" })).toBeDisabled();
});

test("mostrar contraseña alterna el tipo de campo", async () => {
  simularApi(BASE);
  montar();
  const campo = screen.getByLabelText("Contraseña");
  expect(campo).toHaveAttribute("type", "password");
  await userEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
  expect(campo).toHaveAttribute("type", "text");
});
