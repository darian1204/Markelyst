-- Ejecutar una sola vez en Supabase SQL Editor, después de schema.sql.
-- Supabase Cron usa pg_cron para ejecutar la limpieza aunque nadie abra la app.

create extension if not exists pg_cron;

-- El mismo nombre hace que la configuración sea reutilizable si se ejecuta de nuevo.
select cron.schedule(
  'markelyst-cleanup-old-data',
  '15 7 * * *',
  $$select public.cleanup_old_shopping_data();$$
);
