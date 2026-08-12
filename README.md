# Mandado de la casa

Aplicación mobile-first para llevar el mandado de una sola casa. Está construida con Next.js App Router, TypeScript, Tailwind CSS y Supabase. La interfaz está en español y no requiere Redux: los datos viven en Supabase y los componentes cliente manejan únicamente el estado de pantalla.

## Funciones

- Registro y login con email/contraseña.
- Protección de `/casa/*` con middleware y refresco de sesión Supabase SSR.
- Lista activa con alta, marcado como comprado y eliminación de productos.
- Categorías predefinidas exactas: Frutas y verduras, Lácteos, Carnes, Despensa, Bebidas, Limpieza, Higiene y Otros.
- Cantidad opcional como texto, unidad, notas y sugerencias rápidas.
- Realtime de `shopping_items` y `shopping_lists`, con un canal único por household/list, recarga serializada y debounce de eventos.
- Cierre de una lista y consulta de historial.
- Reutilización de una lista cerrada, copiando sus productos sin conservar el estado comprado.
- Historial inmutable: una lista completada no se puede reabrir, editar, mover ni eliminar, y sus productos tampoco.
- Cambio del nombre de la casa.
- Auditoría visible: quién agregó, quién compró/completó y fechas de actividad.
- Bottom sheet con validación, toasts, tema claro/oscuro y barra inferior mobile.
- Manifest e iconos SVG básicos para instalar como PWA.
- Sección de configuración con instrucciones sobre NFC.

## Requisitos

- Node.js 20.9 o posterior.
- Un proyecto de Supabase.

## Puesta en marcha

1. Instala dependencias:

   ```bash
   npm install
   ```

2. Duplica `.env.example` como `.env.local` y completa:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-clave-anon-publica
   ```

   La anon key es segura para el navegador porque RLS es la capa de autorización. No pongas la `service_role` en variables `NEXT_PUBLIC_*` ni en el frontend.

3. Ejecuta `supabase/migrations/202608120001_init.sql` en el SQL Editor de Supabase. Si utilizas Supabase CLI, enlaza tu proyecto y ejecuta `supabase db push`.

4. En Authentication > Providers, habilita Email. Para desarrollo local puedes desactivar la confirmación de email; en producción es recomendable mantenerla y configurar el SMTP del proyecto.

5. Inicia el servidor:

   ```bash
   npm run dev
   ```

   Abre `http://localhost:3000`.

## Modelo de datos

Una cuenta nueva dispara `handle_new_user`, que crea únicamente su `profile`. La primera persona autenticada pulsa **Crear la casa principal** y la app llama al RPC `create_household_for_first_user`, que crea el único `household`, la membresía owner y la lista activa bajo un advisory lock. Las siguientes personas no crean casas: pulsan **Unirme a una casa** e invocan `join_household_by_access_code(code)`.

`household_members` tiene `created_at` e índice único por `user_id`, así una cuenta puede tener como máximo una membresía. La aplicación no usa `limit(1)` para resolver inconsistencias: si detecta más de una membresía, falla con un mensaje claro para corregir datos legados.

El modelo conserva auditoría completa: `created_at`, `updated_at`, `purchased_at`, `access_code`, `created_by`, `completed_by`, `added_by`, `purchased_by` y `note`. `shopping_items` relaciona cada producto mediante `shopping_list_id`; el nombre se usa también en políticas, índices, Realtime, datos y tipos. Triggers de base protegen los autores y asignan `auth.uid()` al completar o comprar, incluso si un cliente intenta enviar valores falsos. RLS y las funciones `is_household_member`, `is_list_member` y `can_read_profile` limitan los datos a la casa compartida.

La lista activa se obtiene mediante `get_or_create_active_list(household_id)`, un RPC `SECURITY DEFINER` que valida membresía y toma un advisory lock antes de leer/crear. El índice único parcial es una segunda defensa.

Las listas activas aceptan cambios de contenido y la única transición de estado es `active -> completed`. RLS y triggers bloquean cualquier operación sobre listas completadas. Los productos solo se insertan, editan o eliminan mientras la lista referenciada está `active`, y `shopping_list_id` no puede cambiarse.

## Casa compartida y los otros tres usuarios

No hay un registro empresarial ni un flujo de invitaciones. El primer usuario registrado crea la casa desde `/casa/mandado` y comparte el `access_code` mostrado en Configuración. Crea los otros tres usuarios desde Authentication > Users o deja que usen el registro simple de `/login`; después cada uno introduce el código en la pantalla inicial. No es necesario usar `service_role` ni insertar membresías manualmente.

Cada cuenta nueva debe ejecutar este RPC desde su propia sesión autenticada; el RPC usa `auth.uid()` y no acepta el UUID de otra persona:

```sql
select public.join_household_by_access_code('ACCESS_CODE');
```

La migración revoca el acceso público a los RPC y solo concede `EXECUTE` a usuarios autenticados. La función exige que la cuenta aún no tenga membresía y el código se compara normalizado en mayúsculas.

El login es el requisito principal. Se conserva registro simple email/password para facilitar el alta inicial; si Email Confirmation está activo, el usuario debe confirmar su correo antes de entrar.

## NFC

NFC no necesita una API especial en la app: una etiqueta puede contener una URL. Escribe `https://tu-dominio.com/casa/mandado` en la etiqueta con una aplicación como NFC Tools. Al acercar un teléfono compatible, el sistema abrirá el navegador o la PWA y el middleware llevará a login si la sesión expiró.

Limitaciones: iOS y Android tienen comportamientos distintos, algunos teléfonos no leen etiquetas con la pantalla bloqueada y una etiqueta no puede saltarse el login. Usa HTTPS en producción. Para una experiencia de instalación completa, sirve los iconos y el manifest desde el mismo dominio.

## Comandos de calidad

```bash
npm run lint
npm run typecheck
npm run build
```

## Estructura relevante

```text
app/                 Rutas App Router, layout, estilos y manifest
components/          UI cliente y shell de navegación
lib/data.ts          Operaciones Supabase de la aplicación
lib/supabase/        Clientes browser/server y middleware
lib/types.ts         Tipos y etiquetas compartidas
supabase/migrations/ Esquema, trigger, RLS y Realtime
```

## Seguridad y alcance

No hay usuarios ni contraseñas reales hardcodeados. Este MVP asume un solo household compartido y una membresía máxima por cuenta; no incluye invitaciones desde UI, roles administrativos avanzados ni subida de iconos PNG. PWA es instalable mediante manifest e iconos, pero no ofrece offline ni service worker. Las transiciones críticas dependen de la conectividad con Supabase y muestran un aviso cuando fallan.
