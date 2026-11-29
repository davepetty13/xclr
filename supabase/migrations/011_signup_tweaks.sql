-- Xclr — Migration 011: sign-up tweaks from friends' feedback (v3.13).
--   profiles.goals     — every goal the user picked (text[]). primary_goal stays
--                        the MAIN goal and alone drives calories/targets.
--   profiles.equipment — what the user can train with (text[], pick several).
--                        equipment_access (single, legacy) is kept and the app
--                        keeps it in step: commercial_gym if ticked, else
--                        home_basic if any gear, else bodyweight_only.
-- New sports values (home_workout, physical_work, on_feet) live in the existing
-- profiles.sports array, and the new preferred_time values (early_morning,
-- afternoon, late_night) in the existing text column. Migrations 001–010 put
-- no CHECK constraint on primary_goal, sports, preferred_time or
-- equipment_access, so nothing there needs changing.
-- Safe to re-run.

-- ============================================================
-- profiles.goals
-- ============================================================
-- Added without a default first, so the backfill below sees existing rows as null.
alter table profiles add column if not exists goals text[];

-- Backfill: just the main goal (unknown values fall back to general_health).
update profiles
set goals = array[
  case
    when primary_goal in ('lose_fat', 'build_muscle', 'maintain', 'endurance', 'general_health') then primary_goal
    else 'general_health'
  end
]::text[]
where goals is null or cardinality(goals) = 0;

alter table profiles alter column goals set default array['general_health']::text[];

alter table profiles drop constraint if exists profiles_goals_allowed;
alter table profiles add constraint profiles_goals_allowed check (
  goals is null
  or (
    cardinality(goals) between 1 and 5
    and goals <@ array['lose_fat', 'build_muscle', 'maintain', 'endurance', 'general_health']::text[]
  )
);

-- ============================================================
-- profiles.equipment
-- ============================================================
alter table profiles add column if not exists equipment text[];

-- Backfill from the single legacy value.
update profiles
set equipment = case equipment_access
  when 'home_basic' then array['dumbbells', 'resistance_bands']::text[]
  when 'bodyweight_only' then array['bodyweight_only']::text[]
  else array['commercial_gym']::text[]
end
where equipment is null or cardinality(equipment) = 0;

alter table profiles alter column equipment set default array['commercial_gym']::text[];

alter table profiles drop constraint if exists profiles_equipment_allowed;
alter table profiles add constraint profiles_equipment_allowed check (
  equipment is null
  or (
    cardinality(equipment) between 1 and 10
    and equipment <@ array[
      'commercial_gym', 'kettlebell', 'dumbbells', 'resistance_bands', 'pullup_bar',
      'bench', 'barbell', 'bodyweight_only', 'cardio_machine', 'outdoor_space'
    ]::text[]
  )
);
