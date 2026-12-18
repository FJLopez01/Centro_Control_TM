# Centro de Control · CGOFP

Aplicación interna de la Coordinación General de Operación Ferroviaria de Pasajeros para gestionar colaboradores, vacaciones e incidencias desde un solo lugar, con trazabilidad completa.

## Identidad visual: Línea C

Todo el frontend sigue la **Línea C**, la única dirección de diseño vigente desde el 2 de diciembre de 2026.

- **Tipografía:** Bricolage Grotesque para títulos y Manrope para texto. Las cifras usan `tabular-nums` para que las columnas alineen.
- **Color por módulo:** cada módulo tiene su acento (Colaboradores en índigo) y cada Dirección y denominación su color propio, definidos como tokens en `frontend/src/estilos/tokens.css`.
- **Movimiento con intención:** entradas escalonadas, credenciales con inclinación al cursor, modales con sacudida ante errores. Todo se desactiva con `prefers-reduced-motion`.
- **Sin etiquetas de prueba en pantalla:** los datos locales son sintéticos, pero la interfaz se presenta como la final.

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19, TypeScript 7 (estricto), Vite 8, Tailwind CSS 4, React Router 8, lucide-react |
| Pruebas | Vitest + Testing Library (jsdom) |
| Base de datos | PostgreSQL con migraciones Alembic (`db/`) |
| Backend | FastAPI (pendiente) |

El frontend consume sus datos a través de una capa de servicios (`frontend/src/servicios/contratos.ts`). Hoy la implementación es local (`servicios/local`, con `localStorage`). Para conectar la API basta con escribir otra implementación de esos contratos y cambiarla en `ProveedorServicios`.

## Estructura

```
.
├── db/                         Base de datos aprobada (2026-12-09)
│   ├── ARQUITECTURA.md         Modelo, reglas y seguridad
│   ├── sql/                    Esquema, funciones, vistas, catálogos, permisos
│   ├── migraciones/            Alembic (nunca editar 0001–0005: cambios en revisión nueva)
│   └── pruebas/                Pruebas de integridad con datos sintéticos
└── frontend/
    └── src/
        ├── acceso/             Pantalla de acceso y menú de bienvenida
        ├── marco/              Marco común de los módulos y cambio de módulo
        ├── config/modulos.ts   Módulos, secciones y rutas
        ├── modulos/
        │   ├── colaboradores/  Directorio, expediente, alta, Comisionados y Movimientos
        │   │   └── movimiento/ Flujo guiado de 3 pasos y formularios por tipo
        │   └── vacaciones/     Calendario, Vacacionista, Solicitudes, Carga masiva, Documentos, Configuración y reglas de periodos, semestres e inhábiles
        ├── servicios/          Contratos + implementación local
        ├── sesion/             Sesión y rutas protegidas
        ├── componentes/        Piezas reutilizables (diálogo, aviso, capa…)
        ├── estilos/            Tokens y estilos base de la Línea C
        └── pruebas/            Pruebas de navegación, reglas y pantallas
```

La carpeta `Base de Datos/` (padrón real) está excluida del repositorio y nunca se sube.

## Reglas de negocio por módulo

### 01 · Colaboradores

- **Dashboard:** plantilla vigente (activos en CGOFP + comisionados recibidos; los enviados y las bajas no suman), activos, recibidos por coordinación de origen y enviados por coordinación destino.
  - Desgloses por Dirección, tipo de contrato, sede, tipo de personal y denominación. Un clic en cualquier barra o categoría filtra todo el tablero; un segundo clic quita el filtro.
  - Cada desglose se calcula con todos los criterios menos el suyo, así siempre muestra las alternativas.
  - Los criterios viven en la URL; si una combinación no tiene resultados se ofrece limpiar filtros.
