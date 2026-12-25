create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('bank', 'ewallet', 'cash')),
  provider text,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, provider)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('expense', 'income')),
  -- Chart color slot. Stored so a category keeps its color whatever its rank.
  color smallint check (color between 1 and 8),
  created_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, kind, name)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  to_account_id uuid,
  category_id uuid,
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0),
  fee numeric(14, 2) not null default 0 check (fee >= 0),
  occurred_at timestamptz not null,
  description text not null default '',
  reference text,
  source text not null default 'manual' check (source in ('manual', 'email', 'notification')),
  status text not null default 'confirmed' check (status in ('confirmed', 'review')),
  review_reason text,
  duplicate_of uuid,
  created_at timestamptz not null default now(),
  -- Devices sync by asking what changed, so deletions are marked instead of removed.
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, id),
  foreign key (user_id, account_id) references public.accounts (user_id, id),
  foreign key (user_id, to_account_id) references public.accounts (user_id, id),
  foreign key (user_id, category_id) references public.categories (user_id, id)
    on delete set null (category_id),
  foreign key (user_id, duplicate_of) references public.transactions (user_id, id)
    on delete set null (duplicate_of),
  check (kind = 'transfer' or to_account_id is null),
  check (to_account_id is distinct from account_id),
  check (kind <> 'transfer' or category_id is null)
);

create index transactions_by_date on public.transactions (user_id, occurred_at desc);
create index transactions_by_change on public.transactions (user_id, updated_at, id);
create unique index transactions_by_reference
  on public.transactions (user_id, account_id, reference)
  where reference is not null;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel text not null check (channel in ('email', 'notification')),
  external_id text,
  sender text not null default '',
  subject text not null default '',
  provider text,
  amount numeric(14, 2),
  -- Bank messages are sensitive: the text is kept only until an unread one is handled.
  body text,
  received_at timestamptz not null,
  status text not null check (status in ('parsed', 'unparsed', 'resolved', 'dismissed')),
  transaction_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, external_id),
  foreign key (user_id, transaction_id) references public.transactions (user_id, id)
    on delete set null (transaction_id),
  check (status = 'unparsed' or body is null)
);

create table public.ingest_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 60),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.messages enable row level security;
alter table public.ingest_tokens enable row level security;

create policy "own accounts" on public.accounts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own categories" on public.categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own transactions" on public.transactions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own messages" on public.messages for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own ingest tokens" on public.ingest_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.accounts, public.categories, public.transactions,
  public.messages, public.ingest_tokens from anon, authenticated;
grant select, insert, update, delete on public.accounts, public.categories to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select, update (status, body, transaction_id) on public.messages to authenticated;
grant select (id, user_id, label, created_at, last_used_at), delete
  on public.ingest_tokens to authenticated;

create function public.create_default_records() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (user_id, name, kind, provider) values
    (new.id, 'BCA', 'bank', 'bca'),
    (new.id, 'BRI', 'bank', 'bri'),
    (new.id, 'Bank Jago', 'bank', 'jago'),
    (new.id, 'GoPay', 'ewallet', 'gopay'),
    (new.id, 'ShopeePay', 'ewallet', 'shopeepay'),
    (new.id, 'Cash', 'cash', null);

  insert into public.categories (user_id, name, kind, color) values
    (new.id, 'Food & drinks', 'expense', 1),
    (new.id, 'Groceries', 'expense', 2),
    (new.id, 'Transport', 'expense', 3),
    (new.id, 'Shopping', 'expense', 4),
    (new.id, 'Bills', 'expense', 5),
    (new.id, 'Health & fitness', 'expense', 6),
    (new.id, 'Entertainment', 'expense', 7),
    (new.id, 'Giving', 'expense', 8),
    (new.id, 'Other', 'expense', null),
    (new.id, 'Salary', 'income', null),
    (new.id, 'Other income', 'income', null);
  return new;
end;
$$;

create trigger create_default_records after insert on auth.users
  for each row execute function public.create_default_records();

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before insert or update on public.transactions
  for each row execute function public.set_updated_at();

