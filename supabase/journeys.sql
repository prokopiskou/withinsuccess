-- Διαδρομές επισκεπτών: μία γραμμή = ένας άνθρωπος, μία μέρα, μία σελίδα.
-- visitor: hash που αλλάζει κάθε μέρα (χωρίς IP, χωρίς cookie).
-- pid: σταθερό id συσκευής, ΜΟΝΟ αν έχει αποδεχτεί cookies στατιστικών.
create table if not exists journeys (
  id bigserial primary key,
  day date not null,
  page text not null,
  visitor text not null,
  pid text,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  views int not null default 0,
  seconds int not null default 0,
  max_scroll int not null default 0,
  last_section text,
  section_no int not null default 0,
  source text not null default 'direct',
  medium text,
  campaign text,
  content text,
  device text,
  country text,
  price_at timestamptz,
  hero_at timestamptz,
  buy_at timestamptz,
  paid_at timestamptz,
  unique (day, page, visitor)
);
create index if not exists journeys_day on journeys (day);
create index if not exists journeys_pid on journeys (pid) where pid is not null;

create or replace function journey_hit(j jsonb) returns void language sql as $$
  insert into journeys as t (day, page, visitor, pid, views, seconds, max_scroll, last_section, section_no,
    source, medium, campaign, content, device, country, price_at, hero_at, buy_at, paid_at)
  values (
    (j->>'day')::date, j->>'page', j->>'visitor', j->>'pid',
    coalesce((j->>'views')::int, 0), coalesce((j->>'seconds')::int, 0), coalesce((j->>'scroll')::int, 0),
    j->>'section', coalesce((j->>'section_no')::int, 0),
    coalesce(j->>'source', 'direct'), j->>'medium', j->>'campaign', j->>'content', j->>'device', j->>'country',
    case when (j->>'price')::boolean then now() end,
    case when (j->>'hero')::boolean then now() end,
    case when (j->>'buy')::boolean then now() end,
    case when (j->>'paid')::boolean then now() end)
  on conflict (day, page, visitor) do update set
    pid = coalesce(excluded.pid, t.pid),
    last_at = now(),
    views = t.views + excluded.views,
    seconds = least(t.seconds + excluded.seconds, 86400),
    max_scroll = greatest(t.max_scroll, excluded.max_scroll),
    last_section = case when excluded.section_no > t.section_no then excluded.last_section else t.last_section end,
    section_no = greatest(t.section_no, excluded.section_no),
    price_at = coalesce(t.price_at, excluded.price_at),
    hero_at = coalesce(t.hero_at, excluded.hero_at),
    buy_at = coalesce(t.buy_at, excluded.buy_at),
    paid_at = coalesce(t.paid_at, excluded.paid_at);
$$;

alter table journeys enable row level security;
-- Χωρίς policies: μόνο ο server διαβάζει και γράφει.
revoke all on function journey_hit(jsonb) from public, anon, authenticated;
grant execute on function journey_hit(jsonb) to service_role;

notify pgrst, 'reload schema';