- **Directorio:** credenciales con búsqueda por nombre, N.º de empleado, CURP o puesto (sin distinguir acentos), estatus (Activo · CGOFP, Comisionado, Baja) y filtros por Dirección, sede y denominación con conteos. 10 credenciales por página; cualquier cambio de filtro vuelve a la página 1. Los filtros viven en la URL, así que se pueden compartir.
- **Alta en 4 pasos:** Identificación, Laboral, Organización y Expediente.
  - N.º de empleado de 5 a 6 dígitos y único; CURP (18) y RFC (13) con formato oficial y sin duplicados.
  - Edad de 18 a 75 años; ingreso a partir de 2019, no futuro y con 18 años cumplidos.
  - Personal militar: grado, escalón y matrícula obligatorios. Personal civil: grado académico adaptado al género.
  - Personal propio (CGOFP) elige puesto del organigrama; no se puede ocupar una plaza única ya ocupada. Los maquinistas indican a qué Subgerente reportan.
  - Personal externo queda como **Comisionado** con su coordinación y su puesto de origen.
  - El expediente (acta, RFC, NSS, comprobante de domicilio, INE) es opcional en el alta.
  - Cerrar con datos capturados pide confirmación.
- **Comisionados:** Recibidos (de otras coordinaciones hacia CGOFP) y Enviados (de CGOFP hacia otras) se consultan siempre por separado, con el saldo neto entre ambos.
  - Vigencia: Vigente, Por vencer (30 días o menos), Vencida (sigue activa hasta concluirla), Concluida o Sin vigencia registrada.
  - Enviar en comisión solo a personal propio activo sin una comisión en curso; conserva su plaza.
  - Prórroga con oficio y fecha posterior al término actual; conclusión no anterior al inicio.
  - Una comisión nueva no puede traslaparse con la anterior.
  - Al concluir, el recibido regresa a su coordinación (se conserva su expediente) y el enviado vuelve a Activo.
  - Cada movimiento pasa por confirmación con el antes → después y queda en la bitácora.
- **Movimientos:** un colaborador en foco (en la URL), cuatro acciones y la bitácora. Las acciones que no aplican a la persona en foco se muestran deshabilitadas con el motivo.
  - Todos los movimientos siguen el mismo flujo: Colaborador → Datos del movimiento → Confirmar (antes → después).
  - **Información personal:** teléfono de 10 dígitos, correo válido, grado; al personal militar se le exigen escalón y matrícula. Documentos del expediente (PDF, JPG o PNG hasta 10 MB). Se necesita al menos un cambio.
  - **Puesto, adscripción y plaza:** dirección, puesto del organigrama, plaza, sede, fecha efectiva y motivo. No se puede ocupar una plaza única o un identificador de plaza ya ocupados (la plaza actual de la persona sí cuenta como suya). Los maquinistas indican a qué Subgerente reportan. Al personal externo solo se le cambian dirección, sede y puesto de origen.
  - **Comisión:** el mismo flujo de Comisionados (enviar, registrar vigencia, prorrogar o concluir).
  - **Baja:** motivo del catálogo, fecha efectiva no anterior al ingreso y observaciones opcionales. Antes de confirmar se listan las consecuencias, y hay que escribir el N.º de empleado. La plaza queda vacante y una comisión activa se concluye con la misma fecha. Una persona dada de baja ya no admite movimientos.
  - **Bitácora:** del más reciente al más antiguo, agrupada por día, con usuario y detalle. Filtros por tipo (la conclusión de comisión cuenta como comisión), búsqueda y "Solo esta persona". Indicadores de los últimos 30 días.

