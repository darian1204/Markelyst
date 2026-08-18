const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
const routes = ["/login", "/manifest.webmanifest", "/api/auth"];

let failed = false;
for (const route of routes) {
  try {
    const response = await fetch(`${baseUrl}${route}`);
    console.log(`${response.status === 200 ? "✓" : "✗"} ${route} → HTTP ${response.status}`);
    if (response.status !== 200) failed = true;
  } catch (error) {
    failed = true;
    console.error(`✗ ${route} → ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failed) {
  console.error("El smoke test falló. Verifica que el servidor local esté activo y revisa el registro de errores de la app.");
  process.exitCode = 1;
} else {
  console.log("Smoke test anónimo correcto: login, manifest y endpoint de sesión responden.");
}
