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
- Captura inteligente opcional de varios productos, autocompletado aprendido por casa, correcciones contextuales y alias compartidos.
- Presupuesto estimado del mandado con precios de Walmart y Alsuper, snapshots históricos y preferencias de productos por casa.
- Resumen manual del historial de los últimos 30 días, con caché de 24 horas.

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

## IA opcional

La IA se ejecuta únicamente en rutas del servidor y nunca recibe contraseñas, tokens ni la base completa. Configura en `.env.local`:

```env
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5-nano
AI_FEATURES_ENABLED=true
```

`gpt-5-nano` está verificado en la documentación oficial de OpenAI y puede cambiarse por otro modelo compatible mediante `OPENAI_MODEL`. Si falta la clave, la IA está desactivada o falla la red, Markelyst usa el catálogo de la casa y la inferencia local. Los resultados claros se agregan directamente; solo las ambigüedades muestran una revisión compacta.

Si ya ejecutaste `supabase/schema.sql`, ejecuta también `supabase/product-aliases.sql` para agregar o ampliar el catálogo aprendido por casa con RLS. El archivo completo `schema.sql` ya incluye esa estructura para instalaciones nuevas.

Si ya ejecutaste una versión anterior y aparece `function gen_random_bytes(integer) does not exist`, ejecuta `supabase/fix-household-code.sql` una sola vez.

Para habilitar varias casas en una base existente, ejecuta `supabase/multi-households.sql` una sola vez. No borra la casa ni los datos actuales; permite crear casas adicionales y regenerar sus tokens privados.

## Precios del mandado

Para instalaciones existentes, ejecuta `supabase/shopping-prices.sql` una sola vez en Supabase SQL Editor. En instalaciones nuevas, las tablas ya están incluidas en `supabase/schema.sql`. Después configura `FIRECRAWL_API_KEY` en `.env.local` y en Vercel. Sin esa variable, la app conserva y muestra snapshots guardados, pero no hace búsquedas nuevas.

La estimación muestra mínimo, estimado y máximo por lista, conserva la fuente y fecha de cada precio, y no bloquea el mandado cuando una tienda no devuelve una coincidencia confiable. Las preferencias se administran desde **Configuración → Preferencias de precios**.

## Retención de datos

La función `cleanup_old_shopping_data()` elimina pendientes y omitidos con más de 7 días, productos comprados con más de 30 días y listas activas o cerradas con más de 30 días. La aplicación la ejecuta durante las consultas; si necesitas borrado aunque nadie abra la app, puedes programarla con Supabase Cron usando `supabase/cleanup.sql`.

Al marcar un producto como **Listo**, deja de aparecer en la lista activa y se registra en el historial con la fecha y hora del dispositivo que realizó la compra. La aplicación envía el instante del celular y la interfaz lo muestra en el horario local.

## Casa compartida

Cada cuenta puede crear varias casas o unirse usando el token privado de otra casa. El selector de casa activa mantiene listas, historial, aprendizaje y preferencias separados. Las políticas RLS limitan los datos a los miembros de la casa seleccionada.

## NFC

Programa una etiqueta NFC con `https://tu-dominio.com/casa/mandado` usando, por ejemplo, NFC Tools. La etiqueta abre la URL, pero no salta el login. Usa HTTPS en producción.

## Comandos de calidad

```bash
npm run lint
npm run typecheck
npm run build
npm test
npm run test:critical   # requiere el servidor local activo
npm run audit:deps      # requiere conexión
```

## Mantenimiento y recuperación

Desde **Configuración → Exportar y respaldar** puedes descargar la lista en texto o CSV, copiarla al portapapeles, descargar el historial y crear un respaldo JSON completo.

Checklist manual:

- Desconectar internet: la app debe mostrar el aviso sin conexión y conservar la lista ya cargada.
- Simular una respuesta lenta: una operación debe fallar en aproximadamente 12 segundos y quedar registrada localmente.
- Abrir la lista en dos teléfonos: el refresco automático cada 5 segundos debe reflejar cambios remotos.
- Recargar/cerrar durante una operación: confirmar que la pantalla vuelve a cargar desde el servidor.
- Expirar la sesión: una respuesta 401 redirige al login.
- Probar teclado y VoiceOver: todos los iconos tienen etiqueta, los botones principales miden al menos 44 px y los temas conservan foco visible.

## Estructura relevante

```text
app/api/              API de autenticación, casa, listas y productos
app/api/shopping/     Presupuesto e historial de precios
app/api/ai/           Interpretación de productos, alias y resumen de historial
components/           UI cliente y shell de navegación
lib/supabase/server.ts Cliente Supabase server-side con cookies
lib/server/auth.ts    Sesión y usuario actual de Supabase Auth
lib/data.ts           Operaciones de dominio sobre PostgreSQL
supabase/schema.sql   Tablas, trigger, RPC, RLS e índices
supabase/product-aliases.sql  Migración de alias compartidos por casa
supabase/shopping-prices.sql  Migración de precios, snapshots y preferencias
lib/api.ts            Cliente fetch usado por los componentes
lib/types.ts          Tipos y etiquetas compartidas
```

## Seguridad y alcance

La base usa Row Level Security (RLS). El frontend solo utiliza la publishable/anon key; nunca expongas una service-role key. Cada registro se limita a su `household_id` y el token de invitación puede regenerarse desde el selector de casa.