create function public.create_ingest_token(p_label text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  insert into public.ingest_tokens (user_id, label, token_hash)
  values (auth.uid(), p_label, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  return v_token;
end;
$$;

create function public.ingest_message(p_token text, p_message jsonb, p_transaction jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_message uuid;
  v_account uuid;
  v_category uuid;
  v_duplicate uuid;
  v_transaction uuid;
  v_review_reason text := p_transaction ->> 'review';
  v_amount numeric := (p_transaction ->> 'amount')::numeric;
  v_fee numeric := coalesce((p_transaction ->> 'fee')::numeric, 0);
  v_occurred_at timestamptz := (p_transaction ->> 'occurredAt')::timestamptz;
  v_reference text := p_transaction ->> 'reference';
  v_is_parsed boolean := coalesce(jsonb_typeof(p_transaction), 'null') = 'object';
  v_channel text := p_message ->> 'channel';
  v_received_at timestamptz := coalesce((p_message ->> 'receivedAt')::timestamptz, now());
  v_pairing_window constant interval := '10 minutes';
begin
  update public.ingest_tokens set last_used_at = now()
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  returning user_id into v_user;

  if v_user is null then
    raise exception 'Invalid ingest token' using errcode = '28000';
  end if;

  -- An email and its notification can arrive together; handle them one after the other.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  insert into public.messages
    (user_id, channel, external_id, sender, subject, provider, amount, body, received_at, status)
  values (
    v_user,
    v_channel,
    p_message ->> 'externalId',
    coalesce(p_message ->> 'sender', ''),
    coalesce(p_message ->> 'subject', ''),
    p_message ->> 'provider',
    (p_message ->> 'amount')::numeric,
    case when v_is_parsed then null else p_message ->> 'body' end,
    v_received_at,
    case when v_is_parsed then 'parsed' else 'unparsed' end
  )
  on conflict (user_id, external_id) do nothing
  returning id into v_message;

  if v_message is null then
    return 'duplicate';
  end if;

  if not v_is_parsed then
    -- Each payment pairs with one message per channel, so repeated equal payments all count.
    select t.id into v_transaction
    from public.transactions t
    join public.accounts a on a.id = t.account_id
    where t.user_id = v_user
      and t.deleted_at is null
      and t.source <> v_channel
      and a.provider = p_message ->> 'provider'
      and (p_message ->> 'amount')::numeric in (t.amount, t.amount + t.fee)
      and t.occurred_at between v_received_at - v_pairing_window
                            and v_received_at + v_pairing_window
      and not exists (
        select 1 from public.messages m
        where m.transaction_id = t.id and m.channel = v_channel
      )
    order by abs(extract(epoch from t.occurred_at - v_received_at))
    limit 1;

    if v_transaction is null then
      return 'unparsed';
    end if;

    update public.messages set status = 'parsed', body = null, transaction_id = v_transaction
    where id = v_message;
    return 'duplicate';
  end if;

  insert into public.accounts (user_id, name, kind, provider)
  values (v_user, upper(p_transaction ->> 'provider'), 'bank', p_transaction ->> 'provider')
  on conflict (user_id, provider) do update set provider = excluded.provider
  returning id into v_account;

  select id into v_transaction from public.transactions
  where user_id = v_user and account_id = v_account and reference = v_reference;

  if v_transaction is not null then
    update public.messages set transaction_id = v_transaction where id = v_message;
    return 'duplicate';
  end if;

  -- Two different references from the same bank are two real payments.
  select id into v_duplicate from public.transactions
  where user_id = v_user
    and deleted_at is null
    and amount + fee = v_amount + v_fee
    and occurred_at between v_occurred_at - interval '30 minutes'
                        and v_occurred_at + interval '30 minutes'
    and not (account_id = v_account and reference is not null and v_reference is not null)
  order by abs(extract(epoch from occurred_at - v_occurred_at))
  limit 1;

  if v_duplicate is not null then
    v_review_reason := 'Possible duplicate: same amount at about the same time';
  end if;

  if p_transaction ->> 'kind' <> 'transfer' then
    select category_id into v_category from public.transactions
    where user_id = v_user
      and kind = p_transaction ->> 'kind'
      and description = p_transaction ->> 'description'
      and status = 'confirmed'
      and category_id is not null
    order by occurred_at desc
    limit 1;
  end if;

  insert into public.transactions
    (user_id, account_id, category_id, kind, amount, fee, occurred_at, description,
     reference, source, status, review_reason, duplicate_of)
  values (
    v_user, v_account, v_category, p_transaction ->> 'kind', v_amount, v_fee, v_occurred_at,
    coalesce(p_transaction ->> 'description', ''), v_reference, p_message ->> 'channel',
    case when v_review_reason is null then 'confirmed' else 'review' end,
    v_review_reason, v_duplicate
  )
  returning id into v_transaction;

  update public.messages set transaction_id = v_transaction where id = v_message;

  update public.messages set status = 'parsed', body = null, transaction_id = v_transaction
  where id = (
    select id from public.messages
    where user_id = v_user
      and status = 'unparsed'
      and channel <> v_channel
      and provider = p_transaction ->> 'provider'
      and amount in (v_amount, v_amount + v_fee)
      and received_at between v_occurred_at - v_pairing_window and v_occurred_at + v_pairing_window
    order by abs(extract(epoch from received_at - v_occurred_at))
    limit 1
  );
  return case when v_review_reason is null then 'created' else 'review' end;
end;
$$;

revoke execute on function public.create_default_records() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.create_ingest_token(text) from public, anon;
revoke execute on function public.ingest_message(text, jsonb, jsonb) from public, authenticated;
grant execute on function public.create_ingest_token(text) to authenticated;
grant execute on function public.ingest_message(text, jsonb, jsonb) to anon;
