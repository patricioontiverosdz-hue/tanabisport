begin;
create schema if not exists tsi240_payroll_private;
create table tsi240_payroll_private.aguinaldo_2026 (
 employee uuid primary key references public.profiles(id),
 daily numeric(12,2) not null check (daily > 0),
 service_days integer not null check (service_days between 1 and 365),
 benefit_days numeric(7,2) not null check (benefit_days >= 15),
 amount numeric generated always as (round(daily * service_days * benefit_days / 365,2)) stored,
 payout_date date not null check (payout_date between date '2026-01-01' and date '2026-12-18'),
 revision integer not null default 1,
 prepared_by uuid not null, approved_by uuid, approved_at timestamptz,
 paid_by uuid, paid_at timestamptz, payment_ref text
);
revoke all on tsi240_payroll_private.aguinaldo_2026 from public, anon, authenticated;
create function public.tsi_aguinaldo_2026(p_action text, p_employee uuid default null,
 p_daily numeric default null, p_service integer default null, p_benefit numeric default null,
 p_date date default null, p_revision integer default null, p_reference text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); local_day date := (now() at time zone 'America/Monterrey')::date;
begin
 if actor is null or not coalesce(public.is_admin(),false) then raise exception 'Administración requerida'; end if;
 if p_action='prepare' then
  if p_date < local_day or not exists(select 1 from public.profiles where id=p_employee and role in ('admin','foto','editora')) then raise exception 'Revisa la persona y la fecha de reparto'; end if;
  insert into tsi240_payroll_private.aguinaldo_2026 as a(employee,daily,service_days,benefit_days,payout_date,prepared_by)
  values(p_employee,p_daily,p_service,p_benefit,p_date,actor)
  on conflict(employee) do update set daily=excluded.daily,service_days=excluded.service_days,benefit_days=excluded.benefit_days,
   payout_date=excluded.payout_date,prepared_by=actor,revision=a.revision+1 where a.approved_at is null and a.revision=p_revision;
 elsif p_action='approve' then
  update tsi240_payroll_private.aguinaldo_2026 set approved_by=actor,approved_at=now(),revision=revision+1
   where employee=p_employee and revision=p_revision and approved_at is null and payout_date>=local_day;
 elsif p_action='paid' then
  update tsi240_payroll_private.aguinaldo_2026 set paid_by=actor,paid_at=now(),payment_ref=trim(p_reference),revision=revision+1
   where employee=p_employee and revision=p_revision and approved_at is not null and paid_at is null
   and payout_date<=local_day and length(trim(p_reference)) between 3 and 120;
 elsif p_action<>'list' or p_action is null then raise exception 'Operación desconocida';
 end if;
 if p_action<>'list' and not found then raise exception 'Revisa el estado, la fecha y la referencia. Actualiza la lista.'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(a) order by a.payout_date,a.employee),'[]'::jsonb) from tsi240_payroll_private.aguinaldo_2026 a);
end $$;
revoke all on function public.tsi_aguinaldo_2026(text,uuid,numeric,integer,numeric,date,integer,text) from public, anon;
grant execute on function public.tsi_aguinaldo_2026(text,uuid,numeric,integer,numeric,date,integer,text) to authenticated;
commit;
