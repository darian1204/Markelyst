# Mandado de la casa

Aplicación mobile-first para llevar el mandado de una sola casa. Está construida con Next.js App Router, TypeScript, Tailwind CSS y SQLite local mediante `better-sqlite3`. La interfaz está en español.

## Funciones

- Registro y login local con email/contraseña.
- Lista activa con alta, edición, compra y eliminación de productos.
- Historial de productos comprados agrupado por fecha de compra y reutilización de listas cerradas.
- Nombre de usuario editable desde Configuración.
- Casa compartida mediante código de acceso.
- Auditoría visible de quién agregó/compró/completó y cuándo.
- Eliminación automática de listas y productos con más de 30 días.
- Polling ligero cada 5 segundos para reflejar cambios entre dispositivos sin un servicio Realtime remoto.
- Tema claro, oscuro y minimalista; manifest PWA e instrucciones NFC.

## Requisitos

- Node.js 20.9 o posterior.
- Un servidor con disco persistente. SQLite no es adecuado para despliegues serverless efímeros como una función de Vercel sin almacenamiento persistente.

## Puesta en marcha

```bash
npm install
cp .env.example .env.local
npm run dev
```

Abre `http://localhost:3000`. La base se crea automáticamente en `.data/listamercado.sqlite` al iniciar la primera operación. Puedes cambiar la ubicación con:

```dotenv
SQLITE_DB_PATH=/ruta/absoluta/listamercado.sqlite
```

No subas `.data/` al repositorio: contiene cuentas, sesiones y listas.

## Retención de datos

En cada acceso a SQLite se ejecuta la limpieza de sesiones expiradas y de listas cuya fecha de creación (activas) o finalización (completadas) supera 30 días. Las sesiones normales son persistentes hasta cerrar sesión; el navegador conserva la cookie durante 10 años, salvo que el usuario borre sus cookies. La eliminación usa `ON DELETE CASCADE`, por lo que los productos también desaparecen.

Al marcar un producto como **Listo**, deja de aparecer en la lista activa y se registra en el historial con la fecha y hora del dispositivo que realizó la compra. La aplicación envía el instante del celular y lo muestra en el horario local del dispositivo.

La retención se calcula en el servidor. Cambiar el reloj del equipo o restaurar una copia antigua de la base puede alterar cuándo se ejecuta la limpieza; realiza respaldos solo si aceptas esa política de expiración.

## Casa compartida

La primera cuenta crea la casa principal y comparte el código mostrado en Configuración. Las siguientes cuentas se registran y se unen usando ese código. La base es local al servidor, así que los dispositivos deben acceder al mismo servidor y a su mismo archivo SQLite.

## NFC

Programa una etiqueta NFC con `https://tu-dominio.com/casa/mandado` usando, por ejemplo, NFC Tools. La etiqueta abre la URL, pero no salta el login. Usa HTTPS en producción.

## Comandos de calidad

```bash
npm run lint
npm run typecheck
npm run build
```

## Estructura relevante

```text
app/api/              API local de autenticación, casa, listas y productos
components/           UI cliente y shell de navegación
lib/server/database.ts SQLite, esquema, índices y limpieza de 30 días
lib/server/auth.ts    Contraseñas con scrypt y sesiones en cookie httpOnly
lib/data.ts           Operaciones de dominio sobre SQLite
lib/api.ts            Cliente fetch usado por los componentes
lib/types.ts          Tipos y etiquetas compartidas
```

## Seguridad y alcance

Las contraseñas no se guardan en claro: se derivan con `scrypt` y las sesiones usan tokens aleatorios en cookies `httpOnly`. El cierre de sesión invalida el token. El MVP asume una sola casa compartida y una membresía máxima por cuenta. No ofrece service worker offline ni sincronización si se ejecutan varias instancias con archivos distintos.
