-- CampusAssist AI · initial schema
-- Shared schema + campus_id + RLS on every table. Server-only tables get no grants for anon/authenticated.
-- Dates that carry business meaning (effective/review) are IST calendar dates (`date`), computed by the app clock.

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists app;

create type app_role as enum ('student', 'staff', 'doc_owner', 'campus_admin', 'ops_admin');
create type doc_visibility as enum ('public', 'staff');
create type doc_status as enum ('draft', 'approved', 'archived', 'rejected');
create type ticket_status as enum ('submitted', 'retrying', 'delivered', 'in_progress', 'replied', 'resolved', 'dead_letter');
create type outbox_status as enum ('pending', 'processing', 'retry', 'done', 'dead');

-- ───────────────────────── tenancy ─────────────────────────
create table campuses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  short_name text not null,
  accent text not null default '#0f5e63',
  is_demo boolean not null default false,
  corpus_version bigint not null default 1,
  created_at timestamptz not null default now()
);

create table departments (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references campuses(id) on delete cascade,
  slug text not null,
  name text not null,
  email text, phone text, room text, hours text,
  sla_hours int not null default 48,
  is_default boolean not null default false,
  keywords text[] not null default '{}',
  unique (campus_id, slug),
  unique (campus_id, id)
);
create unique index one_default_dept_per_campus on departments (campus_id) where is_default;

create table memberships (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  campus_id uuid not null references campuses(id) on delete cascade,
  role app_role not null,
  department_id uuid,
  display_name text,
  foreign key (campus_id, department_id) references departments(campus_id, id),
  unique (user_id, campus_id, role)
);
create index memberships_user_idx on memberships (user_id);

-- ───────────────────────── documents ─────────────────────────
create table documents (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references campuses(id) on delete cascade,
  slug text not null,
  title text not null,
  office text not null,
  owner_department_id uuid not null,
  topic_key text not null,
  visibility doc_visibility not null default 'public',
  doc_type text not null default 'notice',
  created_at timestamptz not null default now(),
  unique (campus_id, slug),
  unique (campus_id, id),
  foreign key (campus_id, owner_department_id) references departments(campus_id, id)
);

create table document_versions (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null,
  document_id uuid not null,
  version int not null,
  status doc_status not null default 'draft',
  effective_from date,                 -- null = undated (treated as always in effect, flagged in UI)
  effective_to date,                   -- inclusive; null = open-ended
  review_due date,
  supersedes_version_id uuid references document_versions(id),
  content text not null,
  content_sha256 text not null,
  source_url text,
  file_path text,
  uploaded_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  warnings jsonb not null default '[]',
  row_version int not null default 1,
  created_at timestamptz not null default now(),
  foreign key (campus_id, document_id) references documents(campus_id, id) on delete cascade,
  unique (campus_id, id),
  unique (document_id, version),
  check (effective_to is null or effective_from is null or effective_to >= effective_from)
);
create unique index dv_no_dup_content on document_versions (campus_id, content_sha256) where status <> 'rejected';
-- two approved versions of the same document may never overlap in time
alter table document_versions add constraint dv_no_overlap exclude using gist (
  document_id with =,
  daterange(coalesce(effective_from, '-infinity'::date), coalesce(effective_to, 'infinity'::date), '[]') with &&
) where (status = 'approved');

create table chunks (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null,
  document_version_id uuid not null,
  ord int not null,
  heading text,
  content text not null,
  embedding extensions.vector(384),
  embedding_model text,
  fts tsvector generated always as (to_tsvector('english', coalesce(heading, '') || ' ' || content)) stored,
  fts_simple tsvector generated always as (to_tsvector('simple', coalesce(heading, '') || ' ' || content)) stored,
  foreign key (campus_id, document_version_id) references document_versions(campus_id, id) on delete cascade
);
create index chunks_embedding_hnsw on chunks using hnsw (embedding extensions.vector_cosine_ops);
create index chunks_fts_gin on chunks using gin (fts);
create index chunks_fts_simple_gin on chunks using gin (fts_simple);
create index chunks_dv_idx on chunks (campus_id, document_version_id);

