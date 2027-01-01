-- simulate_tamper: a shadow-table row type can't be cast to audit_log directly; build the row from its columns
-- (audit_log_shadow is `like audit_log`, so the column order matches).
create or replace function public.simulate_tamper(p_campus uuid)
returns table (ok boolean, first_bad_seq bigint, checked bigint, tampered_seq bigint) language plpgsql security definer
set search_path = public as $$
declare target bigint;
begin
  delete from audit_log_shadow where campus_id = p_campus;
  insert into audit_log_shadow select * from audit_log where campus_id = p_campus;
  select s.chain_seq into target from audit_log_shadow s where s.campus_id = p_campus
    order by s.chain_seq desc offset 2 limit 1;
  if target is null then select min(s.chain_seq) into target from audit_log_shadow s where s.campus_id = p_campus; end if;
  update audit_log_shadow s set data = s.data || jsonb_build_object('tampered', true, 'note', 'edited outside the app')
   where s.campus_id = p_campus and s.chain_seq = target;
  return query select v.ok, v.first_bad_seq, v.checked, target
    from app.verify_chain_rows(array(select row(s.*)::audit_log from audit_log_shadow s where s.campus_id = p_campus order by s.chain_seq)) v;
end $$;
