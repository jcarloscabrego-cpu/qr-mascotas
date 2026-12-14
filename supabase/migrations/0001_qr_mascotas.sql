-- =====================================================================
-- Sistema de identificación QR para mascotas
-- Migración inicial (versión 1)
--
-- Ejecutar completa en Supabase: SQL Editor > New query > pegar > Run.
-- Es idempotente en lo posible, pero está pensada para un proyecto nuevo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type public.qr_status as enum ('available', 'assigned', 'active', 'inactive');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.pet_species as enum ('dog', 'cat', 'other');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Administradores
-- Solo los usuarios de Supabase Auth que estén en esta tabla pueden
-- entrar al panel y modificar datos.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------
-- Propietarios (datos privados: nunca se exponen en el QR ni en la URL)
-- auth_user_id queda listo para cuando el cliente tenga su propia cuenta.
-- ---------------------------------------------------------------------
create table if not exists public.owners (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid unique references auth.users (id) on delete set null,
  full_name     text not null check (char_length(full_name) between 1 and 120),
  phone         text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  whatsapp      text check (whatsapp is null or whatsapp ~ '^\+?[0-9 ()-]{7,20}$'),
  email         text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address_notes text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Mascotas
-- ---------------------------------------------------------------------
create table if not exists public.pets (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid references public.owners (id) on delete set null,
  name              text not null check (char_length(name) between 1 and 60),
  species           public.pet_species not null default 'dog',
  breed             text,
  color             text,
  sex               text check (sex is null or sex in ('male', 'female')),
  birth_date        date,
  description       text check (description is null or char_length(description) <= 600),
  medical_notes     text check (medical_notes is null or char_length(medical_notes) <= 600),
  photo_path        text,                      -- ruta en el bucket "pet-photos"
  -- Qué datos de contacto puede ver quien encuentre a la mascota
  show_call_button  boolean not null default true,
  show_whatsapp     boolean not null default true,
  -- Aviso de mascota extraviada (etapa futura, columnas listas)
  is_lost           boolean not null default false,
  lost_since        timestamptz,
  lost_message      text check (lost_message is null or char_length(lost_message) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists pets_owner_id_idx on public.pets (owner_id);

-- ---------------------------------------------------------------------
-- Lotes de generación
-- ---------------------------------------------------------------------
create table if not exists public.qr_batches (
  id          uuid primary key default gen_random_uuid(),
  quantity    integer not null check (quantity between 1 and 1000),
  first_seq   integer not null,
  last_seq    integer not null,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (last_seq - first_seq + 1 = quantity)
);

-- ---------------------------------------------------------------------
-- Contador consecutivo sin huecos
-- Una sola fila; se bloquea al generar, así dos administradores que
-- generen al mismo tiempo nunca reciben el mismo número.
-- ---------------------------------------------------------------------
create table if not exists public.qr_counter (
  id         boolean primary key default true check (id),
  last_value integer not null default 0 check (last_value between 0 and 999999)
);
insert into public.qr_counter (id, last_value) values (true, 0)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Identificadores QR
-- id          = UUID interno (no se publica)
-- public_code = código público de 6 dígitos que va en la URL /p/000001
-- ---------------------------------------------------------------------
create table if not exists public.qr_codes (
  id              uuid primary key default gen_random_uuid(),
  seq             integer not null unique check (seq between 1 and 999999),
  public_code     text not null unique check (public_code ~ '^[0-9]{6}$'),
  status          public.qr_status not null default 'available',
  pet_id          uuid unique references public.pets (id) on delete restrict,
  batch_id        uuid references public.qr_batches (id) on delete set null,
  created_at      timestamptz not null default now(),
  assigned_at     timestamptz,
  activated_at    timestamptz,
  deactivated_at  timestamptz,
  updated_at      timestamptz not null default now(),
  -- El código público siempre corresponde al consecutivo
  constraint qr_codes_code_matches_seq check (public_code = lpad(seq::text, 6, '0')),
  -- Disponible = sin mascota; Asignado o Activado = con mascota
  constraint qr_codes_status_pet check (
    (status = 'available' and pet_id is null)
    or (status in ('assigned', 'active') and pet_id is not null)
    or (status = 'inactive')
  )
);

create index if not exists qr_codes_status_idx on public.qr_codes (status);
create index if not exists qr_codes_batch_idx on public.qr_codes (batch_id);
create index if not exists qr_codes_created_idx on public.qr_codes (created_at desc);

-- ---------------------------------------------------------------------
-- Historial de activaciones y cambios de estado
-- ---------------------------------------------------------------------
create table if not exists public.qr_activation_history (
  id           bigint generated always as identity primary key,
  qr_code_id   uuid not null references public.qr_codes (id) on delete cascade,
  action       text not null check (action in ('created', 'assigned', 'unassigned', 'activated', 'deactivated', 'reactivated')),
  from_status  public.qr_status,
  to_status    public.qr_status not null,
  pet_id       uuid,
  performed_by uuid,
  note         text,
  created_at   timestamptz not null default now()
);

create index if not exists qr_history_code_idx on public.qr_activation_history (qr_code_id, created_at desc);

-- ---------------------------------------------------------------------
-- Disparadores
-- ---------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists owners_updated_at on public.owners;
create trigger owners_updated_at before update on public.owners
  for each row execute function public.tg_set_updated_at();

drop trigger if exists pets_updated_at on public.pets;
create trigger pets_updated_at before update on public.pets
  for each row execute function public.tg_set_updated_at();

-- El UUID, el consecutivo, el código público y la fecha de creación son
-- permanentes: así la URL impresa en el llavero nunca cambia.
create or replace function public.tg_qr_codes_guard()
returns trigger language plpgsql as $$
begin
  if new.id <> old.id or new.seq <> old.seq or new.public_code <> old.public_code
     or new.created_at <> old.created_at then
    raise exception 'El identificador y la URL de un código QR no se pueden modificar'
      using errcode = 'check_violation';
  end if;

  new.updated_at := now();

  if new.pet_id is not null and old.pet_id is null then
    new.assigned_at := now();
  elsif new.pet_id is null and old.pet_id is not null then
    new.assigned_at := null;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'active' then
      new.activated_at := now();
      new.deactivated_at := null;
    elsif new.status = 'inactive' then
      new.deactivated_at := now();
    elsif new.status = 'available' then
      new.assigned_at := null;
      new.activated_at := null;
      new.deactivated_at := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists qr_codes_guard on public.qr_codes;
create trigger qr_codes_guard before update on public.qr_codes
  for each row execute function public.tg_qr_codes_guard();

create or replace function public.tg_qr_codes_history()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    insert into public.qr_activation_history (qr_code_id, action, from_status, to_status, pet_id, performed_by)
    values (new.id, 'created', null, new.status, new.pet_id, auth.uid());
    return new;
  end if;

  if new.status is distinct from old.status or new.pet_id is distinct from old.pet_id then
    v_action := case
      when new.status = 'active' and old.status = 'inactive' then 'reactivated'
      when new.status = 'active' then 'activated'
      when new.status = 'inactive' then 'deactivated'
      when new.status = 'assigned' then 'assigned'
      when new.status = 'available' and old.pet_id is not null then 'unassigned'
      when new.status = 'available' and old.status = 'inactive' then 'reactivated'
      else 'assigned'
    end;
    insert into public.qr_activation_history (qr_code_id, action, from_status, to_status, pet_id, performed_by)
    values (new.id, v_action, old.status, new.status, coalesce(new.pet_id, old.pet_id), auth.uid());
  end if;
  return new;
end $$;

drop trigger if exists qr_codes_history_ins on public.qr_codes;
create trigger qr_codes_history_ins after insert on public.qr_codes
  for each row execute function public.tg_qr_codes_history();

drop trigger if exists qr_codes_history_upd on public.qr_codes;
create trigger qr_codes_history_upd after update on public.qr_codes
  for each row execute function public.tg_qr_codes_history();

-- Los códigos no se borran (la URL ya pudo imprimirse). Se desactivan.
create or replace function public.tg_qr_codes_no_delete()
returns trigger language plpgsql as $$
begin
  raise exception 'Los códigos QR no se eliminan; desactívalo en su lugar'
    using errcode = 'check_violation';
end $$;

drop trigger if exists qr_codes_no_delete on public.qr_codes;
create trigger qr_codes_no_delete before delete on public.qr_codes
  for each row execute function public.tg_qr_codes_no_delete();

-- ---------------------------------------------------------------------
-- Vista para el panel (respeta RLS de quien consulta)
-- ---------------------------------------------------------------------
create or replace view public.qr_codes_admin
with (security_invoker = true) as
select
  q.id,
  q.seq,
  q.public_code,
  q.status,
  q.pet_id,
  p.name as pet_name,
  q.batch_id,
  q.created_at,
  q.assigned_at,
  q.activated_at,
  q.deactivated_at,
  q.updated_at
from public.qr_codes q
left join public.pets p on p.id = q.pet_id;

-- ---------------------------------------------------------------------
-- Funciones para el administrador
-- ---------------------------------------------------------------------

-- Genera N códigos consecutivos de forma atómica.
create or replace function public.generate_qr_codes(p_quantity integer)
returns table (batch_id uuid, first_code text, last_code text, quantity integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first integer;
  v_last  integer;
  v_batch uuid;
begin
  if not public.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 1000 then
    raise exception 'La cantidad debe estar entre 1 y 1000' using errcode = '22023';
  end if;

  -- Bloquea la fila del contador: generación serializada, sin duplicados ni huecos.
  update public.qr_counter
     set last_value = last_value + p_quantity
   where id = true
     and last_value + p_quantity <= 999999
  returning last_value into v_last;

  if v_last is null then
    raise exception 'Se alcanzó el límite de 999,999 códigos' using errcode = '22003';
  end if;

  v_first := v_last - p_quantity + 1;

  insert into public.qr_batches (quantity, first_seq, last_seq, created_by)
  values (p_quantity, v_first, v_last, auth.uid())
  returning id into v_batch;

  insert into public.qr_codes (seq, public_code, batch_id)
  select s, lpad(s::text, 6, '0'), v_batch
  from generate_series(v_first, v_last) as s;

  return query select v_batch, lpad(v_first::text, 6, '0'), lpad(v_last::text, 6, '0'), p_quantity;
end $$;

-- Activa o desactiva varios códigos.
--   activate:   Asignado o Desactivado (con mascota) -> Activado
--               Desactivado sin mascota -> Disponible
--   deactivate: cualquier estado -> Desactivado
create or replace function public.set_qr_status(p_ids uuid[], p_action text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_ids is null or array_length(p_ids, 1) is null then
    return 0;
  end if;
  if array_length(p_ids, 1) > 1000 then
    raise exception 'Máximo 1000 códigos por operación' using errcode = '22023';
  end if;

  if p_action = 'deactivate' then
    update public.qr_codes set status = 'inactive'
     where id = any (p_ids) and status <> 'inactive';
  elsif p_action = 'activate' then
    update public.qr_codes
       set status = case when pet_id is null then 'available'::public.qr_status
                         else 'active'::public.qr_status end
     where id = any (p_ids)
       and (status in ('assigned', 'inactive'));
  else
    raise exception 'Acción no válida' using errcode = '22023';
  end if;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Asocia (o actualiza) una mascota y su propietario a un código.
-- Lo usa el administrador en la versión 1; después lo usará el registro del cliente.
create or replace function public.assign_pet_to_qr(
  p_qr_id uuid,
  p_pet jsonb,
  p_owner jsonb,
  p_activate boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qr      public.qr_codes%rowtype;
  v_pet_id  uuid;
  v_owner_id uuid;
begin
  if not public.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select * into v_qr from public.qr_codes where id = p_qr_id for update;
  if not found then
    raise exception 'Código no encontrado' using errcode = 'P0002';
  end if;

  if coalesce(nullif(trim(p_pet->>'name'), ''), null) is null then
    raise exception 'El nombre de la mascota es obligatorio' using errcode = '22023';
  end if;
  if coalesce(nullif(trim(p_owner->>'full_name'), ''), null) is null then
    raise exception 'El nombre del propietario es obligatorio' using errcode = '22023';
  end if;

  if v_qr.pet_id is not null then
    v_pet_id := v_qr.pet_id;
    select owner_id into v_owner_id from public.pets where id = v_pet_id;
  end if;

  if v_owner_id is null then
    insert into public.owners (full_name, phone, whatsapp, email)
    values (trim(p_owner->>'full_name'),
            nullif(trim(p_owner->>'phone'), ''),
            nullif(trim(p_owner->>'whatsapp'), ''),
            nullif(trim(p_owner->>'email'), ''))
    returning id into v_owner_id;
  else
    update public.owners
       set full_name = trim(p_owner->>'full_name'),
           phone     = nullif(trim(p_owner->>'phone'), ''),
           whatsapp  = nullif(trim(p_owner->>'whatsapp'), ''),
           email     = nullif(trim(p_owner->>'email'), '')
     where id = v_owner_id;
  end if;

  if v_pet_id is null then
    insert into public.pets (owner_id, name, species, breed, color, sex, description,
                             photo_path, show_call_button, show_whatsapp)
    values (v_owner_id,
            trim(p_pet->>'name'),
            coalesce(nullif(p_pet->>'species', ''), 'dog')::public.pet_species,
            nullif(trim(p_pet->>'breed'), ''),
            nullif(trim(p_pet->>'color'), ''),
            nullif(p_pet->>'sex', ''),
            nullif(trim(p_pet->>'description'), ''),
            nullif(p_pet->>'photo_path', ''),
            coalesce((p_pet->>'show_call_button')::boolean, true),
            coalesce((p_pet->>'show_whatsapp')::boolean, true))
    returning id into v_pet_id;
  else
    update public.pets
       set owner_id = v_owner_id,
           name = trim(p_pet->>'name'),
           species = coalesce(nullif(p_pet->>'species', ''), 'dog')::public.pet_species,
           breed = nullif(trim(p_pet->>'breed'), ''),
           color = nullif(trim(p_pet->>'color'), ''),
           sex = nullif(p_pet->>'sex', ''),
           description = nullif(trim(p_pet->>'description'), ''),
           photo_path = coalesce(nullif(p_pet->>'photo_path', ''), photo_path),
           show_call_button = coalesce((p_pet->>'show_call_button')::boolean, true),
           show_whatsapp = coalesce((p_pet->>'show_whatsapp')::boolean, true)
     where id = v_pet_id;
  end if;

  update public.qr_codes
     set pet_id = v_pet_id,
         status = case
                    when v_qr.status = 'inactive' and not p_activate then 'inactive'::public.qr_status
                    when p_activate then 'active'::public.qr_status
                    else 'assigned'::public.qr_status
                  end
   where id = p_qr_id;

  return v_pet_id;
end $$;

-- Quita la mascota de un código y lo deja Disponible.
create or replace function public.unassign_pet_from_qr(p_qr_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  update public.qr_codes set pet_id = null, status = 'available' where id = p_qr_id;
end $$;

-- Totales para el tablero.
create or replace function public.qr_stats()
returns table (total bigint, available bigint, assigned bigint, active bigint, inactive bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
  select count(*),
         count(*) filter (where status = 'available'),
         count(*) filter (where status = 'assigned'),
         count(*) filter (where status = 'active'),
         count(*) filter (where status = 'inactive')
  from public.qr_codes;
end $$;

-- ---------------------------------------------------------------------
-- Consulta pública al escanear un QR (única puerta para visitantes)
-- Devuelve solo el estado y, si está Activado, el perfil público de la
-- mascota. Nunca devuelve nombre, correo ni dirección del propietario.
-- El teléfono solo se incluye si el propietario permitió el botón.
-- ---------------------------------------------------------------------
create or replace function public.resolve_qr(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_qr    public.qr_codes%rowtype;
  v_pet   public.pets%rowtype;
  v_owner public.owners%rowtype;
begin
  if p_code is null or p_code !~ '^[0-9]{6}$' then
    return jsonb_build_object('status', 'not_found');
  end if;

  select * into v_qr from public.qr_codes where public_code = p_code;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if v_qr.status = 'inactive' then
    return jsonb_build_object('status', 'inactive', 'code', v_qr.public_code);
  end if;

  if v_qr.status <> 'active' or v_qr.pet_id is null then
    return jsonb_build_object('status', 'not_activated', 'code', v_qr.public_code);
  end if;

  select * into v_pet from public.pets where id = v_qr.pet_id;
  select * into v_owner from public.owners where id = v_pet.owner_id;

  return jsonb_build_object(
    'status', 'active',
    'code', v_qr.public_code,
    'pet', jsonb_build_object(
      'name', v_pet.name,
      'species', v_pet.species,
      'breed', v_pet.breed,
      'color', v_pet.color,
      'sex', v_pet.sex,
      'description', v_pet.description,
      'medical_notes', v_pet.medical_notes,
      'photo_path', v_pet.photo_path,
      'is_lost', v_pet.is_lost,
      'lost_since', v_pet.lost_since,
      'lost_message', v_pet.lost_message
    ),
    'contact', jsonb_build_object(
      'phone', case when v_pet.show_call_button then v_owner.phone end,
      'whatsapp', case when v_pet.show_whatsapp then coalesce(v_owner.whatsapp, v_owner.phone) end
    )
  );
end $$;

-- ---------------------------------------------------------------------
-- Seguridad a nivel de fila (RLS)
-- Visitantes (anon): sin acceso directo a ninguna tabla.
-- Administradores: acceso completo a través de is_admin().
-- ---------------------------------------------------------------------
alter table public.admins                enable row level security;
alter table public.owners                enable row level security;
alter table public.pets                  enable row level security;
alter table public.qr_batches            enable row level security;
alter table public.qr_counter            enable row level security;
alter table public.qr_codes              enable row level security;
alter table public.qr_activation_history enable row level security;

drop policy if exists admins_select_self on public.admins;
create policy admins_select_self on public.admins
  for select to authenticated using (user_id = auth.uid());

drop policy if exists owners_admin_all on public.owners;
create policy owners_admin_all on public.owners
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Etapa futura: el propietario podrá ver y editar sus propios datos.
drop policy if exists owners_self_select on public.owners;
create policy owners_self_select on public.owners
  for select to authenticated using (auth_user_id = auth.uid());
drop policy if exists owners_self_update on public.owners;
create policy owners_self_update on public.owners
  for update to authenticated using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());

drop policy if exists pets_admin_all on public.pets;
create policy pets_admin_all on public.pets
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Etapa futura: el propietario podrá ver y editar sus mascotas.
drop policy if exists pets_owner_select on public.pets;
create policy pets_owner_select on public.pets
  for select to authenticated using (
    exists (select 1 from public.owners o where o.id = pets.owner_id and o.auth_user_id = auth.uid())
  );
drop policy if exists pets_owner_update on public.pets;
create policy pets_owner_update on public.pets
  for update to authenticated using (
    exists (select 1 from public.owners o where o.id = pets.owner_id and o.auth_user_id = auth.uid())
  ) with check (
    exists (select 1 from public.owners o where o.id = pets.owner_id and o.auth_user_id = auth.uid())
  );

drop policy if exists qr_batches_admin_select on public.qr_batches;
create policy qr_batches_admin_select on public.qr_batches
  for select to authenticated using (public.is_admin());

-- qr_codes: el administrador solo LEE directamente; los cambios pasan por
-- las funciones de arriba para que el historial y las reglas siempre se cumplan.
drop policy if exists qr_codes_admin_select on public.qr_codes;
create policy qr_codes_admin_select on public.qr_codes
  for select to authenticated using (public.is_admin());

drop policy if exists qr_history_admin_select on public.qr_activation_history;
create policy qr_history_admin_select on public.qr_activation_history
  for select to authenticated using (public.is_admin());

-- qr_counter: sin políticas => nadie lo lee ni lo cambia salvo las funciones.

-- Permisos de ejecución
revoke all on function public.generate_qr_codes(integer) from public, anon;
revoke all on function public.set_qr_status(uuid[], text) from public, anon;
revoke all on function public.assign_pet_to_qr(uuid, jsonb, jsonb, boolean) from public, anon;
revoke all on function public.unassign_pet_from_qr(uuid) from public, anon;
revoke all on function public.qr_stats() from public, anon;
grant execute on function public.generate_qr_codes(integer) to authenticated;
grant execute on function public.set_qr_status(uuid[], text) to authenticated;
grant execute on function public.assign_pet_to_qr(uuid, jsonb, jsonb, boolean) to authenticated;
grant execute on function public.unassign_pet_from_qr(uuid) to authenticated;
grant execute on function public.qr_stats() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.resolve_qr(text) to anon, authenticated;

revoke all on public.qr_counter from anon, authenticated;
revoke all on public.qr_codes, public.qr_batches, public.qr_activation_history,
              public.owners, public.pets, public.admins from anon;
revoke insert, update, delete on public.qr_codes, public.qr_batches,
              public.qr_activation_history from authenticated;
grant select on public.qr_codes_admin to authenticated;
revoke all on public.qr_codes_admin from anon;

-- ---------------------------------------------------------------------
-- Almacenamiento de fotos de mascotas (etapa futura, ya preparado)
-- Bucket público de solo lectura; los nombres de archivo son UUID y no
-- contienen datos del propietario. Solo administradores suben archivos.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('pet-photos', 'pet-photos', true)
on conflict (id) do nothing;

drop policy if exists pet_photos_admin_insert on storage.objects;
create policy pet_photos_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'pet-photos' and public.is_admin());
drop policy if exists pet_photos_admin_update on storage.objects;
create policy pet_photos_admin_update on storage.objects
  for update to authenticated using (bucket_id = 'pet-photos' and public.is_admin());
drop policy if exists pet_photos_admin_delete on storage.objects;
create policy pet_photos_admin_delete on storage.objects
  for delete to authenticated using (bucket_id = 'pet-photos' and public.is_admin());

-- ---------------------------------------------------------------------
-- Consulta de varios códigos por su consecutivo (exportar e imprimir
-- selecciones grandes). Se ejecuta con los permisos de quien llama (RLS).
-- ---------------------------------------------------------------------
create or replace function public.qr_codes_by_seq(p_seqs integer[])
returns setof public.qr_codes_admin
language sql
stable
security invoker
set search_path = ''
as $$
  select * from public.qr_codes_admin where seq = any (p_seqs) order by seq limit 5000;
$$;
revoke all on function public.qr_codes_by_seq(integer[]) from public, anon;
grant execute on function public.qr_codes_by_seq(integer[]) to authenticated;