-- ───────────────────────── answers + cache ─────────────────────────
create table answers (
  id text primary key,
  campus_id uuid not null references campuses(id) on delete cascade,
  session_id text,
  question_redacted text not null,
  lang text not null default 'en',
  outcome text not null,
  mode text not null,
  payload jsonb not null,
  corpus_version bigint not null,
  latency_ms int,
  created_at timestamptz not null default now()
);
create index answers_campus_time on answers (campus_id, created_at desc);

create table answer_citations (
  answer_id text not null references answers(id) on delete cascade,
  campus_id uuid not null,
  document_id uuid not null,
  version_id uuid not null,
  primary key (answer_id, version_id)
);
create index citations_version_idx on answer_citations (version_id);

create table answer_cache (
  campus_id uuid not null references campuses(id) on delete cascade,
  cache_key text not null,
  answer_id text not null references answers(id) on delete cascade,
  question text not null,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  primary key (campus_id, cache_key)
);
create table answer_cache_docs (
  campus_id uuid not null,
  cache_key text not null,
  document_id uuid not null,
  primary key (campus_id, cache_key, document_id),
  foreign key (campus_id, cache_key) references answer_cache(campus_id, cache_key) on delete cascade
);
create index acd_doc_idx on answer_cache_docs (campus_id, document_id);

create table feedback (
  id bigserial primary key,
  campus_id uuid not null,
  answer_id text not null references answers(id) on delete cascade,
  helpful boolean not null,
  note text,
  created_at timestamptz not null default now()
);

-- ───────────────────────── routing ─────────────────────────
create table ticket_counters (campus_id uuid primary key references campuses(id) on delete cascade, next_no bigint not null default 1);

create table tickets (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references campuses(id) on delete cascade,
  public_no text not null,
  department_id uuid not null,
  requester_id uuid,
  requester_session text,
  question_redacted text not null,
  question_hash text not null,
  answer_id text references answers(id) on delete set null,
  roll_no text,
  contact_consent boolean not null default false,
  status ticket_status not null default 'submitted',
  routing_reason text,
  routing_confidence real,
  attempts int not null default 0,
  reply text,
  idempotency_key text not null,
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, department_id) references departments(campus_id, id),
  unique (campus_id, public_no),
  unique (campus_id, idempotency_key)
);
create unique index tickets_one_open_per_question on tickets (campus_id, requester_id, question_hash)
  where status not in ('resolved', 'dead_letter');
create index tickets_inbox_idx on tickets (campus_id, department_id, status, due_at);
create index tickets_requester_idx on tickets (requester_id, created_at desc);

