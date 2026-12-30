# Segurinort · Sistema de gestión de seguridad

Aplicación web liviana para una empresa de guardias de seguridad (≈40 trabajadores, Copiapó).
No usa frameworks ni instalación: HTML, CSS y JavaScript puro (≈230 KB en total, sin dependencias externas).

## Cómo abrirla

- **Lo más simple:** doble clic en `index.html` (Chrome, Edge o Firefox).
- **Con servidor local** (necesario para probar la cámara desde otro equipo):
  ```bash
  python3 -m http.server 8080
  # abrir http://localhost:8080
  ```

Al entrar elige un perfil de demostración: **Administrador, Supervisor, Guardia o Cliente**.
La primera vez se cargan datos de ejemplo: 40 trabajadores, 5 clientes, 7 instalaciones, turnos 4x4, rondas, novedades y vuelos de dron.
Se pueden borrar en *Usuarios y ajustes → Respaldo de datos*.

## Landing page y logo

- `landing.html`: página pública de la empresa (servicios, sectores, plataforma, preguntas frecuentes y contacto con WhatsApp). Los botones "Ingresar al sistema" llevan a `index.html`.
- Logo oficial: `assets/logo-segurinort.png` / `.webp` (512 px, fondo transparente), `assets/logo-segurinort-sm.webp` (160 px, para menús), `assets/favicon.png` y `assets/apple-touch-icon.png`. Se usa en la landing, en el ingreso y menú del sistema y en el informe mensual.
- `assets/logo-mark.svg` y `assets/logo-segurinort.svg`: propuesta anterior en vectores; ya no se usan.

## Módulos

| Fase | Módulo | Qué hace |
|---|---|---|
| 1 | **Inicio** | Resumen del día: quién está de turno, cumplimiento de rondas, novedades abiertas, vencimientos y turnos sin cubrir |
| 1 | **Personal** | Ficha completa, credencial OS-10 con alertas, documentos con fotos, entrega de uniformes/EPP |
| 1 | **Clientes e instalaciones** | Clientes, contratos, puestos, horarios de turno y consignas |
| 1 | **Turnos** | Calendario semanal por puesto, ciclos 4x4/7x7/5x2, copia de semana, control de horas (42 h), ausencias y cruces |
| 1 | **Rondas QR** | Puntos de control con QR imprimible y cumplimiento por turno |
| 1 | **Libro de novedades** | Incidentes con fotos, gravedad, estado y resolución; exportación a Excel |
| 1 | **App del guardia** | Vista móvil: turno, consignas, escaneo QR, novedad con foto, entrega de turno, **botón de pánico** |
| 2 | **Supervisión** | Panel en vivo por instalación, alertas de pánico y visitas a puestos con checklist |
| 2 | **Portal del cliente** | El cliente ve sus rondas, novedades y vuelos; **informe mensual en PDF** |
| 2 | **Drones** | Bitácora de vuelos, equipos, mantenciones y credencial DGAC de pilotos |
| 2 | **Capacitación** | Matriz de cursos por trabajador con vencimientos |
| 3 | **Remuneraciones** | Horas, horas extra, noches, domingos y ausencias por mes; planilla CSV para el contador |
| 3 | **Inventario** | Radios, celulares, vehículos y otros equipos, con su asignación y mantención |
| 3 | **Reportes** | Novedades por mes/tipo/instalación, cumplimiento de rondas, horas extra y rotación |
| 3 | **Usuarios y ajustes** | Usuarios por rol, permisos, parámetros (jornada 42 h, cálculo de HE) y respaldos |
| T | **Modelos 3D** | Modelo liviano de cada instalación (construcciones, cercos, accesos, cámaras con cobertura, luminarias, puntos QR y guardias en vivo), editable, exportable a .glb y con opción de cargar el modelo real del dron |
| T | **Mapa en vivo** | Guardias en turno, camionetas y alertas sobre el mapa con geocercas; recorridos con km por fecha; vehículos y conexión con Traccar |

## Telemetría en terreno