- **Organigrama:** Coordinación → Direcciones → Gerencias → Subgerencias → Puestos, con el titular (o la vacante) de cada unidad y la ocupación de cada puesto.
  - Tipos de plaza: Titular único, Multiplaza (A1, A2… hasta las plazas autorizadas) y Multiplaza vinculada: cada maquinista reporta al Subgerente A1 o al A2. Las bajas no ocupan plaza; el personal enviado en comisión conserva la suya.
  - El selector de plazas del alta ofrece las plazas autorizadas del puesto (o más, si ya hay alguien registrado en una plaza mayor).
  - Vista completa o por dirección; búsqueda por unidad o titular (sin distinguir acentos) que conserva la ruta jerárquica, y filtro por tipo de plaza o con vacantes. Vista, dirección, búsqueda, filtro y nodo elegido viven en la URL.
  - El panel muestra el resumen de la estructura o el detalle del nodo: ruta, plazas autorizadas, ocupadas y vacantes, ocupantes (abren su expediente) y la vinculación de maquinistas. Una plaza vacante abre el alta con el puesto y la plaza ya elegidos.
  - **Administrar estructura:** la edición se hace sobre un borrador; nada cambia hasta confirmar «Revisar y guardar» (con casilla de confirmación y la lista de cambios con su impacto).
    - Renombrar unidades y puestos (el titular se deriva: «Gerencia de X» → «Gerente de X»), nombre corto de las direcciones y nombre del puesto del Coordinador.
    - Cambiar un puesto entre titular único y multiplaza, y sus plazas autorizadas (2 a 99, códigos A1 … A99). No se puede volver de titular único un puesto con más de una plaza ocupada ni bajar de la plaza ocupada más alta; los maquinistas conservan sus plazas vinculadas.
    - Agregar direcciones (numeración consecutiva), gerencias, subgerencias y puestos dentro de una unidad existente o creando también la unidad superior; lo agregado se puede quitar del borrador.
    - Nombres de al menos 4 caracteres y sin repetir en el mismo nivel; las direcciones requieren nombre corto.
    - Al guardar, el organigrama, el selector de puestos del alta y los expedientes usan la nueva estructura, y quien cambia de tipo de plaza queda en la plaza que le corresponde (única o A1…).
    - Salir de la sección o cerrar la pestaña con cambios sin guardar pide confirmación.

### 02 · Vacaciones y portal del colaborador

- Dos semestres por año: enero–junio y julio–diciembre.
- 10 días por semestre si los 6 meses de antigüedad se cumplen a más tardar el último día del semestre; se pueden usar desde el día en que se cumplen.
- 4 periodos de 5 días. Para tomar 10 días seguidos se juntan los periodos 1+2 o 3+4, nunca 2+3.
- Los días **no se acumulan**: vencen al cerrar el semestre.
- Fines de semana, feriados de la LFT e inhábiles de la empresa no se descuentan.
- Una licencia médica que se cruza con vacaciones genera un aviso y permite reprogramar los días afectados.
- Flujo de solicitudes: aprobación del Director del área y firma del Coordinador General.
- **Calendario:**
  - Vistas de semana, mes y año (la semana empieza en lunes) con flechas e «Ir a hoy». La vista, la fecha y los filtros quedan en la URL.
  - Color por Dirección. Filtros por Dirección (también desde la leyenda) y Denominación. Las nuevas fechas de los cambios en proceso se pueden mostrar u ocultar.
  - Indicadores: quién está fuera hoy, cambios en proceso (con el Director / por firmar), periodos que coinciden con licencia médica y días del semestre actual aún sin programar.
  - El detalle de cada periodo muestra días efectivos y en calendario, su lugar en el semestre («Periodo 3», «Periodos 3 y 4»), el saldo, los festivos que lo alargan y quién más de la Dirección coincide.
  - Un periodo se guarda como inicio + días hábiles; su fin se recorre con fines de semana e inhábiles activos. Un periodo que coincide con licencia médica no descuenta saldo.
  - Catálogo base de inhábiles: art. 74 de la LFT (con lunes móviles) más Jueves y Viernes Santo, 24 y 31 de diciembre por acuerdo interno.
- **Vacacionista:**
  - Una fila por colaborador con antigüedad, saldo de cada semestre del año elegido (dos bloques de 5 días: usado, libre, vencido o en licencia), días ocupados, próximas vacaciones y estado.
  - Estado: «De vacaciones» hoy, «Solicitud pendiente» si tiene un cambio en proceso, «Sin saldo» (o «Sin derecho aún») en el semestre actual, «Con saldo» en otro caso.
  - Búsqueda por nombre o N.º, filtros por Dirección, Denominación y estado (con conteos), año actual o siguiente y orden por cualquier columna; todo queda en la URL.
  - El panel del colaborador (`?colaborador=`) muestra días usados del año, semestres, días vencidos, licencias que obligan a reprogramar, periodos y solicitudes; «Ver en el calendario» abre su siguiente periodo.