create table ticket_events (
  id bigserial primary key,
  campus_id uuid not null,
  ticket_id uuid not null references tickets(id) on delete cascade,
  kind text not null,
  actor text not null,
  note text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index ticket_events_ticket_idx on ticket_events (ticket_id, id);

create table outbox (
  id bigserial primary key,
  campus_id uuid not null references campuses(id) on delete cascade,
  topic text not null,
  payload jsonb not null,
  status outbox_status not null default 'pending',
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  chaos jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index outbox_ready_idx on outbox (next_attempt_at) where status in ('pending', 'retry');
create index outbox_dead_idx on outbox (campus_id, created_at desc) where status = 'dead';

-- ───────────────────────── ops ─────────────────────────
create table audit_log (
  id bigserial primary key,
  campus_id uuid not null references campuses(id) on delete cascade,
  chain_seq bigint not null,
  actor_id text not null,
  actor_role text not null,
  action text not null,
  target_type text,
  target_id text,
  data jsonb not null default '{}',
  created_at timestamptz not null,
  prev_hash bytea not null,
  row_hash bytea not null,
  unique (campus_id, chain_seq)
);
create index audit_campus_time_idx on audit_log (campus_id, chain_seq desc);
create table audit_log_shadow (like audit_log including defaults);

create table feature_flags (
  id bigserial primary key,
  campus_id uuid not null references campuses(id) on delete cascade,
  session_id text not null default '',
  key text not null,
  value jsonb not null default 'true',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (campus_id, session_id, key)
);

create table provider_calls (
  id bigserial primary key,
  campus_id uuid,
  provider text not null,
  ok boolean not null,
  status text,
  latency_ms int,
  at timestamptz not null default now()
);
create index provider_calls_at on provider_calls (at desc);

create table request_events (
  id bigserial primary key,
  campus_id uuid,
  route text not null,
  outcome text,
  mode text,
  latency_ms int,
  cache_hit boolean,
  at timestamptz not null default now()
);
create index request_events_at on request_events (campus_id, at desc);

-- ───────────────────────── helper functions ─────────────────────────
create or replace function app.has_role(p_campus uuid, p_roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m
                 where m.user_id = (select auth.uid()) and m.campus_id = p_campus and m.role = any(p_roles));
$$;

create or replace function app.my_dept_ids(p_campus uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(department_id), '{}') from memberships
  where user_id = (select auth.uid()) and campus_id = p_campus and department_id is not null;
$$;

-- corpus_version bump whenever an approved version appears/disappears
create or replace function app.bump_corpus_version() returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.status = 'approved')
     or (tg_op = 'UPDATE' and (old.status is distinct from new.status
         or old.effective_from is distinct from new.effective_from or old.effective_to is distinct from new.effective_to))
     or (tg_op = 'DELETE' and old.status = 'approved') then
    update campuses set corpus_version = corpus_version + 1 where id = coalesce(new.campus_id, old.campus_id);
  end if;
  return coalesce(new, old);
end $$;
create trigger dv_bump after insert or update or delete on document_versions
  for each row execute function app.bump_corpus_version();

-- 00:00 IST tick: versions that start today / ended yesterday change what is "in effect"
create or replace function public.tick_corpus_transitions(p_today date default (now() at time zone 'Asia/Kolkata')::date)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update campuses c set corpus_version = corpus_version + 1
  where exists (select 1 from document_versions dv
                where dv.campus_id = c.id and dv.status = 'approved'
                  and (dv.effective_from = p_today or dv.effective_to = p_today - 1));
  get diagnostics n = row_count;
  return n;
end $$;

-- maker-checker publish: approve a draft, close the superseded version the day before the new one starts
create or replace function public.publish_version(p_version uuid, p_approver uuid, p_expected_row_version int)
returns void language plpgsql security definer set search_path = public as $$
declare v document_versions;
begin
  select * into v from document_versions where id = p_version for update;
  if not found then raise exception 'version not found'; end if;
  if v.row_version <> p_expected_row_version then raise exception 'stale edit: version changed (row_version %)', v.row_version; end if;
  if v.status <> 'draft' then raise exception 'only drafts can be published (status %)', v.status; end if;
  if v.uploaded_by is not null and v.uploaded_by = p_approver then raise exception 'maker-checker: uploader cannot approve'; end if;
  if v.supersedes_version_id is not null then
    update document_versions
       set effective_to = least(coalesce(effective_to, 'infinity'::date), coalesce(v.effective_from, current_date) - 1),
           row_version = row_version + 1
     where id = v.supersedes_version_id and status = 'approved';
  end if;
  update document_versions
     set status = 'approved', approved_by = p_approver, approved_at = now(), row_version = row_version + 1
   where id = p_version;
end $$;

-- ticket lifecycle guard
create or replace function app.check_ticket_transition() returns trigger language plpgsql as $$
begin
  if old.status = new.status then return new; end if;
  if not (
    (old.status = 'submitted'   and new.status in ('delivered', 'retrying', 'dead_letter')) or
    (old.status = 'retrying'    and new.status in ('delivered', 'retrying', 'dead_letter')) or
    (old.status = 'dead_letter' and new.status in ('delivered', 'in_progress', 'replied', 'resolved')) or
    (old.status = 'delivered'   and new.status in ('in_progress', 'replied', 'resolved', 'delivered')) or
    (old.status = 'in_progress' and new.status in ('replied', 'resolved', 'delivered')) or
    (old.status = 'replied'     and new.status in ('resolved', 'in_progress'))
  ) then
    raise exception 'illegal ticket transition % -> %', old.status, new.status;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger tickets_fsm before update of status on tickets for each row execute function app.check_ticket_transition();

-- create case atomically: ticket + event + outbox row (idempotent on key, merges open duplicates)
create or replace function public.create_case(
  p_campus uuid, p_department uuid, p_requester uuid, p_session text, p_question text, p_question_hash text,
  p_answer_id text, p_roll_no text, p_consent boolean, p_reason text, p_confidence real, p_idem text,
  p_dept_slug text, p_chaos jsonb)
returns table (ticket_id uuid, public_no text, status ticket_status, merged boolean)
language plpgsql security definer set search_path = public as $$
declare t tickets; n bigint; prefix text; sla int;
begin
  select * into t from tickets where campus_id = p_campus and idempotency_key = p_idem;
  if found then return query select t.id, t.public_no, t.status, false; return; end if;
  select * into t from tickets where campus_id = p_campus and requester_id = p_requester
     and question_hash = p_question_hash and tickets.status not in ('resolved', 'dead_letter');
  if found then
    insert into ticket_events (campus_id, ticket_id, kind, actor, note) values (p_campus, t.id, 'merged', 'system', 'Same question asked again');
    return query select t.id, t.public_no, t.status, true; return;
  end if;
  insert into ticket_counters (campus_id) values (p_campus) on conflict (campus_id) do nothing;
  update ticket_counters set next_no = next_no + 1 where campus_id = p_campus returning next_no - 1 into n;
  prefix := case p_dept_slug when 'finance' then 'FIN' when 'hostel' then 'HOS' when 'scholarship' then 'SCH'
    when 'examinations' then 'EXM' when 'academic' then 'ACD' when 'transport' then 'TRN' when 'wellbeing' then 'WEL' else 'HLP' end;
  select sla_hours into sla from departments where id = p_department;
  insert into tickets (campus_id, public_no, department_id, requester_id, requester_session, question_redacted, question_hash,
                       answer_id, roll_no, contact_consent, routing_reason, routing_confidence, idempotency_key, due_at)
  values (p_campus, prefix || '-' || lpad((n + 400)::text, 5, '0'), p_department, p_requester, p_session, p_question, p_question_hash,
          p_answer_id, p_roll_no, p_consent, p_reason, p_confidence, p_idem, now() + make_interval(hours => coalesce(sla, 48)))
  returning * into t;
  insert into ticket_events (campus_id, ticket_id, kind, actor, note, data)
    values (p_campus, t.id, 'submitted', 'student', null, jsonb_build_object('reason', p_reason, 'confidence', p_confidence));
  insert into outbox (campus_id, topic, payload, chaos) values (p_campus, 'route', jsonb_build_object('ticket_id', t.id), coalesce(p_chaos, '{}'));
  return query select t.id, t.public_no, t.status, false;
end $$;

-- lease ready outbox rows (SKIP LOCKED so concurrent drains never double-deliver)
create or replace function public.claim_outbox(p_limit int default 20)
returns setof outbox language sql security definer set search_path = public as $$
  update outbox o set status = 'processing', locked_until = now() + interval '60 seconds'
  where o.id in (
    select id from outbox
    where (status in ('pending', 'retry') and next_attempt_at <= now())
       or (status = 'processing' and locked_until < now())
    order by next_attempt_at
    limit p_limit
    for update skip locked)
  returning o.*;
$$;

-- ───────────────────────── audit chain ─────────────────────────
create or replace function app.audit_chain() returns trigger language plpgsql security definer
set search_path = public, extensions as $$
declare prev record;
begin
  perform pg_advisory_xact_lock(hashtextextended('audit:' || new.campus_id::text, 0));
  select a.chain_seq, a.row_hash into prev from audit_log a where a.campus_id = new.campus_id order by a.chain_seq desc limit 1;
  new.chain_seq := coalesce(prev.chain_seq, 0) + 1;
  new.prev_hash := coalesce(prev.row_hash, extensions.digest(new.campus_id::text, 'sha256'));
  new.created_at := date_trunc('milliseconds', now());
  new.row_hash := extensions.digest(new.prev_hash || convert_to(jsonb_build_array(
      new.campus_id, new.chain_seq, new.actor_id, new.actor_role, new.action,
      new.target_type, new.target_id, new.data, new.created_at)::text, 'UTF8'), 'sha256');
  return new;
end $$;
create trigger audit_chain_bi before insert on audit_log for each row execute function app.audit_chain();

create or replace function app.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_no_update before update or delete on audit_log for each row execute function app.audit_immutable();
create trigger audit_no_truncate before truncate on audit_log execute function app.audit_immutable();

create or replace function public.write_audit(p_campus uuid, p_actor text, p_role text, p_action text,
  p_target_type text, p_target_id text, p_data jsonb)
returns bigint language sql security definer set search_path = public as $$
  insert into audit_log (campus_id, chain_seq, actor_id, actor_role, action, target_type, target_id, data, created_at, prev_hash, row_hash)
  values (p_campus, 0, p_actor, p_role, p_action, p_target_type, p_target_id, coalesce(p_data, '{}'), now(), '\x', '\x')
  returning chain_seq;
$$;

create or replace function app.verify_chain_rows(p_rows audit_log[])
returns table (ok boolean, first_bad_seq bigint, checked bigint) language sql stable
set search_path = public, extensions as $$
  with r as (
    select x.chain_seq, x.prev_hash, x.row_hash,
           lag(x.row_hash) over (order by x.chain_seq) as expected_prev,
           extensions.digest(x.prev_hash || convert_to(jsonb_build_array(x.campus_id, x.chain_seq, x.actor_id, x.actor_role,
             x.action, x.target_type, x.target_id, x.data, x.created_at)::text, 'UTF8'), 'sha256') as recomputed
    from unnest(p_rows) x)
  select coalesce(bool_and(recomputed = row_hash and (expected_prev is null or expected_prev = prev_hash)), true),
         min(chain_seq) filter (where recomputed <> row_hash or expected_prev <> prev_hash),
         count(*) from r;
$$;

create or replace function public.verify_audit_chain(p_campus uuid)
returns table (ok boolean, first_bad_seq bigint, checked bigint) language sql stable security definer
set search_path = public as $$
  select * from app.verify_chain_rows(array(select a from audit_log a where a.campus_id = p_campus order by a.chain_seq));
$$;

-- tamper demo: copy the real chain to the shadow table, edit one row there, verify the shadow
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
    from app.verify_chain_rows(array(select (s.*)::audit_log from audit_log_shadow s where s.campus_id = p_campus order by s.chain_seq)) v;
end $$;

-- ───────────────────────── hybrid retrieval ─────────────────────────
create or replace function public.hybrid_search(
  p_campus uuid,
  p_query text,
  p_embedding extensions.vector(384) default null,
  p_today date default (now() at time zone 'Asia/Kolkata')::date,
  p_visibility doc_visibility[] default array['public']::doc_visibility[],
  p_limit int default 8,
  p_include_expired boolean default false,
  p_rrf_k int default 60)
returns table (
  chunk_id uuid, document_id uuid, version_id uuid, doc_slug text, title text, office text, department_id uuid,
  topic_key text, heading text, content text, source_url text, effective_from date, effective_to date, review_due date,
  version int, supersedes_version_id uuid, in_effect boolean, score double precision, fts_rank bigint, vec_rank bigint)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_q tsquery := nullif(replace(plainto_tsquery('english', p_query)::text, '&', '|'), '')::tsquery;
  v_qs tsquery := nullif(replace(plainto_tsquery('simple', p_query)::text, '&', '|'), '')::tsquery;
begin
  return query
  with live as (
    select dv.id
    from document_versions dv join documents d on d.id = dv.document_id
    where dv.campus_id = p_campus and dv.status = 'approved' and d.visibility = any(p_visibility)
      and (
        ((dv.effective_from is null or dv.effective_from <= p_today) and (dv.effective_to is null or dv.effective_to >= p_today))
        or (p_include_expired and dv.effective_to < p_today and dv.effective_to >= p_today - 180)
      )
  ),
  fts as (
    select c.id, row_number() over (order by ts_rank_cd(c.fts, v_q) + 0.3 * ts_rank_cd(c.fts_simple, v_qs) desc) as rnk
    from chunks c
    where c.campus_id = p_campus and c.document_version_id in (select id from live)
      and (c.fts @@ v_q or c.fts_simple @@ v_qs)
    limit 40
  ),
  vec as (
    select c.id, row_number() over (order by c.embedding <=> p_embedding) as rnk
    from chunks c
    where p_embedding is not null and c.campus_id = p_campus and c.embedding is not null
      and c.embedding_model = 'gte-small' and c.document_version_id in (select id from live)
    order by c.embedding <=> p_embedding
    limit 40
  ),
  fused as (
    select coalesce(f.id, v.id) as id, f.rnk as f_rnk, v.rnk as v_rnk,
           coalesce(1.0 / (p_rrf_k + f.rnk), 0) + coalesce(1.0 / (p_rrf_k + v.rnk), 0) as s
    from fts f full outer join vec v on f.id = v.id
  )
  select c.id, d.id, dv.id, d.slug, d.title, d.office, d.owner_department_id, d.topic_key, c.heading, c.content,
         dv.source_url, dv.effective_from, dv.effective_to, dv.review_due, dv.version, dv.supersedes_version_id,
         ((dv.effective_from is null or dv.effective_from <= p_today) and (dv.effective_to is null or dv.effective_to >= p_today)),
         x.s::double precision, x.f_rnk, x.v_rnk
  from fused x
  join chunks c on c.id = x.id
  join document_versions dv on dv.id = c.document_version_id
  join documents d on d.id = dv.document_id
  order by x.s desc
  limit p_limit;
end $$;

-- ───────────────────────── RLS ─────────────────────────
do $$ declare t text;
begin
  foreach t in array array['campuses','departments','memberships','documents','document_versions','chunks','answers',
    'answer_citations','answer_cache','answer_cache_docs','feedback','ticket_counters','tickets','ticket_events','outbox',
    'audit_log','audit_log_shadow','feature_flags','provider_calls','request_events'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- public directory data
create policy campuses_read on campuses for select using (true);
create policy departments_read on departments for select using (true);
create policy memberships_own on memberships for select using (user_id = (select auth.uid()));

-- documents: public docs readable by anyone; staff docs + drafts only for campus staff
create policy documents_read on documents for select using (
  visibility = 'public' or app.has_role(campus_id, '{staff,doc_owner,campus_admin}'));
create policy dv_read on document_versions for select using (
  (status = 'approved' and exists (select 1 from documents d where d.id = document_id and
     (d.visibility = 'public' or app.has_role(d.campus_id, '{staff,doc_owner,campus_admin}'))))
  or app.has_role(campus_id, '{doc_owner,campus_admin}'));

-- tickets: requester sees own; department staff see their department; campus admin sees campus
create policy tickets_read on tickets for select using (
  requester_id = (select auth.uid())
  or department_id = any(app.my_dept_ids(campus_id))
  or app.has_role(campus_id, '{campus_admin}'));
create policy ticket_events_read on ticket_events for select using (
  exists (select 1 from tickets t where t.id = ticket_id));   -- inherits tickets RLS

-- audit: campus admins of that campus only
create policy audit_read on audit_log for select using (app.has_role(campus_id, '{campus_admin,ops_admin}'));

-- server-only tables: no policies (deny) and no privileges for browser roles
revoke all on answers, answer_citations, answer_cache, answer_cache_docs, feedback, outbox, audit_log_shadow,
  feature_flags, provider_calls, request_events, ticket_counters, chunks from anon, authenticated;
revoke insert, update, delete, truncate on audit_log from anon, authenticated, service_role;
revoke insert, update, delete on campuses, departments, memberships, documents, document_versions, tickets, ticket_events
  from anon, authenticated;

-- RPCs: server (service_role) only
revoke execute on function public.create_case, public.claim_outbox, public.write_audit, public.simulate_tamper,
  public.publish_version, public.tick_corpus_transitions, public.hybrid_search, public.verify_audit_chain from public, anon, authenticated;
grant execute on function public.create_case, public.claim_outbox, public.write_audit, public.simulate_tamper,
  public.publish_version, public.tick_corpus_transitions, public.hybrid_search, public.verify_audit_chain to service_role;
grant usage on schema app to service_role, authenticated, anon;

-- ───────────────────────── schedules ─────────────────────────
select cron.schedule('tick-corpus-transitions', '30 18 * * *', $$select public.tick_corpus_transitions()$$);
