# Markelyst

Markelyst es una aplicación mobile-first para llevar el mandado de una sola casa. Está construida con Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth y PostgreSQL. La interfaz está en español.

## Funciones

- Registro y login con Supabase Auth.
- Sesión persistente mediante cookies de Supabase y renovación automática.
- Lista activa con alta, edición, compra y eliminación de productos.
- Historial de productos comprados agrupado por fecha de compra y reutilización de listas cerradas.
- Nombre de usuario editable desde Configuración.
- Casa compartida mediante código de acceso.
- Auditoría visible de quién agregó/compró/completó y cuándo.
- Eliminación automática de listas y productos con más de 30 días.
- Polling ligero cada 5 segundos para reflejar cambios entre dispositivos.
- Tema claro, oscuro y minimalista; manifest PWA e instrucciones NFC.

## Requisitos

- Node.js 20.9 o posterior.
- Un proyecto de Supabase.

## Puesta en marcha

```bash
npm install
cp .env.example .env.local
npm run dev
```

1. Crea un proyecto en Supabase.
2. Abre **SQL Editor** y ejecuta completo `supabase/schema.sql`.
3. Copia la URL y la publishable key desde **Project Settings > API** a `.env.local` y a las variables de entorno de Vercel. También se acepta el nombre antiguo `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Decide si exigirás confirmación por correo en **Authentication > Providers > Email**. Si está activa, el usuario debe confirmar su correo antes de entrar.

Si ya ejecutaste una versión anterior y aparece `function gen_random_bytes(integer) does not exist`, ejecuta `supabase/fix-household-code.sql` una sola vez.

## Retención de datos

La función `cleanup_old_shopping_data()` elimina productos comprados con más de 30 días y listas activas o cerradas con más de 30 días. La aplicación la ejecuta durante las consultas; si necesitas borrado aunque nadie abra la app, puedes programarla con Supabase Cron.

Al marcar un producto como **Listo**, deja de aparecer en la lista activa y se registra en el historial con la fecha y hora del dispositivo que realizó la compra. La aplicación envía el instante del celular y la interfaz lo muestra en el horario local.

## Casa compartida

La primera cuenta crea la casa principal y comparte el código mostrado en Configuración. Las siguientes cuentas se registran y se unen usando ese código. Las políticas RLS limitan los datos a los miembros de la misma casa.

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
app/api/              API de autenticación, casa, listas y productos
components/           UI cliente y shell de navegación
lib/supabase/server.ts Cliente Supabase server-side con cookies
lib/server/auth.ts    Sesión y usuario actual de Supabase Auth
lib/data.ts           Operaciones de dominio sobre PostgreSQL
supabase/schema.sql   Tablas, trigger, RPC, RLS e índices
lib/api.ts            Cliente fetch usado por los componentes
lib/types.ts          Tipos y etiquetas compartidas
```

## Seguridad y alcance

La base usa Row Level Security (RLS). El frontend solo utiliza la publishable/anon key; nunca expongas una service-role key. El MVP asume una sola casa principal y una membresía por cuenta.
