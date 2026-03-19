create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text not null,
  available_credit numeric not null default 0,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create or replace function public.profiles_prevent_sensitive_updates()
returns trigger
language plpgsql
as $$
declare
  jwt_role text;
  allow_credit_update text;
begin
  jwt_role := current_setting('request.jwt.claim.role', true);
  allow_credit_update := current_setting('app.allow_available_credit_update', true);
  if jwt_role = 'service_role' then
    return new;
  end if;

  if new.email is distinct from old.email then
    raise exception 'email no se puede modificar desde el cliente';
  end if;

  if allow_credit_update = 'true' then
    return new;
  end if;

  if new.available_credit is distinct from old.available_credit then
    raise exception 'available_credit no se puede modificar desde el cliente';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_prevent_sensitive_updates on public.profiles;
create trigger trg_profiles_prevent_sensitive_updates
before update on public.profiles
for each row
execute function public.profiles_prevent_sensitive_updates();

create or replace function public.increment_available_credit(delta numeric)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  updated public.profiles;
begin
  if delta is null or delta <= 0 then
    raise exception 'delta must be > 0';
  end if;

  perform set_config('app.allow_available_credit_update', 'true', true);

  update public.profiles
  set available_credit = available_credit + delta
  where id = auth.uid()
  returning * into updated;

  return updated;
end;
$$;

grant execute on function public.increment_available_credit(numeric) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (id) do update set
    email = excluded.email,
    name = coalesce(excluded.name, public.profiles.name);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();
