-- Within DM: κανάλι Facebook Messenger (ίδιοι αυτοματισμοί με το Instagram).
alter table ig_threads add column if not exists channel text not null default 'ig';  -- ig | fb
