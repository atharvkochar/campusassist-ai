-- hybrid_search v2: also returns recently expired (≤180 d) and upcoming (≤60 d) approved versions, labelled by lifecycle,
-- so answers can say "this changed on …" or "new rules apply from …". Callers filter by lifecycle.
drop function if exists public.hybrid_search(uuid, text, extensions.vector, date, doc_visibility[], int, boolean, int);

create or replace function public.hybrid_search(
  p_campus uuid,
  p_query text,
  p_embedding extensions.vector(384) default null,
  p_today date default (now() at time zone 'Asia/Kolkata')::date,
  p_visibility doc_visibility[] default array['public']::doc_visibility[],
  p_limit int default 10,
  p_include_expired boolean default true,
  p_rrf_k int default 60)
returns table (
  chunk_id uuid, document_id uuid, version_id uuid, doc_slug text, title text, office text, department_id uuid,
  topic_key text, heading text, content text, source_url text, effective_from date, effective_to date, review_due date,
  version int, supersedes_version_id uuid, lifecycle text, score double precision, fts_rank bigint, vec_rank bigint,
  vec_sim double precision)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_q tsquery := nullif(replace(plainto_tsquery('english', p_query)::text, '&', '|'), '')::tsquery;
  v_qs tsquery := nullif(replace(plainto_tsquery('simple', p_query)::text, '&', '|'), '')::tsquery;
begin
  return query
  with live as (
    select dv.id,
      case
        when (dv.effective_from is null or dv.effective_from <= p_today) and (dv.effective_to is null or dv.effective_to >= p_today) then 'in_effect'
        when dv.effective_from > p_today then 'upcoming'
        else 'expired'
      end as lc
    from document_versions dv join documents d on d.id = dv.document_id
    where dv.campus_id = p_campus and dv.status = 'approved' and d.visibility = any(p_visibility)
      and (
        ((dv.effective_from is null or dv.effective_from <= p_today) and (dv.effective_to is null or dv.effective_to >= p_today))
        or (dv.effective_from > p_today and dv.effective_from <= p_today + 60)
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
    select c.id, row_number() over (order by c.embedding <=> p_embedding) as rnk, 1 - (c.embedding <=> p_embedding) as sim
    from chunks c
    where p_embedding is not null and c.campus_id = p_campus and c.embedding is not null
      and c.embedding_model = 'gte-small' and c.document_version_id in (select id from live)
    order by c.embedding <=> p_embedding
    limit 40
  ),
  fused as (
    select coalesce(f.id, v.id) as id, f.rnk as f_rnk, v.rnk as v_rnk, v.sim as v_sim,
           coalesce(1.0 / (p_rrf_k + f.rnk), 0) + coalesce(1.0 / (p_rrf_k + v.rnk), 0) as s
    from fts f full outer join vec v on f.id = v.id
  )
  select c.id, d.id, dv.id, d.slug, d.title, d.office, d.owner_department_id, d.topic_key, c.heading, c.content,
         dv.source_url, dv.effective_from, dv.effective_to, dv.review_due, dv.version, dv.supersedes_version_id,
         l.lc, x.s::double precision, x.f_rnk, x.v_rnk, x.v_sim::double precision
  from fused x
  join chunks c on c.id = x.id
  join document_versions dv on dv.id = c.document_version_id
  join documents d on d.id = dv.document_id
  join live l on l.id = dv.id
  order by x.s desc
  limit p_limit;
end $$;

revoke execute on function public.hybrid_search from public, anon, authenticated;
grant execute on function public.hybrid_search to service_role;
