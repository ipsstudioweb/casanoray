-- ============================================================
--  BASE DE DATOS de Casa Noray (Supabase)
--
--  Se pega entero en Supabase > SQL Editor y se pulsa Run.
--  Antes, crea tu usuario en Authentication > Users > Add user.
--  Se puede ejecutar más de una vez: no borra las reservas.
--
--  Idea principal: el público NO puede tocar las tablas. Solo puede
--  llamar a unas pocas funciones, y las normas se comprueban aquí,
--  no en su navegador. Así nadie se las puede saltar.
-- ============================================================

-- ---------- Tablas ----------

-- Normas del local. Una sola fila. Si cambias algo aquí, cámbialo también en config.js.
create table if not exists public.ajustes (
  id           int primary key default 1 check (id = 1),
  aforo        int not null default 30,   -- personas sentadas a la vez
  duracion     int not null default 90,   -- minutos que se ocupa la mesa
  cada         int not null default 30,   -- una hora disponible cada X minutos
  grupo_maximo int not null default 8,
  dias_maximo  int not null default 60,
  antelacion   int not null default 60    -- minutos
);
-- Minutos que se guarda la mesa mientras el restaurante no confirma.
alter table public.ajustes add column if not exists espera int not null default 60;
insert into public.ajustes (id) values (1) on conflict do nothing;

-- Horario. dia: 0 = domingo, 1 = lunes... 6 = sábado. Si un día no sale, está cerrado.
create table if not exists public.horario (
  dia   int  not null check (dia between 0 and 6),
  turno text not null,
  desde time not null,
  hasta time not null,
  primary key (dia, turno)
);
insert into public.horario
select d, 'comida', time '13:00', time '15:30' from unnest(array[0,2,3,4,5,6]) d
union all
select d, 'cena', time '20:00', time '22:30' from unnest(array[2,3,4,5,6]) d
on conflict do nothing;

create table if not exists public.reservas (
  codigo   text primary key,
  fecha    date not null,
  hora     time not null,
  personas int  not null check (personas between 1 and 100),
  nombre   text not null check (length(nombre) between 1 and 60),
  telefono text not null check (length(telefono) between 1 and 20),
  notas    text not null default '' check (length(notas) <= 140),
  estado   text not null default 'confirmada' check (estado in ('confirmada', 'sentada', 'no vino', 'cancelada')),
  origen   text not null default 'web' check (origen in ('web', 'teléfono')),
  creada   timestamptz not null default now()
);
-- Una reserva de la web nace "pendiente" y ocupa sitio solo hasta "vence".
-- Si nadie la confirma a tiempo, deja de ocupar ella sola: no hay que borrarla.
alter table public.reservas add column if not exists vence timestamptz;
alter table public.reservas drop constraint if exists reservas_estado_check;
alter table public.reservas add constraint reservas_estado_check
  check (estado in ('pendiente', 'confirmada', 'sentada', 'no vino', 'cancelada'));
create index if not exists reservas_fecha on public.reservas (fecha);

-- Horas que el restaurante cierra a mano.
create table if not exists public.bloqueos (
  fecha date not null,
  hora  time not null,
  primary key (fecha, hora)
);

-- Quién puede entrar en el panel. Tener cuenta no basta: hay que estar en esta lista.
create table if not exists public.equipo (
  usuario uuid primary key references auth.users (id) on delete cascade
);

-- ---------- Funciones internas ----------

create or replace function public.es_equipo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipo where usuario = auth.uid());
$$;

-- "+34 600 000 000" y "600000000" son el mismo teléfono.
create or replace function public.solo_cifras(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(t, '\D', '', 'g'), '^(00)?34(\d{9})$', '\2');
$$;

create or replace function public.minutos(h time) returns int
language sql immutable set search_path = '' as $$
  select (extract(hour from h) * 60 + extract(minute from h))::int;
$$;

-- ¿Esta reserva está ocupando sitio?
create or replace function public.ocupa(p_estado text, p_vence timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select p_estado in ('confirmada', 'sentada') or (p_estado = 'pendiente' and p_vence > now());
$$;

-- Sitios libres durante toda la estancia de alguien que llega a esa hora.
create or replace function public.libres(p_fecha date, p_hora time) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, a.aforo - coalesce(max(ocupado.n), 0))::int
  from public.ajustes a
  cross join lateral generate_series(public.minutos(p_hora), public.minutos(p_hora) + a.duracion - 1, a.cada) m
  cross join lateral (
    select coalesce(sum(r.personas), 0) as n from public.reservas r
    where r.fecha = p_fecha and public.ocupa(r.estado, r.vence)
      and public.minutos(r.hora) <= m and m < public.minutos(r.hora) + a.duracion
  ) ocupado
  group by a.aforo;