- **Solicitudes:**
  - Registro interno: el personal administrativo captura la solicitud que el colaborador entregó por escrito, por correo institucional o en ventanilla (colaborador, periodo futuro, nuevo inicio, motivo de al menos 10 caracteres y fecha de recepción). El nuevo periodo conserva sus días hábiles y su inicio se recorre al siguiente día hábil. Un periodo con un cambio en proceso no admite otro.
  - Ruta: el Director de la Dirección aprueba o rechaza (con motivo); la Coordinación de la CGOFP firma, y aprueba los de la Coordinación General. Solo la firma mueve el periodo en el calendario y el saldo.
  - Alertas preventivas: tamaño distinto de 5 o 10 días hábiles, cruce o cambio de semestre, saldo insuficiente (contando lo que se libera), menos de 6 meses de antigüedad, licencia médica, empalme con otro periodo propio y traslape con compañeros de la misma Dirección y sede (3 o más: cobertura en riesgo). Aprobar o firmar con alertas pide confirmar que se revisaron.
  - «Viendo como» simula cada rol (Registro, Directores y Coordinación) mientras no existan permisos por usuario. Los responsables se toman de los titulares de la plantilla.
  - Etapa, rol, búsqueda, Dirección y la solicitud abierta (`?folio=`) quedan en la URL. Mientras no exista el API, los cambios se guardan en este navegador sobre los datos de prueba.
- **Carga masiva:**
  - Archivo `.xlsx` (primera hoja) o `.csv` (coma o punto y coma) con un renglón por colaborador: N.º de empleado, Nombre, Periodo 1 a Periodo 4. El `.xlsx` se lee en el navegador sin dependencias.
  - Cada celda lleva un rango: `08/02/2027 al 12/02/2027`, `2027-02-08 al 2027-02-12` o `8 al 12 feb 2027`. Para 10 días seguidos se escribe el rango en el Periodo 1 (o 3) y el siguiente se deja vacío o igual; solo se unen 1 + 2 o 3 + 4.
  - Antes de guardar se revisa cada renglón: N.º en el directorio vigente, N.º repetido, nombre distinto (advertencia), formato y fechas inexistentes, semestre correcto, 5 o 10 días hábiles, empalmes entre sí y con lo ya programado, 6 meses de antigüedad, saldo del semestre y licencias médicas (advertencia). Los festivos se informan y no se descuentan.
  - Un renglón con error se omite completo; las advertencias se incluyen salvo que se excluyan. Nada se guarda hasta confirmar. Hay una plantilla `.csv` descargable y un archivo de ejemplo con datos de prueba.
- **Documentos:**
  - Remisión de los Periodos Vacacionales: por año y Dirección (o las 3), ordenada por Dirección y apellido, con los periodos programados y la marca «reprogramar» cuando cruzan una licencia médica.
  - Solicitud de Cambio de Vacaciones: el formato de una solicitud elegida, con fechas originales y nuevas, días hábiles, motivo y quién aprobó y firmó.
  - Ambos tienen vista previa y se descargan como `.docx`, generados en el navegador sin dependencias; llevan la leyenda «Documento generado con datos de prueba» mientras no haya backend.
- **Configuración (catálogo de días inhábiles):**
  - Descansos obligatorios del Art. 74 de la LFT e inhábiles por acuerdo interno, por año, con un mapa anual y el impacto de cada fecha en los periodos programados.
  - Agregar (fecha y nombre obligatorios, sin repetir fecha), activar o desactivar y eliminar. Un día inactivo se trabaja y sí descuenta; eliminar pide confirmación y, si la fecha es de la LFT, sugiere solo desactivarla.
  - Al guardar, las fechas de fin de todos los periodos se recalculan con el catálogo nuevo.
- Programan vacaciones los activos y los comisionados recibidos. Mientras no exista el API, el programa, las solicitudes y las licencias médicas son datos de prueba generados localmente.
- Portal del colaborador: acceso con número de empleado y una contraseña temporal inicial que debe cambiarse en el primer ingreso. El portal será una sección de este mismo sistema.

### 03 · Incidencias

- 6 tipos de documento en PDF: Aviso, Oficio de comisión, Licencia ordinaria, Licencia médica, Amonestación y Acta administrativa.
- **Bitácora:**
  - Registros agrupados por mes de captura, del más reciente al más antiguo, de 24 en 24.
  - Filtros por tipo (varios a la vez, con conteo y proporción), búsqueda por nombre, N.º o folio, Dirección, sede y fechas (mes en curso, últimos 90 días, semestre o rango personalizado; un rango invertido se señala).
  - «Pulso del expediente» resume lo filtrado por tipo; avisa cuántas licencias médicas cruzan vacaciones y quién está fuera hoy por licencia o comisión.
