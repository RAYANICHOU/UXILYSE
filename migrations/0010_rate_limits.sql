create table if not exists rate_limits (
  scope text not null,
  client text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (scope, client, window_start)
);

create index if not exists rate_limits_window_start_idx on rate_limits (window_start);
