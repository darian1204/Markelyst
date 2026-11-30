<p align="center">
  <img src="public/markelyst-logo.png" alt="Markelyst" width="260" />
</p>

<p align="center">
  <strong>El mandado que aprende de tu casa, sin quitarte el control.</strong><br />
  Lista compartida · memoria del hogar · IA revisable · compra con una mano
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Supabase-Auth_·_Postgres_·_RLS-3FCF8E?logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Gemini-structured_output-1A73E8?logo=googlegemini&logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/PWA-instalable-5A0FC8?logo=pwa&logoColor=white" alt="PWA" />
  <img src="https://img.shields.io/badge/Vercel-deploy-000000?logo=vercel&logoColor=white" alt="Vercel" />
</p>

## ✨ Qué es

Markelyst es una aplicación mobile-first para recordar lo que falta en casa, preparar el mandado y comprar sin repetir trabajo. No es un chatbot disfrazado de lista: la IA entra en momentos concretos, devuelve datos estructurados y siempre permite revisar o corregir antes de guardar.

Estado: funcional, con Supabase Auth, PostgreSQL, RLS y datos separados por casa.

## 📚 Índice

- [Por qué Markelyst](#-por-qué-markelyst)
- [Funcionalidades](#-funcionalidades)
- [IA](#-ia)
- [Arquitectura](#-arquitectura)
- [Stack](#-stack)
- [Puesta en marcha](#-puesta-en-marcha)
- [Variables de entorno](#variables-de-entorno)
- [Migraciones de Supabase](#migraciones-de-supabase)
- [Calidad y pruebas](#-calidad-y-pruebas)
- [Estructura del proyecto](#-estructura-del-proyecto)
- [Estado y roadmap](#-estado-y-roadmap)

## 🎯 Por qué Markelyst

La promesa principal es **recordar y ahorrar tiempo**:

1. La casa registra compras reales y aprende nombres, alias, cantidades y categorías.
2. La persona escribe como habla: "agrega lo de la vez pasada" o "lo de siempre".
3. Markelyst prepara un borrador explicable, no una lista inventada.
4. La persona confirma, corrige o descarta.
5. Durante la compra, el modo de una mano mantiene la acción principal grande y accesible a la derecha.

## 🛒 Funcionalidades

- **Comparte** una lista activa por casa; se actualiza entre dispositivos con polling cada 5 s mientras la pestaña está visible.
- **Compra con una mano**: botón grande **Listo**, avance automático, progreso y deshacer.
- **Gestiona varias casas** por cuenta con selector global y token privado regenerable.
- **Captura** productos en lenguaje natural, por voz o en varias líneas a la vez.
- **Aprende** alias, presentaciones y categorías habituales de cada casa.
- **Propone** reposición explicable a partir de compras reales.
- **Consulta** el historial por fecha, persona y lista reutilizable.
- **Comparte** la lista por WhatsApp con el botón "Voy al súper".
- **Ordena** categorías según el recorrido del supermercado.
- **Exporta** lista, historial y respaldo JSON.
- **Cambia** entre tema claro, oscuro y minimalista.
- **Instala** la app como PWA (manifest) y abre el mandado con un atajo NFC.
- **Detecta** la falta de conexión y bloquea los cambios peligrosos (no hay service worker ni cola offline).
- Autenticación con Supabase Auth y sesión persistente.

## 🤖 IA

Siete funciones de IA integradas en momentos concretos del flujo.

### 1. Captura de productos en lenguaje natural

En una sola frase se pueden capturar varios productos:

```text
3 litros de leche deslactosada, tortillas de harina y chips moradas
```

La IA devuelve por producto:

- nombre normalizado;
- cantidad y unidad;
- categoría;
- variante o nota;
- nivel de confianza;
- indicador de si necesita revisión.

Si la frase es clara, se puede guardar directamente. Si es ambigua, aparece una vista previa editable antes de agregarla a la lista.

### 2. Memoria personalizada de cada casa

Markelyst aprende del uso real de una casa, no de una lista genérica:

- alias como “coca retornable” o “shampoo de Sams”;
- presentación habitual;
- categoría más usada;
- notas y marcas preferidas;
- frecuencia de uso y última vez que apareció.

El autocompletado sugiere primero los productos conocidos de la casa. Cada sugerencia muestra por qué aparece y se puede corregir.

### 3. Reposición inteligente y explicable

El planificador analiza compras reales para proponer un borrador de reposición. No agrega nada automáticamente.

Una sugerencia puede explicar:

```text
Leche — comprada 4 veces, normalmente cada 8 días.
```

La persona puede:

- agregar la sugerencia;
- desactivarla;
- posponerla;
- cambiar el intervalo;
- revisar el razonamiento antes de confirmar.

### 4. Comprender referencias humanas al historial

El parser reconoce frases habituales y errores comunes:

- “lo de siempre”;
- “lo de la vez pasada”;
- “la lista anterior”;
- “el mandado pasado”;
- variantes con errores de escritura como “la ves pasada”.

“Lo de la vez pasada” recupera únicamente la ocasión de compra más reciente y evita repetir productos que ya están pendientes.

### 5. Revisión asistida del historial

La IA puede detectar problemas en compras antiguas, por ejemplo nombres duplicados o presentaciones inconsistentes. Las sugerencias son parciales y editables:

- seleccionar qué corregir;
- editar el nombre propuesto;
- descartar una sugerencia;
- aplicar solo los cambios confirmados.

Una sugerencia inválida no bloquea ni modifica todo el historial.

### 6. Resumen del historial bajo demanda

Desde Historial se puede pedir un resumen de los últimos 30 días:

- productos más frecuentes;
- patrones de compra;
- señales útiles para preparar el siguiente mandado.

El resumen no se ejecuta constantemente: se solicita manualmente y se conserva en caché durante 24 horas.

### 7. Entrada por voz

La app puede transcribir una frase de compra desde el navegador y pasarla por el mismo flujo de interpretación. La voz no agrega productos por sí sola: termina en la misma revisión y confirmación que el texto.

### Flujo de IA

```text
Texto o voz del usuario
          ↓
Validación de longitud y formato
          ↓
Catálogo aprendido de la casa
          ↓
IA con salida estructurada
          ↓
Confianza + validaciones deterministas
      ┌───────────────┴───────────────┐
      ↓                               ↓
 Resultado claro                 Ambigüedad
 Guardado directo                Vista previa editable
                                      ↓
                              Confirmación del usuario
```

### Principios de seguridad y control

- La IA corre únicamente en rutas del servidor.
- Nunca recibe contraseñas, tokens de sesión ni la base completa.
- Las respuestas se validan con esquemas estructurados.
- Los resultados de baja confianza no se guardan automáticamente.
- Existe fallback local cuando no hay API, clave o conexión.
- Las funciones de historial y reposición usan únicamente la casa activa.
- La IA no puede modificar una casa diferente a la seleccionada.

### Varias casas sin mezclar datos

Una cuenta puede crear varias casas o unirse con el token privado de otra.

```text
Cuenta
 ├── Casa Maynez
 │    ├── Lista activa
 │    ├── Historial
 │    ├── Catálogo aprendido
 │    └── Preferencias de IA
 └── Casa Chihuahua
      ├── Lista activa
      ├── Historial
      ├── Catálogo aprendido
      └── Preferencias de IA
```

El selector de casa activa controla todo el flujo. Cada consulta valida la membresía y cada registro está delimitado por `household_id`. Supabase RLS impide que una casa lea o escriba datos de otra.

Cada casa tiene un token privado independiente que se puede copiar o regenerar. Regenerarlo invalida el token anterior.

## 🏗️ Arquitectura

```mermaid
flowchart LR
    subgraph Cliente["Cliente (PWA mobile-first)"]
        UI["React 19 + Tailwind<br/>components/"]
        API_C["lib/api.ts<br/>cliente fetch tipado"]
        MIC["Voz: grabación en navegador"]
    end

    subgraph Next["Next.js 15 (Vercel)"]
        MW["middleware.ts<br/>landing, sesión y guard de /casa"]
        RT["Route Handlers app/api/<br/>auth · household · list · items · products · shopping · ai"]
        DATA["lib/data.ts<br/>dominio"]
        SRV["lib/server/<br/>auth · ai · ai-schemas"]
    end

    subgraph Supa["Supabase"]
        AUTH["Auth"]
        PG[("PostgreSQL + RLS<br/>por household_id")]
    end

    OAI["OpenAI API<br/>salida estructurada · transcripción"]

    UI --> API_C --> RT
    UI --> MW --> AUTH
    MIC --> RT
    RT --> SRV --> OAI
    RT --> DATA --> PG
    SRV --> AUTH
```

### Capas y carpetas

| Capa | Responsabilidad |
| --- | --- |
| `app/` | Rutas, layouts y endpoints del App Router (`app/casa/` pantallas, `app/api/` API). |
| `components/` | Interfaz, flujos de revisión y estado cliente. |
| `lib/api.ts` | Cliente HTTP tipado usado por la interfaz. |
| `lib/data.ts` | Operaciones de dominio sobre Supabase/PostgreSQL. |
| `lib/server/` | Auth, OpenAI y validaciones del servidor. |
| `middleware.ts` | Landing en la primera visita, redirección según sesión y protección de `/casa/*`. |
| `supabase/schema.sql` | Tablas, RPC, índices, triggers y RLS. |
| `tests/` | Pruebas de schemas, parsing, exportación y reposición. |

### Flujo de datos principal

1. `middleware.ts` revisa la sesión: sin ella, `/casa/*` redirige a `/login`.
2. La UI llama a `lib/api.ts`, que pega a un endpoint de `app/api/`.
3. El endpoint valida la sesión y la membresía de la casa activa en `lib/server/auth.ts`.
4. `lib/data.ts` consulta Supabase; RLS verifica en la base que la persona sea miembro del `household_id`.
5. En las rutas de IA, el servidor consulta el catálogo de la casa, llama a OpenAI con salida estructurada y valida la respuesta con esquemas.
6. Si hay ambigüedad o baja confianza, la UI muestra una vista previa editable; solo lo confirmado se guarda.

Tablas: `profiles`, `households`, `household_members` (rol `owner` o `member`), `shopping_lists`, `shopping_items`, `product_aliases` (catálogo aprendido) y `household_replenishment_preferences`. RPC: crear casa, unirse con token, regenerar token y `cleanup_old_shopping_data()`.

Rutas de IA:

```text
app/api/ai/parse-items/route.ts                    Interpretación de frases
app/api/ai/history-summary/route.ts                Resumen del historial
app/api/ai/history-cleanup/route.ts                Revisión de calidad
app/api/ai/realtime-transcription-token/route.ts   Voz
app/api/shopping/replenishment/route.ts            Reposición explicable
```

## 🧰 Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 15 (App Router), React 19, TypeScript 5 |
| UI | Tailwind CSS 3, shadcn + Base UI, `motion` / Framer Motion, `lucide-react` |
| Formularios | `react-hook-form` |
| Backend | Supabase: Auth, PostgreSQL, RPC, triggers y RLS (`@supabase/ssr`) |
| IA | Gemini API (modelo por defecto `gemini-3.5-flash-lite`, salida JSON estructurada); transcripción de voz con OpenAI Realtime |
| Pruebas | `node --test` con TypeScript nativo |
| Deploy | Vercel |

## 🚀 Puesta en marcha

### Requisitos

- Node.js 20.9 o posterior.
- Un proyecto de Supabase.
- Opcional: una clave de OpenAI para las funciones de IA.

### Instalación

```bash
npm install
cp .env.example .env.local
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

### Supabase

1. Crea un proyecto en Supabase.
2. Ejecuta `supabase/schema.sql` completo.
3. Configura la URL y la publishable key en `.env.local`.
4. Activa confirmación por correo solo si la necesitas.

### Migraciones de Supabase

Para una base existente, ejecuta una vez las migraciones que correspondan:

```text
supabase/product-aliases.sql
supabase/replenishment-preferences.sql
supabase/multi-households.sql
supabase/retire-price-prediction.sql  # solo si retiras el subsistema de precios
```

`multi-households.sql` no borra la casa ni los datos actuales; habilita casas adicionales, selector de casa y tokens privados regenerables.

### Variables de entorno

Solo nombres; copia `.env.example` a `.env.local` y llena los valores.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# Alternativa heredada si tu proyecto aún muestra el nombre antiguo:
# NEXT_PUBLIC_SUPABASE_ANON_KEY=

# IA opcional; solo se leen en el servidor.
GEMINI_API_KEY=
GEMINI_MODEL=                      # ejemplo: gemini-3.5-flash-lite
OPENAI_API_KEY=                    # solo dictado por voz
OPENAI_TRANSCRIPTION_MODEL=
AI_FEATURES_ENABLED=               # true / false
```

La app conserva fallback local cuando la IA está desactivada, la clave no existe o la red falla. Nunca subas `.env.local` ni una service-role key al repositorio.

### Atajo NFC

Programa una etiqueta NFC con la URL de tu despliegue seguida de `/casa/mandado`. Al tocarla, el teléfono abre el mandado; si no hay sesión activa, la app pide iniciar sesión primero.

## ✅ Calidad y pruebas

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:critical   # requiere el servidor local activo
npm run audit:deps      # requiere conexión
```

Antes de publicar, comprueba manualmente:

- crear dos casas y cambiar entre ellas;
- unirse con el token desde otra cuenta;
- verificar que el historial y el catálogo no se mezclan;
- probar una frase ambigua y corregirla en la vista previa;
- probar "lo de la vez pasada" con productos ya pendientes;
- desconectar internet y confirmar que los cambios quedan bloqueados;
- comprar con el modo de una mano y usar Deshacer.

### Retención y respaldos

`cleanup_old_shopping_data()` elimina pendientes y omitidos con más de 7 días, compras con más de 30 días y listas antiguas. Desde **Configuración → Exportar y respaldar** se puede descargar la lista, el historial y un respaldo JSON.

## 📁 Estructura del proyecto

```text
app/
  casa/           pantallas: mandado, historial, configuración
  api/            auth, casas, listas, productos e IA
  login/          acceso
components/       UI, navegación y flujos de revisión
lib/
  api.ts          cliente fetch tipado
  data.ts         operaciones de dominio sobre PostgreSQL
  server/         auth, OpenAI y validaciones
supabase/         schema.sql y migraciones (catálogo, reposición, multi-casa)
tests/            pruebas unitarias de IA, exportación y reposición
scripts/          critical-flow-check.mjs
public/           logos e iconos PWA
middleware.ts     landing, sesión y guard de /casa
```

## 🗺️ Estado y roadmap

Funcional. Incluye casas múltiples, IA revisable y modo compra a una mano; el botón "Voy al súper" comparte la lista por WhatsApp.

Fuera de alcance por ahora: offline real (service worker y cola), Realtime, notificaciones. La predicción de precios se retiró (`supabase/retire-price-prediction.sql`).

## 👤 Autor

**Darian Maynez** · [github.com/darian1204](https://github.com/darian1204)

Proyecto privado de Markelyst.
