-- Migration 017: plain-number patient IDs (100001, 100002, ...).
-- Run this once in the Supabase SQL Editor (after migration 016).
-- The internal UUID stays the primary key (logins, cards and records hang off it);
-- patient_no is only the friendly ID people see and search by.

alter table patients add column if not exists patient_no bigint;

-- existing patients get numbers in the order they were registered
with ordered as (
  select id, 100000 + row_number() over (order by created_at, id) as n
  from patients
  where patient_no is null
)
update patients p
set patient_no = o.n + coalesce((select max(patient_no) - 100000 from patients where patient_no is not null), 0)
from ordered o
where p.id = o.id;

-- new patients get the next number automatically
create sequence if not exists patients_patient_no_seq owned by patients.patient_no;
select setval('patients_patient_no_seq', greatest(coalesce((select max(patient_no) from patients), 100000), 100000));
alter table patients alter column patient_no set default nextval('patients_patient_no_seq');
alter table patients alter column patient_no set not null;
create unique index if not exists patients_patient_no_key on patients(patient_no);