$$;

-- Todas las horas a las que abre un día.
create or replace function public.horas_de(p_fecha date) returns setof time
language sql stable security definer set search_path = '' as $$
  select h.desde + make_interval(mins => m)
  from public.ajustes a, public.horario h,
       generate_series(0, public.minutos(h.hasta) - public.minutos(h.desde), a.cada) m
  where h.dia = extract(dow from p_fecha)
  order by 1;
$$;

-- ¿Se puede reservar por la web a esa hora, sin contar el aforo?
create or replace function public.a_tiempo(p_fecha date, p_hora time) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_fecha + p_hora) >= (now() at time zone 'Europe/Madrid') + make_interval(mins => a.antelacion)
     and p_fecha <= (now() at time zone 'Europe/Madrid')::date + a.dias_maximo
     and not exists (select 1 from public.bloqueos b where b.fecha = p_fecha and b.hora = p_hora)
  from public.ajustes a;
$$;

-- ---------- Funciones que puede usar el público ----------

-- Horas de un día y si cabe ese grupo. No enseña ningún dato personal.
create or replace function public.disponibilidad(p_fecha date, p_personas int)
returns table (hora text, libre boolean)
language sql stable security definer set search_path = '' as $$
  select to_char(h, 'HH24:MI'), public.a_tiempo(p_fecha, h) and public.libres(p_fecha, h) >= p_personas
  from public.horas_de(p_fecha) h order by h;
$$;

create or replace function public.reservar(
  p_fecha date, p_hora time, p_personas int, p_nombre text, p_telefono text,
  p_notas text default '', p_panel boolean default false
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  a public.ajustes;
  tel text := public.solo_cifras(coalesce(p_telefono, ''));
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  azar bytea;
  nuevo text;
  v_vence timestamptz;
begin
  if p_panel and not public.es_equipo() then raise exception 'Entra en el panel para hacer eso.'; end if;
  select * into a from public.ajustes;

  -- Si dos personas reservan el mismo día a la vez, la segunda espera aquí
  -- hasta que termine la primera. Sin esto podrían quedarse las dos el último sitio.
  perform pg_advisory_xact_lock(7001, p_fecha - date '2000-01-01');

  if not exists (select 1 from public.horas_de(p_fecha) h where h = p_hora) then
    raise exception 'Ese día no abrimos a esa hora.'; end if;
  if p_personas is null or p_personas < 1 then raise exception 'Indica cuántas personas sois.'; end if;
  if length(trim(coalesce(p_nombre, ''))) not between 1 and 60 then raise exception 'Escribe un nombre de hasta 60 letras.'; end if;
  if length(tel) not between 9 and 15 or length(trim(p_telefono)) > 20 then raise exception 'Revisa el teléfono: faltan o sobran cifras.'; end if;
  if length(coalesce(p_notas, '')) > 140 then raise exception 'Las notas son demasiado largas.'; end if;

  if not p_panel then
    if p_personas > a.grupo_maximo then raise exception 'Para grupos grandes, llámanos.'; end if;
    if not public.a_tiempo(p_fecha, p_hora) then raise exception 'Esa hora ya no se puede reservar por la web. Elige otra.'; end if;
    if exists (select 1 from public.reservas r where r.fecha = p_fecha and (r.estado = 'no vino' or public.ocupa(r.estado, r.vence))
               and public.solo_cifras(r.telefono) = tel) then
      raise exception 'Ya hay una reserva con ese teléfono para ese día. Cancélala antes de hacer otra, o llámanos.'; end if;
  end if;

  if public.libres(p_fecha, p_hora) < p_personas then
    raise exception 'No queda sitio para % a las %. Elige otra hora.', p_personas, to_char(p_hora, 'HH24:MI'); end if;

  loop
    azar := uuid_send(gen_random_uuid());
    select string_agg(substr(letras, get_byte(azar, i) % 32 + 1, 1), '') into nuevo from generate_series(0, 5) i;
    exit when not exists (select 1 from public.reservas where codigo = nuevo);
  end loop;

  -- Las del teléfono ya las ha atendido alguien, así que entran confirmadas.
  if not p_panel then v_vence := now() + make_interval(mins => a.espera); end if;

  insert into public.reservas (codigo, fecha, hora, personas, nombre, telefono, notas, origen, estado, vence)
  values (nuevo, p_fecha, p_hora, p_personas, trim(p_nombre), trim(p_telefono), trim(coalesce(p_notas, '')),
          case when p_panel then 'teléfono' else 'web' end,
          case when p_panel then 'confirmada' else 'pendiente' end, v_vence);

  return json_build_object('codigo', nuevo, 'fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'),
                           'personas', p_personas, 'nombre', trim(p_nombre), 'vence', v_vence);
