import { Navigate, Route, Routes } from "react-router-dom";
import { useEstadoSistema } from "./api/sistema";
import { rutasColaboradores } from "./modulos/colaboradores/rutas";
import { MODULOS } from "./modulos/registro";
import ModuloEnConstruccion from "./modulos/ModuloEnConstruccion";
import AppShell from "./shell/AppShell";
import Inicio from "./shell/Inicio";
import LoginPage from "./shell/LoginPage";
import { RequiereModulo, RutaProtegida } from "./shell/RutaProtegida";
import VersionDesactualizada from "./shell/VersionDesactualizada";

export default function App() {
  const estado = useEstadoSistema();
  if (estado.data && !estado.data.actualizada) {
    return <VersionDesactualizada estado={estado.data} />;
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {rutasColaboradores}
      <Route
        element={
          <RutaProtegida>
            <AppShell />
          </RutaProtegida>
        }
      >
        <Route index element={<Inicio />} />
        {MODULOS.filter((m) => m.id !== "colaboradores").map((m) => (
          <Route
            key={m.id}
            path={m.ruta.slice(1)}
            element={
              <RequiereModulo modulo={m.id}>
                <ModuloEnConstruccion modulo={m} />
              </RequiereModulo>
            }
          />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
