# Firecrawl en Markelyst

## Propósito

Firecrawl se utiliza como fuente externa para buscar precios actuales de productos del mandado en tiendas mexicanas. La información alimenta el módulo de **Presupuesto** y permite estimar cuánto podría costar la lista antes de comprar.

Firecrawl no agrega productos, no modifica la lista y no realiza compras. Solo obtiene referencias de precio desde páginas públicas de las tiendas.

## Compatibilidad con Anytype

Este archivo usa títulos, párrafos, listas, código y bloques de cita de Markdown estándar para importarse correctamente como bloques en Anytype. Las tablas de este documento están expresadas como secciones y listas para evitar que el contenido aparezca como texto sin formato.

Si necesitas una tabla visual dentro de Anytype, agrega después de importar un bloque nativo desde `/` y selecciona `Table 3x3`.

## Tiendas configuradas

### Walmart

- Dominio consultado: `walmart.com.mx`

### Alsuper

- Dominio consultado: `alsuper.com`

La búsqueda se limita a México y usa `Chihuahua, Mexico` como ubicación de referencia.

## Flujo completo

1. El usuario entra a `/casa/presupuesto`.
2. Markelyst valida la sesión, el hogar y la lista activa.
3. Se toman únicamente los productos pendientes; los productos comprados se excluyen.
4. Se cargan las preferencias del hogar: marca, tienda, presentación y marcas excluidas.
5. Se consultan los precios guardados de los últimos 30 días.
6. Si existe `FIRECRAWL_API_KEY`, se crea una búsqueda por producto y tienda.
7. Las búsquedas se ejecutan con un máximo de cinco tareas concurrentes.
8. Se filtran y normalizan los resultados encontrados.
9. Los resultados nuevos se guardan como snapshots en Supabase.
10. Para cada producto se selecciona la mejor oferta disponible o, si Firecrawl no devuelve resultados, un precio histórico.
11. Se calcula el total mínimo, estimado y máximo del mandado.
12. El presupuesto se guarda durante 12 horas y se muestra con el enlace de la fuente original.

## Integración técnica

### Archivo principal

`lib/server/prices.ts`

Este archivo contiene:

- Tiendas y dominios permitidos.
- Consulta a Firecrawl.
- Normalización de precios y presentaciones.
- Cálculo de relevancia de cada resultado.
- Exclusión de marcas configuradas por el hogar.
- Cálculo de paquetes, totales y precio por unidad base.

### Consulta a Firecrawl

La aplicación usa:

```text
POST https://api.firecrawl.dev/v2/search
```

Configuración enviada:

```json
{
  "query": "producto cantidad unidad marca",
  "limit": 5,
  "includeDomains": ["walmart.com.mx"],
  "country": "MX",
  "location": "Chihuahua, Mexico",
  "scrapeOptions": {
    "formats": [{ "type": "markdown" }],
    "onlyMainContent": true,
    "maxAge": 43200000
  }
}
```

`maxAge` equivale a 12 horas. Esto reduce consultas repetidas y permite aprovechar resultados recientes de Firecrawl.

### Procesamiento de resultados

Para cada resultado se combinan el título, el markdown y la descripción. Después se realiza lo siguiente:

1. Se extrae el primer precio válido en pesos mexicanos.
2. Se descartan resultados sin URL, título o precio.
3. Se descartan productos cuya marca esté excluida.
4. Se detecta la presentación: kg, g, litro, ml, pieza, paquete, etc.
5. Se convierten gramos a kilogramos y mililitros a litros cuando corresponde.
6. Se calcula una confianza basada en coincidencia de palabras, marca preferida y presentación preferida.
7. Se descartan resultados con confianza menor a `0.45`.
8. Se conservan como máximo las tres mejores ofertas por tienda y producto.

La confianza no significa que Firecrawl garantice el precio. Solo indica qué tan bien coincide el resultado con lo que pidió el usuario.

## Cálculo del presupuesto

Para cada producto se compara:

- Cantidad solicitada.
- Unidad solicitada.
- Cantidad incluida en el paquete.
- Unidad del paquete.
- Precio promocional, si existe.
- Precio normal como respaldo.

El total de una línea se calcula con:

```text
paquetes necesarios × precio de la oferta
```

El módulo produce tres valores:

- **Mínimo:** combinación más barata encontrada.
- **Estimado:** promedio de las ofertas compatibles.
- **Máximo:** combinación más cara encontrada.

Si las unidades no son compatibles o no se encuentra una oferta confiable, el producto queda como `not_found` y no se inventa un precio.

## API interna

### Calcular presupuesto

```text
POST /api/shopping/estimate
```

Body:

```json
{
  "listId": "uuid-de-la-lista",
  "refresh": false
}
```

El endpoint requiere una sesión válida y verifica que la lista pertenezca al hogar del usuario.

### Historial de precios

```text
GET /api/shopping/price-history?product=leche&days=30
```

Devuelve snapshots históricos del producto para el hogar autenticado.

## Persistencia en Supabase

Los datos se separan en:

- `shopping_price_snapshots`: precios capturados desde Walmart o Alsuper.
- `shopping_estimates`: resumen del presupuesto generado.
- `shopping_estimate_items`: resultado por producto dentro del presupuesto.
- Preferencias de producto del hogar: marcas, tienda y presentación preferidas.

Cada snapshot conserva la URL de origen, el título encontrado, el precio, la presentación, la tienda, la confianza y la fecha de captura.

## Configuración

En `.env.local`:

```bash
FIRECRAWL_API_KEY=tu_api_key_de_firecrawl
```

La variable solo se lee en el servidor. También debe configurarse como variable de entorno privada en Vercel para que funcione en producción.

Si `FIRECRAWL_API_KEY` no existe:

- No se hacen búsquedas externas.
- Se utilizan únicamente snapshots históricos disponibles.
- La respuesta incluye el mensaje de configuración pendiente.
- La lista y el resto de Markelyst continúan funcionando.

## Tiempos y límites

- Timeout individual de Firecrawl: 25 segundos.
- Concurrencia máxima: 5 búsquedas.
- Cache solicitado a Firecrawl: 12 horas.
- Historial utilizado: últimos 30 días.
- Vigencia de un presupuesto generado: 12 horas.

## Manejo de errores

Un fallo de una tienda no cancela todo el cálculo. La búsqueda fallida se omite y el módulo intenta utilizar:

1. Otra tienda configurada.
2. Un snapshot histórico.
3. Estado `not_found` si no existe información confiable.

Los errores se registran en el servidor sin mostrar secretos ni devolver la API key al cliente.

## Consideraciones del producto

Los precios son orientativos. Pueden cambiar por:

- Ciudad o sucursal.
- Disponibilidad.
- Promociones temporales.
- Presentación o tamaño.
- Sesión iniciada en la tienda.
- Tiempo transcurrido desde la captura.

La interfaz muestra la fuente original para que el usuario pueda revisarla antes de comprar.

## Archivos relacionados

### `lib/server/prices.ts`

Consulta, filtrado y cálculo de ofertas.

### `app/api/shopping/estimate/route.ts`

Orquesta el cálculo completo y guarda el presupuesto.

### `app/api/shopping/price-history/route.ts`

Consulta el historial de precios.

### `components/budget-page.tsx`

Pantalla `/casa/presupuesto`.

### `components/shopping-budget.tsx`

Tarjeta visual del presupuesto y sus productos.

### `lib/data.ts`

Lectura y escritura de snapshots y presupuestos en Supabase.

### `lib/types.ts`

Tipos `PriceSnapshot`, `ShoppingEstimate` y preferencias.
