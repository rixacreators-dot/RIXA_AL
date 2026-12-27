create table if not exists public.task_history (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  request text not null check (char_length(request) between 1 and 5000),
  app_name text not null default 'Not selected',
  status text not null default 'Request received',
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.task_history enable row level security;

create policy "Users can read their own task history"
  on public.task_history for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own task history"
  on public.task_history for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own task history"
  on public.task_history for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own task history"
  on public.task_history for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.task_history to authenticated;