end $$;

-- Hacen falta el código Y el teléfono.
create or replace function public.buscar_reserva(p_codigo text, p_telefono text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('codigo', codigo, 'fecha', fecha, 'hora', to_char(hora, 'HH24:MI'),
    'personas', personas, 'nombre', nombre, 'vence', vence,
    'estado', case when estado = 'pendiente' and not public.ocupa(estado, vence) then 'caducada' else estado end,
    'cancelable', estado in ('pendiente', 'confirmada') and (fecha + hora) > (now() at time zone 'Europe/Madrid'))
  from public.reservas
  where codigo = upper(trim(p_codigo)) and public.solo_cifras(telefono) = public.solo_cifras(p_telefono);
$$;

create or replace function public.cancelar_reserva(p_codigo text, p_telefono text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reservas set estado = 'cancelada'
  where codigo = upper(trim(p_codigo)) and public.solo_cifras(telefono) = public.solo_cifras(p_telefono)
    and estado in ('pendiente', 'confirmada') and (fecha + hora) > (now() at time zone 'Europe/Madrid');
  if not found then raise exception 'Esa reserva ya no se puede cancelar.'; end if;
end $$;

-- ---------- Función del panel ----------

create or replace function public.cambiar_estado(p_codigo text, p_estado text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reservas;
begin
  if not public.es_equipo() then raise exception 'Entra en el panel para hacer eso.'; end if;
  select * into r from public.reservas where codigo = p_codigo;
  if not found then raise exception 'No encontramos esa reserva.'; end if;
  perform pg_advisory_xact_lock(7001, r.fecha - date '2000-01-01');
  select * into r from public.reservas where codigo = p_codigo;
  -- Si no estaba ocupando sitio y ahora va a ocuparlo, tiene que caber.
  if not public.ocupa(r.estado, r.vence) and public.ocupa(p_estado, r.vence)
     and public.libres(r.fecha, r.hora) < r.personas then
    raise exception 'Ya no queda sitio para esa reserva.'; end if;
  update public.reservas set estado = p_estado where codigo = p_codigo;
end $$;

-- ---------- Permisos: se cierra todo y se abre solo lo necesario ----------

alter table public.ajustes  enable row level security;
alter table public.horario  enable row level security;
alter table public.reservas enable row level security;
alter table public.bloqueos enable row level security;
alter table public.equipo   enable row level security;

revoke all on public.ajustes, public.horario, public.reservas, public.bloqueos, public.equipo from anon, authenticated;
grant select on public.reservas to authenticated;
grant select, insert, delete on public.bloqueos to authenticated;

drop policy if exists "El equipo ve las reservas" on public.reservas;
create policy "El equipo ve las reservas" on public.reservas for select to authenticated using ((select public.es_equipo()));
drop policy if exists "El equipo cierra horas" on public.bloqueos;
create policy "El equipo cierra horas" on public.bloqueos for all to authenticated
  using ((select public.es_equipo())) with check ((select public.es_equipo()));

revoke execute on function
  public.es_equipo(), public.solo_cifras(text), public.minutos(time), public.ocupa(text, timestamptz), public.libres(date, time),
  public.horas_de(date), public.a_tiempo(date, time), public.disponibilidad(date, int),
  public.reservar(date, time, int, text, text, text, boolean), public.buscar_reserva(text, text),
  public.cancelar_reserva(text, text), public.cambiar_estado(text, text)
from public, anon, authenticated;

grant execute on function
  public.disponibilidad(date, int), public.reservar(date, time, int, text, text, text, boolean),
  public.buscar_reserva(text, text), public.cancelar_reserva(text, text)
to anon, authenticated;
grant execute on function public.es_equipo(), public.cambiar_estado(text, text) to authenticated;

-- ---------- Tu usuario entra en el equipo ----------
-- Solo si el equipo está vacío: mete la primera cuenta que se creó.

insert into public.equipo (usuario)
select id from auth.users where not exists (select 1 from public.equipo)
order by created_at limit 1;

-- Al terminar tiene que salir tu correo aquí abajo.
select u.email as puede_entrar_en_el_panel from public.equipo e join auth.users u on u.id = e.usuario;
