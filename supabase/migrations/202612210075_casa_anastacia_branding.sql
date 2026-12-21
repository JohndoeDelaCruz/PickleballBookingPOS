begin;

alter table public.venue_settings alter column name set default 'Casa Anastacia';

update public.venue_settings
set name = 'Casa Anastacia'
where id = true and name is distinct from 'Casa Anastacia';

commit;