- **Expedientes:** lista de la plantilla ordenada por número de incidencias, con buscador por nombre o N.º; la persona elegida queda en la URL (`?colaborador=`). El expediente muestra el conteo por tipo, sus vacaciones programadas del semestre en curso en adelante y la línea de tiempo de documentos por mes, cada uno con su PDF.
- **Visor de PDF:** hoja con el cuerpo del documento según su tipo, hojas y zoom, recorrido con ← → por la bitácora filtrada o el expediente de la persona, detalle, historial de la persona y descarga. Mientras no haya backend, el PDF descargado se genera en el navegador con los datos del registro y la leyenda «sin validez oficial».
- **Aviso de cruce:** cuando una licencia médica se empalma con vacaciones, se notifica para reprogramar. Solo cuentan los días hábiles del empalme. Las licencias médicas son las mismas que usa Vacaciones.
- **Avisos de cruce:** total pendiente y días hábiles por reprogramar; pestañas Todos, Pendientes de reprogramar y Reprogramación solicitada (en la URL, `?estado=`). Cada aviso muestra la licencia, el periodo, una franja de días con el cruce marcado, el mensaje para el colaborador (`?aviso=`) y el PDF de la licencia. El aviso pasa a «Reprogramación solicitada» cuando el periodo ya tiene una solicitud de cambio en Vacaciones.
- **Registro de incidencias en 3 pasos:** «Registrar incidencia» en la Bitácora y «Registrar para esta persona» en Expedientes (empieza en el paso 2). Colaborador → tipo y datos (folio, fechas, motivo, observaciones de al menos 10 caracteres) → documento .PDF obligatorio (se revisa la extensión, el encabezado `%PDF-` y un máximo de 10 MB). Cada paso se valida antes de avanzar y descartar lo capturado pide confirmación.
- Una licencia médica que cae sobre vacaciones programadas muestra el cruce al capturarla y, al guardar, genera su aviso de cruce.
- Mientras no exista el API, la bitácora es un conjunto de datos de prueba generado localmente; lo registrado se guarda en este navegador, solo con los datos del PDF (nombre, peso y páginas), no el archivo.

## Instalación y ejecución

Requisitos: Node.js 22 o superior.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Otros comandos:

```bash
npm test           # pruebas
npm run typecheck  # verificación de tipos
npm run build      # compilación de producción
```

La cuenta local de desarrollo está en `frontend/src/servicios/local/semilla.ts`. Las altas que se registran localmente se guardan en el navegador (`localStorage`).

Para la base de datos, consulta `db/migraciones/README.md`. La conexión se toma de la variable de entorno `SCC_DATABASE_URL`; ninguna credencial va en el repositorio.

## Estado

- [x] Base de datos aprobada con migraciones y pruebas de integridad
- [x] Estructura base, tokens de la Línea C y navegación entre módulos
- [x] Acceso con bloqueo tras 5 intentos fallidos
- [x] Colaboradores · Directorio, expediente de consulta y alta en 4 pasos
- [x] Colaboradores · Comisionados recibidos y enviados con gestión de vigencias
- [x] Colaboradores · Movimientos: información, puesto, comisión y baja con bitácora
- [x] Colaboradores · Dashboard con indicadores y filtros cruzados
- [x] Colaboradores · Organigrama de consulta
- [x] Colaboradores · Edición de la estructura del organigrama
- [x] Vacaciones · Calendario
- [x] Vacaciones · Vacacionista
- [x] Vacaciones · Solicitudes
- [x] Vacaciones · Carga masiva
- [x] Vacaciones · Documentos
- [x] Vacaciones · Configuración
- [ ] Portal del colaborador
- [x] Incidencias · Bitácora y visor de PDF
- [x] Incidencias · Expedientes
- [x] Incidencias · Avisos de cruce
- [x] Incidencias · Registro de incidencias en 3 pasos
- [ ] Backend FastAPI y conexión del frontend a la API
