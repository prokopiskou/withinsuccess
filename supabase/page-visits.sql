-- Μετρητής επισκέψεων χωρίς cookies για τις σελίδες 30 Μέρες και 63 Μέρες.
-- Ένας επισκέπτης = μία γραμμή ανά σελίδα ανά μέρα.
-- Δεν αποθηκεύεται IP. Μόνο ένα hash που αλλάζει κάθε μέρα και δεν αντιστρέφεται.
create table if not exists page_visits (
  id bigserial primary key,
  day date not null,
  page text not null,
  visitor text not null,
  source text not null default 'direct',
  medium text,
  campaign text,
  views int not null default 1,
  created_at timestamptz not null default now(),
  unique (day, page, visitor)
);
create index if not exists page_visits_day_page on page_visits (day, page);

-- +1 προβολή αν ο ίδιος επισκέπτης ξαναφορτώσει τη σελίδα την ίδια μέρα
create or replace function page_visit_hit(p_day date, p_page text, p_visitor text, p_source text, p_medium text, p_campaign text)
returns void language sql as $$
  insert into page_visits (day, page, visitor, source, medium, campaign)
  values (p_day, p_page, p_visitor, p_source, p_medium, p_campaign)
  on conflict (day, page, visitor) do update set views = page_visits.views + 1;
$$;

alter table page_visits enable row level security;
-- Χωρίς policies: μόνο ο server (service key) γράφει και διαβάζει.