- **GPS del guardia**: la app del guardia pide su consentimiento por escrito en pantalla. Si acepta, guarda su ubicación cada *N* minutos (5 por defecto) **solo mientras su turno está activo y la app está abierta**. Si sale del radio de la geocerca de su instalación, se genera una alerta "Fuera de perímetro".
- **Geocerca**: cada instalación tiene latitud, longitud y radio en metros (*Clientes → Instalaciones*). Para obtener las coordenadas, en Google Maps haz clic derecho sobre el lugar y luego clic en los números para copiarlos.
- **Camionetas**: se registran en *Mapa en vivo → Vehículos y Traccar*. Para recibir posiciones reales necesitas un GPS en cada vehículo (por ejemplo Teltonika FMB920 con chip de datos) y un servidor [Traccar](https://www.traccar.org), que es gratuito. En `traccar.xml` hay que permitir el origen de la app con `<entry key='web.origin'>*</entry>`. Usa un usuario de Traccar de solo lectura, porque la contraseña queda guardada en el navegador.
- **Vuelos de dron**: en *Drones → Vuelos → Importar registro (CSV)* se carga el CSV de Airdata UAV o un registro DJI convertido a CSV. La app calcula la ruta, la distancia, la altura máxima y la duración, y la ruta se ve en el mapa al abrir el vuelo. Hay un archivo de ejemplo en `docs/ejemplo-vuelo-airdata.csv`.
- **Rondas en el mapa** (*Mapa en vivo → Rondas*, o el botón "Mapa" de cada turno en *Rondas QR*): para cada turno muestra los puntos QR coloreados (verde completo, amarillo incompleto, rojo omitido) con su conteo, el orden en que se marcaron y dónde se escaneó realmente cada uno. Las marcaciones se agrupan en **rondas** (vueltas): empieza una nueva cuando se repite un punto ya marcado en la vuelta en curso. Cada ronda tiene su color, flechas que indican la dirección y el tiempo de cada tramo (al pasar el mouse en el mapa 2D, o en el panel del modelo 3D). Los tramos de 15 min o más se destacan como **pausa**, y también se muestra el tiempo entre una ronda y la siguiente. Con un clic en una ronda se ve solo esa. Las marcaciones hechas a más de 50 m del punto (configurable; se descuenta la precisión del GPS) quedan como **sospechosas**, en rojo y con una línea hasta su punto, porque pueden indicar un QR fotografiado o copiado. En los **Modelos 3D** está la misma capa (casillero "Rondas"): se elige el turno en el panel, los puntos QR toman su color y se ven, sobre el terreno, las esferas donde se escaneó cada marcación numeradas en orden, la línea del recorrido y las marcaciones lejanas en rojo con su distancia. Haciendo clic en un punto de la lista, la cámara se acerca a él. Esta capa no se incluye al descargar el .glb. Para que funcione, cada punto QR necesita latitud y longitud, y el celular del guardia debe entregar su ubicación al escanear.
- **Satélite / Calles**: todos los mapas (En vivo, Rondas, Recorridos) tienen un selector arriba a la derecha para cambiar entre el mapa de calles (OpenStreetMap) y la foto satelital (Esri World Imagery, que exige mostrar la atribución). La elección se recuerda mientras la app está abierta.
- **Modelos 3D** (*Clientes → Modelos 3D*, o el botón "Ver 3D" en cada instalación): cada instalación con coordenadas recibe un modelo generado desde una plantilla según su tipo: minería, bodega, local comercial, condominio, centro de distribución, patio de camiones, obra, planta fotovoltaica o agrícola. Se puede editar: clic en un elemento para cambiar sus medidas, moverlo, duplicarlo o eliminarlo, o agregar casetas, cámaras, torres, luminarias y portones. El botón "Importar edificios OSM" trae las huellas reales de OpenStreetMap. Cada modelo ocupa entre 1 y 7 KB de datos. Se puede descargar en `.glb` y también cargar el modelo real del dron (`.glb` de WebODM o Polycam), que se guarda en el navegador (IndexedDB) y **no entra en el respaldo JSON**. El motor 3D es three.js (MIT, 0,8 MB) y se carga solo al abrir un modelo. El suelo del modelo usa el **relieve real** (AWS Terrain Tiles, gratuito, con unos 5 a 10 m de detalle): cercos, caminos y zonas siguen la pendiente, y las construcciones en ladera parten desde su esquina más baja. El panel muestra la altitud y el desnivel del área. Se puede apagar con el casillero "Relieve", y sin internet el suelo queda plano.
- **Pánico**: la alerta guarda la ubicación. Además ofrece un botón para avisar por WhatsApp al número configurado, con un enlace de Google Maps.
- **Retención**: las ubicaciones y los recorridos se borran solos después de 90 días (configurable).
- **Limitación**: una página web solo puede leer el GPS **mientras está abierta en pantalla**. Para un seguimiento con el celular bloqueado se necesita una app nativa (por ejemplo empaquetando esta app con Capacitor) o la app gratuita *Traccar Client* en el celular del guardia.
- **Legal**: según el Código del Trabajo y la Ley 21.719, el control por GPS debe informarse por escrito, idealmente en el Reglamento Interno, aplicarse solo en horario laboral y ser proporcional. El consentimiento que registra la app no reemplaza esa cláusula.

## Importante: dónde se guardan los datos

Esta versión guarda todo en el **navegador del equipo** (localStorage, máx. ~5 MB).
Por eso:

- Los datos **no se comparten entre equipos**. El celular de un guardia no ve lo que se carga en la oficina.
  Sí se sincronizan las pestañas del mismo navegador; puedes probar la alerta de pánico abriendo dos pestañas.
- Descarga un **respaldo** semanal (*Usuarios y ajustes → Respaldo*).
- El ingreso es de demostración (sin contraseña).

Para usarla en la operación real con los celulares de los guardias, falta conectarla a una base de datos en línea.
Toda la app pasa por `SG.db` en `js/store.js`, así que basta con cambiar ese archivo. Opciones gratuitas o casi gratuitas:

- **Supabase** (plan gratuito): base de datos, inicio de sesión real y archivos para las fotos.
- **PocketBase**: un solo programa en un servidor VPS económico.

Para publicarla gratis: GitHub Pages, Netlify o Cloudflare Pages. La cámara del celular exige HTTPS, y esos servicios ya lo incluyen.

## Registro de visitas (Cloudflare)

La carpeta `cloudflare/` registra IP, fecha, país, página y navegador de cada visita. Solo la primera vez:

```bash
cd cloudflare
npx wrangler d1 create segurinort-visitas      # copiar el database_id a wrangler.toml
npx wrangler d1 execute segurinort-visitas --remote --file schema.sql
```

Publicar (siempre con este script; si no, se pierde el registro): `./publicar.sh`

Ver las últimas visitas (hora de Chile continental), desde `cloudflare/`:

```bash
npx wrangler d1 execute segurinort-visitas --remote --command "SELECT datetime(fecha, '-3 hours') AS hora_verano, ip, pais, pagina, navegador FROM visitas ORDER BY id DESC LIMIT 50"
```

En horario de invierno usar `-4 hours`. Los registros de más de 30 días se borran con la siguiente visita.

## Aspectos legales que la app NO reemplaza

- **Registro de asistencia:** el oficial debe ser el libro en papel o un sistema certificado por la Dirección del Trabajo.
  Los turnos de la app son planificación.
- **Facturación:** usar el sistema gratuito del SII.
- **LRE y Previred:** la planilla exportada sirve de base, pero no es el formato oficial del LRE.

## Estructura

```
index.html
css/styles.css          diseño
js/store.js             datos, fechas, reglas de negocio y datos de ejemplo
js/ui.js                componentes: íconos, modales, formularios, tablas, gráficos
js/app.js               menú, rutas, sesión y permisos
js/modules/*.js         un archivo por módulo
vendor/qrcode.js        generador de QR (Kazuhiko Arase, licencia MIT)
vendor/leaflet/         mapas Leaflet 1.9.4 (licencia BSD-2); los mapas base son de OpenStreetMap
vendor/three/           three.js r170 (MIT) con OrbitControls, GLTFLoader y GLTFExporter, más lector de mosaicos vectoriales (BSD-3), usado en Modelos 3D
docs/                   archivo CSV de ejemplo de un vuelo de dron
```
# Segurinort
