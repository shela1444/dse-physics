-- Add Energy and Motion aggregates to the account-synced student progress view.

drop view if exists public.concept_check_student_progress;

create view public.concept_check_student_progress
with (security_invoker = true) as
select
    m.class_id,
    c.name as class_name,
    c.code as class_code,
    m.user_id,
    p.display_name,
    m.username,
    count(a.id)::integer as total_attempts,
    count(a.id) filter (where a.topic = 'kinematics')::integer as kinematics_attempts,
    max(a.score) filter (where a.topic = 'kinematics') as kinematics_best,
    (array_agg(a.score order by a.completed_at desc) filter (where a.topic = 'kinematics'))[1] as kinematics_latest,
    max(a.completed_at) filter (where a.topic = 'kinematics') as kinematics_last_at,
    count(a.id) filter (where a.topic = 'force')::integer as force_attempts,
    max(a.score) filter (where a.topic = 'force') as force_best,
    (array_agg(a.score order by a.completed_at desc) filter (where a.topic = 'force'))[1] as force_latest,
    max(a.completed_at) filter (where a.topic = 'force') as force_last_at,
    count(a.id) filter (where a.topic = 'energy')::integer as energy_attempts,
    max(a.score) filter (where a.topic = 'energy') as energy_best,
    (array_agg(a.score order by a.completed_at desc) filter (where a.topic = 'energy'))[1] as energy_latest,
    max(a.completed_at) filter (where a.topic = 'energy') as energy_last_at,
    max(a.completed_at) as last_attempt_at
from public.concept_check_memberships m
join public.concept_check_classes c
    on c.id = m.class_id
join public.concept_check_profiles p
    on p.id = m.user_id
left join public.concept_check_attempts a
    on a.class_id = m.class_id
   and a.user_id = m.user_id
where m.role = 'student'
group by
    m.class_id,
    c.name,
    c.code,
    m.user_id,
    p.display_name,
    m.username;

revoke all on public.concept_check_student_progress from anon;
grant select on public.concept_check_student_progress to authenticated;
