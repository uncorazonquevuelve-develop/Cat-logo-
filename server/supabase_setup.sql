-- =============================================================================
-- CONFIGURACIÓN ÚNICA DE SUPABASE PARA UCQV (BASE DE DATOS + FOTOS 24/7)
-- Pega y ejecuta este bloque una sola vez en Supabase -> SQL Editor -> New query
-- =============================================================================

-- 1. Tabla donde se guardan pedidos, productos, stock, categorías, portada y Nosotros
create table if not exists public.ucqv_state (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- Activar Row Level Security sin políticas públicas (solo el servidor privado
-- usando SUPABASE_SERVICE_ROLE_KEY puede leer/escribir esta tabla)
alter table public.ucqv_state enable row level security;

-- Permisos explícitos para el rol privado service_role
grant usage on schema public to service_role;
grant all privileges on table public.ucqv_state to service_role;

-- 2. Bucket público de Storage para guardar tus fotos de productos, portada y Nosotros
insert into storage.buckets (id, name, public)
values ('ucqv-media', 'ucqv-media', true)
on conflict (id) do update set public = true;

-- Permitir lectura pública únicamente de las imágenes en ucqv-media
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'UCQV public media read'
  ) then
    create policy "UCQV public media read"
      on storage.objects for select
      using (bucket_id = 'ucqv-media');
  end if;
end $$;
