-- Pruebas de la migración en PostgreSQL local (con supabase_shim.sql).
\set ON_ERROR_STOP 1
insert into auth.users values ('11111111-1111-1111-1111-111111111111','admin@test'),
                              ('22222222-2222-2222-2222-222222222222','user@test')
  on conflict do nothing;
insert into public.admins (user_id) values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;

create or replace function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond,false) then raise exception 'FALLÓ: %', msg; end if; raise notice 'OK: %', msg; end $$;

-- ---------- Visitante anónimo ----------
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform 1 from public.qr_codes; raise exception 'FALLÓ: anon pudo leer qr_codes';
exception when insufficient_privilege then raise notice 'OK: anon no puede leer qr_codes'; end $$;
do $$ begin
  perform 1 from public.owners; raise exception 'FALLÓ: anon pudo leer owners';
exception when insufficient_privilege then raise notice 'OK: anon no puede leer owners'; end $$;
do $$ begin
  perform public.generate_qr_codes(5); raise exception 'FALLÓ: anon generó códigos';
exception when insufficient_privilege then raise notice 'OK: anon no puede generar'; end $$;
select pg_temp.assert(public.resolve_qr('000001')->>'status' = 'not_found', 'anon resolve sin códigos = not_found');
select pg_temp.assert(public.resolve_qr('abc')->>'status' = 'not_found', 'código inválido = not_found');
reset role;

-- ---------- Usuario autenticado NO administrador ----------
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  perform public.generate_qr_codes(5); raise exception 'FALLÓ: no-admin generó';
exception when insufficient_privilege then raise notice 'OK: no-admin no puede generar'; end $$;
select pg_temp.assert((select count(*) from public.qr_codes) = 0, 'no-admin no ve códigos (RLS)');
select pg_temp.assert((select count(*) from public.owners) = 0, 'no-admin no ve propietarios (RLS)');
reset role;

-- ---------- Administrador ----------
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select * from public.generate_qr_codes(1);
select * from public.generate_qr_codes(10);
select pg_temp.assert((select count(*) from public.qr_codes) = 11, 'admin generó 11 códigos');
select pg_temp.assert((select string_agg(public_code, ',' order by seq) from public.qr_codes where seq <= 3) = '000001,000002,000003', 'numeración de 6 dígitos consecutiva');
select pg_temp.assert((select max(public_code) from public.qr_codes) = '000011', 'último código 000011');
select pg_temp.assert((select count(*) from public.qr_activation_history where action='created') = 11, 'historial de creación');
do $$ begin
  perform public.generate_qr_codes(1001); raise exception 'FALLÓ: permitió 1001';
exception when invalid_parameter_value then raise notice 'OK: límite de 1000 por lote'; end $$;
do $$ begin
  insert into public.qr_codes (seq, public_code) values (1, '000001'); raise exception 'FALLÓ: insert directo';
exception when insufficient_privilege then raise notice 'OK: no se insertan códigos fuera de la función'; end $$;

select * from public.qr_stats();
select pg_temp.assert((select available from public.qr_stats()) = 11, 'stats: 11 disponibles');

-- Asignar mascota
select public.assign_pet_to_qr(
  (select id from public.qr_codes where public_code='000002'),
  '{"name":"Firulais","species":"dog","breed":"Mestizo","show_call_button":true,"show_whatsapp":false}'::jsonb,
  '{"full_name":"Ana Pérez","phone":"+52 81 1234 5678","email":"ana@example.com"}'::jsonb,
  true);
select pg_temp.assert((select status::text from public.qr_codes where public_code='000002') = 'active', 'asignar+activar => active');
select pg_temp.assert((select pet_name from public.qr_codes_admin where public_code='000002') = 'Firulais', 'vista muestra nombre de mascota');
select pg_temp.assert((select activated_at is not null and assigned_at is not null from public.qr_codes where public_code='000002'), 'fechas de asignación y activación');

-- Asignar sin activar
select public.assign_pet_to_qr(
  (select id from public.qr_codes where public_code='000003'),
  '{"name":"Misha","species":"cat"}'::jsonb, '{"full_name":"Luis"}'::jsonb, false);
select pg_temp.assert((select status::text from public.qr_codes where public_code='000003') = 'assigned', 'asignar sin activar => assigned');

-- Desactivar / activar
select public.set_qr_status(array[(select id from public.qr_codes where public_code='000002'),
                                   (select id from public.qr_codes where public_code='000004')], 'deactivate');
select pg_temp.assert((select count(*) from public.qr_codes where status='inactive') = 2, 'desactivar 2');
select public.set_qr_status(array[(select id from public.qr_codes where public_code='000002'),
                                   (select id from public.qr_codes where public_code='000004')], 'activate');
select pg_temp.assert((select status::text from public.qr_codes where public_code='000002') = 'active', 'reactivar con mascota => active');
select pg_temp.assert((select status::text from public.qr_codes where public_code='000004') = 'available', 'reactivar sin mascota => available');
select pg_temp.assert((select count(*) from public.qr_activation_history h join public.qr_codes q on q.id=h.qr_code_id where q.public_code='000002') = 4, 'historial completo de 000002');

-- Inmutabilidad
reset role;
do $$ begin
  update public.qr_codes set public_code = '999999', seq = 999999 where public_code = '000005';
  raise exception 'FALLÓ: cambió el código';
exception when check_violation then raise notice 'OK: el código público no se puede cambiar'; end $$;
do $$ begin
  delete from public.qr_codes where public_code = '000005';
  raise exception 'FALLÓ: borró';
exception when check_violation then raise notice 'OK: los códigos no se borran'; end $$;
do $$ begin
  update public.qr_codes set status = 'active' where public_code = '000005';
  raise exception 'FALLÓ: activo sin mascota';
exception when check_violation then raise notice 'OK: no puede estar activo sin mascota'; end $$;

-- ---------- Resolución pública ----------
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select public.resolve_qr('000002');
select pg_temp.assert(public.resolve_qr('000002')->>'status' = 'active', 'anon: 000002 activo');
select pg_temp.assert(public.resolve_qr('000002')->'pet'->>'name' = 'Firulais', 'anon: ve nombre de mascota');
select pg_temp.assert(public.resolve_qr('000002')::text not like '%Ana%' and public.resolve_qr('000002')::text not like '%ana@example%', 'anon: NO ve nombre ni correo del propietario');
select pg_temp.assert(public.resolve_qr('000002')->'contact'->>'whatsapp' is null, 'anon: whatsapp oculto si no se permitió');
select pg_temp.assert(public.resolve_qr('000002')->'contact'->>'phone' is not null, 'anon: teléfono visible si se permitió');
select pg_temp.assert(public.resolve_qr('000001')->>'status' = 'not_activated', 'anon: disponible => not_activated');
select pg_temp.assert(public.resolve_qr('000003')->>'status' = 'not_activated', 'anon: asignado sin activar => not_activated');
select pg_temp.assert(public.resolve_qr('000003')::text not like '%Misha%', 'anon: no ve mascota de código no activado');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.set_qr_status(array[(select id from public.qr_codes where public_code='000002')], 'deactivate');
reset role;
set role anon;
select pg_temp.assert(public.resolve_qr('000002')->>'status' = 'inactive', 'anon: desactivado => inactive');
select pg_temp.assert(public.resolve_qr('000002')::text not like '%Firulais%', 'anon: desactivado no muestra mascota');
select pg_temp.assert(public.resolve_qr('999999')->>'status' = 'not_found', 'anon: inexistente => not_found');
reset role;
\echo TODAS_LAS_PRUEBAS_OK
