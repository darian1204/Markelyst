<p align="center">
  <img src="public/markelyst-logo.png" alt="Markelyst" width="260" />
</p>

<p align="center">
  <strong>El mandado que aprende de tu casa, sin quitarte el control.</strong><br />
  Lista compartida · memoria del hogar · IA revisable · compra con una mano
</p>

<p align="center">
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js" /></a>
  <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase&logoColor=white" alt="Supabase" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-3-06b6d4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /></a>
</p>

Markelyst es una aplicación mobile-first para recordar lo que falta en casa, preparar el mandado y comprar sin repetir trabajo. No es un chatbot disfrazado de lista: la IA está integrada en momentos concretos, devuelve datos estructurados y siempre permite revisar o corregir antes de guardar.

> **Estado:** proyecto funcional en Next.js App Router con Supabase Auth, PostgreSQL, RLS y datos separados por casa.

## Índice

- [Por qué Markelyst](#por-qué-markelyst)
- [Funciones de IA](#funciones-de-ia)
- [Flujo de IA](#flujo-de-ia)
- [Varias casas sin mezclar datos](#varias-casas-sin-mezclar-datos)
- [Funciones del producto](#funciones-del-producto)
- [Arquitectura](#arquitectura)
- [Puesta en marcha](#puesta-en-marcha)
- [Variables de entorno](#variables-de-entorno)
- [Migraciones de Supabase](#migraciones-de-supabase)
- [Calidad y pruebas](#calidad-y-pruebas)
- [Estructura del proyecto](#estructura-del-proyecto)

## Por qué Markelyst

La promesa principal es **recordar y ahorrar tiempo**:

1. La casa registra compras reales y aprende nombres, alias, cantidades y categorías.
2. La persona escribe como habla: “agrega lo de la vez pasada” o “lo de siempre”.
3. Markelyst prepara un borrador explicable, no una lista inventada.
4. La persona confirma, corrige o descarta.
5. Durante la compra, el modo de una mano mantiene la acción principal grande y accesible a la derecha.

## Funciones de IA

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

### 8. Presupuesto híbrido con IA y fuentes reales

El módulo de Presupuesto combina:

- precios actuales de Walmart y Alsuper mediante Firecrawl;
- snapshots recientes guardados;
- preferencias de marca, tienda y presentación;
- historial de precios de la casa.

La app conserva la fuente, fecha, confianza y estado de cada coincidencia. Si una búsqueda falla, muestra el histórico disponible en vez de inventar un precio.

## Flujo de IA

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

## Varias casas sin mezclar datos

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

## Funciones del producto

- Autenticación con Supabase Auth y sesión persistente.
- Varias casas por cuenta con selector global.
- Lista activa compartida y actualización entre dispositivos.
- Modo compra optimizado para una mano derecha.
- Botón grande **Listo**, avance automático, progreso y deshacer.
- Historial por fecha, persona y lista reutilizable.
- Alta manual, captura por voz y captura inteligente de varias líneas.
- Categorías ordenables según el recorrido del supermercado.
- Temas claro, oscuro y minimalista.
- Presupuesto mínimo, estimado y máximo.
- Exportación de lista, historial y respaldo JSON.
- Modo offline de consulta con bloqueo de cambios peligrosos.
- Manifest PWA y atajo NFC.

## Arquitectura

| Capa | Responsabilidad |
| --- | --- |
| `app/` | Rutas, layouts y endpoints del App Router. |
| `components/` | Interfaz, flujos de revisión y estado cliente. |
| `lib/api.ts` | Cliente HTTP tipado usado por la interfaz. |
| `lib/data.ts` | Operaciones de dominio sobre Supabase/PostgreSQL. |
| `lib/server/` | Auth, OpenAI, precios y validaciones del servidor. |
| `supabase/schema.sql` | Tablas, RPC, índices, triggers y RLS. |
| `tests/` | Pruebas de schemas, parsing y reposición. |

Las rutas de IA más importantes son:

```text
app/api/ai/parse-items/route.ts                    Interpretación de frases
app/api/ai/history-summary/route.ts                Resumen del historial
app/api/ai/history-cleanup/route.ts                Revisión de calidad
app/api/ai/realtime-transcription-token/route.ts   Voz
app/api/shopping/replenishment/route.ts            Reposición explicable
app/api/shopping/estimate/route.ts                 Presupuesto y precios
```

## Puesta en marcha

### Requisitos

- Node.js 20.9 o posterior.
- Un proyecto de Supabase.
- Opcional: una clave de OpenAI para las funciones de IA.
- Opcional: `FIRECRAWL_API_KEY` para precios actuales.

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

## Migraciones de Supabase

Para una base existente, ejecuta una vez las migraciones que correspondan:

```text
supabase/product-aliases.sql
supabase/shopping-prices.sql
supabase/replenishment-preferences.sql
supabase/multi-households.sql
```

`multi-households.sql` no borra la casa ni los datos actuales; habilita casas adicionales, selector de casa y tokens privados regenerables.

## Variables de entorno

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=tu_publishable_key

OPENAI_API_KEY=
OPENAI_MODEL=gpt-5-nano
AI_FEATURES_ENABLED=true

FIRECRAWL_API_KEY=
```

La app conserva fallback local cuando la IA está desactivada, la clave no existe o la red falla. Nunca subas `.env.local` ni una service-role key al repositorio.

## Calidad y pruebas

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
- probar “lo de la vez pasada” con productos ya pendientes;
- desconectar internet y confirmar que los cambios quedan bloqueados;
- comprar con el modo de una mano y usar Deshacer.

## Retención y respaldos

`cleanup_old_shopping_data()` elimina pendientes y omitidos con más de 7 días, compras con más de 30 días y listas antiguas. Desde **Configuración → Exportar y respaldar** se puede descargar la lista, el historial y un respaldo JSON.

## Estructura del proyecto

```text
app/api/              API de auth, casas, listas, IA y precios
components/           UI, navegación y flujos de revisión
lib/api.ts            Cliente fetch tipado
lib/data.ts           Operaciones de dominio sobre PostgreSQL
lib/server/           Auth, OpenAI, precios y validaciones
supabase/schema.sql   Tablas, RPC, triggers, RLS e índices
supabase/*.sql        Migraciones de catálogo, precios y multi-casa
tests/                Pruebas unitarias de IA y reposición
```

## Licencia

Proyecto privado de Markelyst.
