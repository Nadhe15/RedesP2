-- UP (US-08). Requiere las migraciones anteriores.
create table public.cursos (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null default auth.uid() references auth.users on delete cascade,
  docente_nombre text,
  titulo text not null check (length(trim(titulo)) between 3 and 80),
  catedra text not null check (catedra in ('Oboe Sinfónico','Guitarra Clásica','Cuatro Venezolano','Fagot','Violín','Canto','Armonía','Lenguaje Musical')),
  nivel text not null check (nivel in ('Inicial','Intermedio','Avanzado')),
  horario text not null check (length(trim(horario)) between 5 and 100),
  descripcion text not null check (length(trim(descripcion)) between 10 and 500),
  cupos int not null check (cupos between 1 and 100),
  estado text not null default 'pendiente' check (estado in ('pendiente','publicado'))
);
create table public.horarios_disponibles (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null default auth.uid() references auth.users on delete cascade,
  dia text not null check (dia in ('Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo')),
  inicio time not null,
  fin time not null check (fin > inicio),
  unique (docente_id, dia, inicio)
);
create function public.curso_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.docente_nombre := (select nombre_completo from usuarios where id = new.docente_id);
  if auth.uid() is not null and not public.es_admin_atril()
  then new.estado := 'pendiente'; end if;
  return new;
end $$;
create trigger curso_guard before insert or update on public.cursos for each row execute function public.curso_guard();
alter table public.cursos enable row level security;
alter table public.horarios_disponibles enable row level security;
create policy cursos_ver on public.cursos for select using (estado = 'publicado' or docente_id = auth.uid());
create policy cursos_crear on public.cursos for insert with check (docente_id = auth.uid() and exists (select 1 from public.usuarios where id = auth.uid() and rol::text = 'profesor_docente' and estado_verificacion = 'verificado'));
create policy cursos_borrar on public.cursos for delete using (docente_id = auth.uid());
create policy horarios_ver on public.horarios_disponibles for select using (true);
create policy horarios_mios on public.horarios_disponibles for all using (docente_id = auth.uid()) with check (docente_id = auth.uid() and exists (select 1 from public.usuarios where id = auth.uid() and rol::text = 'profesor_docente' and estado_verificacion = 'verificado'));
grant select on public.cursos, public.horarios_disponibles to anon;
grant select, insert, delete on public.cursos, public.horarios_disponibles to authenticated;
create policy cursos_admin_ver on public.cursos for select to authenticated using (public.es_admin_atril());
create policy cursos_admin_aprobar on public.cursos for update to authenticated using (public.es_admin_atril()) with check (public.es_admin_atril());
grant update on public.cursos to authenticated;
