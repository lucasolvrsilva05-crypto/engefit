-- MY FINANCE · banco de dados do casal
-- Rode UMA vez no SQL Editor do Supabase (pode rodar de novo sem problema).
-- Não mexe em nada do ENGEFIT: todas as tabelas começam com mf_.
--
-- Como funciona:
--  • Cada pessoa tem login próprio (@usuário e senha, igual ao ENGEFIT).
--  • Uma "casa" reúne os dois: tudo que está numa casa é visto e editado pelos dois.
--  • O app é PRIVADO: só dá para criar UMA casa no banco inteiro. Quem criar a conta sem
--    convite não vê nada e não consegue criar casa nenhuma.
--  • Nada de número de conta, agência ou cartão é guardado. Só nomes, valores e datas.

-- ───────────── helpers ─────────────
create or replace function public.mf_norm(t text) returns text
language sql immutable as $$
  select lower(translate(coalesce(t,''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'));
$$;

-- chave curta de uma descrição: "COMPRA NO DEBITO - SUPERMERCADO FESTVAL 123" -> "supermercado festval"
create or replace function public.mf_chave(t text) returns text
language plpgsql immutable as $$
declare
  r text[] := '{}'; x text;
  ger text[] := array['compra','debito','credito','pix','transferencia','enviada','recebida','pelo','pagamento',
    'de','da','do','das','dos','em','no','na','cartao','fatura','com','para','via','ted','doc','boleto','pag','pgto','ltda','sa','me'];
begin
  t := regexp_replace(public.mf_norm(t), '[^a-z ]', ' ', 'g');
  foreach x in array string_to_array(t, ' ') loop
    if length(x) >= 3 and not (x = any(ger)) then
      r := r || x;
      exit when array_length(r, 1) >= 2;
    end if;
  end loop;
  return array_to_string(r, ' ');
end $$;

-- ───────────── casa e membros ─────────────
create table if not exists public.mf_casa (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Nossa casa',
  convite text unique,
  criada_em timestamptz not null default now()
);
create table if not exists public.mf_membro (
  user_id uuid primary key references auth.users(id) on delete cascade,
  casa_id uuid not null references public.mf_casa(id) on delete cascade,
  nome text not null,
  criado_em timestamptz not null default now()
);
create index if not exists mf_membro_casa on public.mf_membro(casa_id);

create or replace function public.mf_minha_casa() returns uuid
language sql stable security definer set search_path = public as $$
  select casa_id from public.mf_membro where user_id = auth.uid();
$$;

-- ───────────── tabelas ─────────────
create table if not exists public.mf_conta (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  nome text not null,
  tipo text not null default 'corrente' check (tipo in ('corrente','poupanca','carteira','investimento','cartao')),
  banco text,
  saldo_inicial numeric(14,2) not null default 0,
  limite numeric(14,2),
  dia_fechamento int check (dia_fechamento between 1 and 31),
  dia_vencimento int check (dia_vencimento between 1 and 31),
  dono uuid references auth.users(id) on delete set null,
  arquivada boolean not null default false,
  criada_em timestamptz not null default now()
);

create table if not exists public.mf_categoria (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  nome text not null,
  tipo text not null check (tipo in ('despesa','receita','item')),
  icone text not null default '•',
  cor text not null default '#8892a6',
  fora_do_orcamento boolean not null default false,   -- transferências e pagamento de fatura não entram nos totais
  arquivada boolean not null default false,
  unique (casa_id, tipo, nome)
);

create table if not exists public.mf_nota (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  chave text not null check (chave ~ '^[0-9]{44}$'),
  uf text,
  status text not null default 'ok' check (status in ('ok','pendente')),
  estabelecimento text,
  cnpj text,
  emitida_em timestamptz,
  total numeric(14,2),
  desconto numeric(14,2) not null default 0,
  pagamento text,
  url text,
  lancamento_id uuid,
  criada_por uuid default auth.uid() references auth.users(id) on delete set null,
  criada_em timestamptz not null default now(),
  unique (casa_id, chave)
);

create table if not exists public.mf_lancamento (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  conta_id uuid not null references public.mf_conta(id) on delete cascade,
  conta_destino_id uuid references public.mf_conta(id) on delete cascade,
  tipo text not null check (tipo in ('despesa','receita','transferencia')),
  valor numeric(14,2) not null check (valor > 0),
  data date not null,
  descricao text not null default '',
  categoria_id uuid references public.mf_categoria(id) on delete set null,
  pago_por uuid default auth.uid() references auth.users(id) on delete set null,
  status text not null default 'confirmado' check (status in ('previsto','confirmado')),
  origem text not null default 'manual' check (origem in ('manual','extrato','nota','recorrente','parcela')),
  externo_id text,
  nota_id uuid references public.mf_nota(id) on delete set null,
  recorrente_id uuid,
  parcela_grupo uuid,
  parcela_n int,
  parcela_total int,
  obs text,
  criado_por uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  check (tipo <> 'transferencia' or (conta_destino_id is not null and conta_destino_id <> conta_id)),
  unique (conta_id, externo_id)
);
create index if not exists mf_lanc_casa_data on public.mf_lancamento(casa_id, data desc);
create index if not exists mf_lanc_conta on public.mf_lancamento(conta_id, data);
create index if not exists mf_lanc_cat on public.mf_lancamento(categoria_id);
create index if not exists mf_lanc_nota on public.mf_lancamento(nota_id);

alter table public.mf_nota drop constraint if exists mf_nota_lanc_fk;
alter table public.mf_nota add constraint mf_nota_lanc_fk
  foreign key (lancamento_id) references public.mf_lancamento(id) on delete set null;

create table if not exists public.mf_nota_item (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  nota_id uuid not null references public.mf_nota(id) on delete cascade,
  ordem int not null default 0,
  descricao text not null,
  codigo text,
  qtd numeric(14,4) not null default 1,
  un text,
  valor_unit numeric(14,4),
  valor_total numeric(14,2) not null,
  categoria_id uuid references public.mf_categoria(id) on delete set null
);
create index if not exists mf_item_nota on public.mf_nota_item(nota_id);
create index if not exists mf_item_desc on public.mf_nota_item(casa_id, descricao);

-- "se a descrição começa uma palavra assim, a categoria é tal": o app aprende sozinho quando você categoriza
create table if not exists public.mf_regra (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  padrao text not null,
  categoria_id uuid not null references public.mf_categoria(id) on delete cascade,
  criada_em timestamptz not null default now(),
  unique (casa_id, padrao)
);

create table if not exists public.mf_recorrente (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  descricao text not null,
  tipo text not null default 'despesa' check (tipo in ('despesa','receita')),
  valor numeric(14,2) not null check (valor > 0),
  conta_id uuid not null references public.mf_conta(id) on delete cascade,
  categoria_id uuid references public.mf_categoria(id) on delete set null,
  frequencia text not null default 'mensal' check (frequencia in ('mensal','semanal')),
  dia int not null default 1 check (dia between 1 and 31),    -- dia do mês (mensal) ou 0-6 (semanal, 0 = domingo)
  proxima date not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.mf_lancamento drop constraint if exists mf_lanc_rec_fk;
alter table public.mf_lancamento add constraint mf_lanc_rec_fk
  foreign key (recorrente_id) references public.mf_recorrente(id) on delete set null;
create unique index if not exists mf_lanc_rec_data on public.mf_lancamento(recorrente_id, data) where recorrente_id is not null;

create table if not exists public.mf_orcamento (
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  categoria_id uuid not null references public.mf_categoria(id) on delete cascade,
  limite numeric(14,2) not null check (limite >= 0),
  primary key (casa_id, categoria_id)
);

create table if not exists public.mf_meta (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  nome text not null,
  alvo numeric(14,2) not null check (alvo > 0),
  prazo date,
  concluida boolean not null default false,
  criada_em timestamptz not null default now()
);
create table if not exists public.mf_meta_aporte (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  meta_id uuid not null references public.mf_meta(id) on delete cascade,
  valor numeric(14,2) not null check (valor <> 0),
  data date not null default current_date,
  por uuid default auth.uid() references auth.users(id) on delete set null
);

create table if not exists public.mf_importacao (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null default public.mf_minha_casa() references public.mf_casa(id) on delete cascade,
  conta_id uuid references public.mf_conta(id) on delete set null,
  arquivo text,
  formato text,
  periodo_ini date,
  periodo_fim date,
  novos int not null default 0,
  duplicados int not null default 0,
  conciliados int not null default 0,
  por uuid default auth.uid() references auth.users(id) on delete set null,
  criada_em timestamptz not null default now()
);

-- Confere que conta, categoria e nota de um lançamento são da mesma casa dele.
create or replace function public.mf_lanc_checa() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.mf_conta where id = new.conta_id and casa_id = new.casa_id) then
    raise exception 'MY FINANCE: conta inválida';
  end if;
  if new.conta_destino_id is not null and not exists
     (select 1 from public.mf_conta where id = new.conta_destino_id and casa_id = new.casa_id) then
    raise exception 'MY FINANCE: conta de destino inválida';
  end if;
  if new.categoria_id is not null and not exists
     (select 1 from public.mf_categoria where id = new.categoria_id and casa_id = new.casa_id) then
    raise exception 'MY FINANCE: categoria inválida';
  end if;
  if new.nota_id is not null and not exists
     (select 1 from public.mf_nota where id = new.nota_id and casa_id = new.casa_id) then
    raise exception 'MY FINANCE: nota inválida';
  end if;
  return new;
end $$;
drop trigger if exists mf_lanc_checa on public.mf_lancamento;
create trigger mf_lanc_checa before insert or update on public.mf_lancamento
  for each row execute function public.mf_lanc_checa();

-- Saldo de cada conta (cartão aparece negativo: é o que está devendo).
create or replace view public.mf_conta_saldo with (security_invoker = true) as
select c.id as conta_id,
  c.saldo_inicial
  + coalesce((select sum(case l.tipo when 'receita' then l.valor else -l.valor end)
              from public.mf_lancamento l where l.conta_id = c.id and l.status = 'confirmado'), 0)
  + coalesce((select sum(l.valor) from public.mf_lancamento l
              where l.conta_destino_id = c.id and l.tipo = 'transferencia' and l.status = 'confirmado'), 0) as saldo
from public.mf_conta c;

-- ───────────── segurança (RLS) ─────────────
do $$
declare t text;
begin
  foreach t in array array['mf_conta','mf_categoria','mf_nota','mf_lancamento','mf_nota_item','mf_regra',
                           'mf_recorrente','mf_orcamento','mf_meta','mf_meta_aporte','mf_importacao'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "casa" on public.%I', t);
    execute format('create policy "casa" on public.%I for all to authenticated
                    using (casa_id = public.mf_minha_casa()) with check (casa_id = public.mf_minha_casa())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

alter table public.mf_casa enable row level security;
drop policy if exists "ver a minha casa" on public.mf_casa;
create policy "ver a minha casa" on public.mf_casa for select to authenticated using (id = public.mf_minha_casa());
drop policy if exists "renomear a minha casa" on public.mf_casa;
create policy "renomear a minha casa" on public.mf_casa for update to authenticated
  using (id = public.mf_minha_casa()) with check (id = public.mf_minha_casa());
grant select on public.mf_casa to authenticated;
grant update (nome) on public.mf_casa to authenticated;

alter table public.mf_membro enable row level security;
drop policy if exists "ver quem é da casa" on public.mf_membro;
create policy "ver quem é da casa" on public.mf_membro for select to authenticated using (casa_id = public.mf_minha_casa());
drop policy if exists "mudar o meu nome" on public.mf_membro;
create policy "mudar o meu nome" on public.mf_membro for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select on public.mf_membro to authenticated;
grant update (nome) on public.mf_membro to authenticated;
grant select on public.mf_conta_saldo to authenticated;

-- ───────────── categorias iniciais ─────────────
create or replace function public.mf_semear(p_casa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.mf_categoria (casa_id, nome, tipo, icone, cor, fora_do_orcamento) values
    (p_casa,'Mercado','despesa','🛒','#2f9e6b',false),
    (p_casa,'Restaurantes e delivery','despesa','🍽️','#e5794a',false),
    (p_casa,'Moradia','despesa','🏠','#5b7fd6',false),
    (p_casa,'Contas (luz, água, internet)','despesa','💡','#d6a73a',false),
    (p_casa,'Transporte','despesa','🚌','#4aa3c7',false),
    (p_casa,'Combustível','despesa','⛽','#8b6bd6',false),
    (p_casa,'Saúde','despesa','💊','#d65b7a',false),
    (p_casa,'Educação','despesa','📚','#3f8f9a',false),
    (p_casa,'Lazer','despesa','🎬','#c05bd6',false),
    (p_casa,'Roupas e beleza','despesa','👗','#d6709b',false),
    (p_casa,'Casa e utilidades','despesa','🛋️','#a57a4a',false),
    (p_casa,'Pets','despesa','🐾','#7a9a3f',false),
    (p_casa,'Assinaturas','despesa','📺','#6b7bd6',false),
    (p_casa,'Impostos e taxas','despesa','🧾','#8a8f99',false),
    (p_casa,'Presentes e doações','despesa','🎁','#d68a5b',false),
    (p_casa,'Outros','despesa','•','#8892a6',false),
    (p_casa,'Pagamento de fatura','despesa','💳','#8892a6',true),
    (p_casa,'Transferência entre contas','despesa','🔁','#8892a6',true),
    (p_casa,'Salário','receita','💼','#2f9e6b',false),
    (p_casa,'Rendimentos','receita','📈','#3f8f9a',false),
    (p_casa,'Reembolsos','receita','↩️','#5b7fd6',false),
    (p_casa,'Outras receitas','receita','•','#8892a6',false),
    (p_casa,'Hortifruti','item','🥬','#2f9e6b',false),
    (p_casa,'Carnes e peixes','item','🥩','#d65b5b',false),
    (p_casa,'Laticínios e frios','item','🧀','#d6a73a',false),
    (p_casa,'Padaria','item','🥖','#c58a4a',false),
    (p_casa,'Bebidas','item','🥤','#4aa3c7',false),
    (p_casa,'Mercearia','item','🍚','#a57a4a',false),
    (p_casa,'Congelados','item','🧊','#5b7fd6',false),
    (p_casa,'Limpeza','item','🧽','#3f8f9a',false),
    (p_casa,'Higiene e beleza','item','🧴','#d670a0',false),
    (p_casa,'Outros itens','item','•','#8892a6',false)
  on conflict do nothing;

  insert into public.mf_regra (casa_id, padrao, categoria_id)
  select p_casa, x.padrao, c.id
  from (values ('pagamento da fatura','Pagamento de fatura'),('pagamento de fatura','Pagamento de fatura'),
               ('supermercado','Mercado'),('hipermercado','Mercado'),('atacadista','Mercado'),('atacarejo','Mercado'),
               ('posto','Combustível'),('uber','Transporte'),
               ('netflix','Assinaturas'),('spotify','Assinaturas'),('amazon prime','Assinaturas'),
               ('ifood','Restaurantes e delivery'),('farmacia','Saúde'),('drogaria','Saúde'),
               ('copel','Contas (luz, água, internet)'),('sanepar','Contas (luz, água, internet)')
       ) as x(padrao, nome)
  join public.mf_categoria c on c.casa_id = p_casa and c.nome = x.nome and c.tipo = 'despesa'
  on conflict do nothing;
end $$;
revoke all on function public.mf_semear(uuid) from public;

-- ───────────── criar e entrar na casa ─────────────
create or replace function public.mf_codigo() returns text
language plpgsql volatile as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text := ''; i int;
begin
  for i in 1..10 loop r := r || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
  return r;
end $$;

create or replace function public.mf_criar_casa(p_nome_casa text, p_meu_nome text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid; cod text := public.mf_codigo();
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'erro', 'login'); end if;
  if exists (select 1 from public.mf_membro where user_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'erro', 'ja_tem_casa');
  end if;
  if exists (select 1 from public.mf_casa) then
    return jsonb_build_object('ok', false, 'erro', 'privado');
  end if;
  if length(trim(coalesce(p_meu_nome, ''))) < 1 then
    return jsonb_build_object('ok', false, 'erro', 'nome');
  end if;
  insert into public.mf_casa (nome, convite)
  values (left(coalesce(nullif(trim(p_nome_casa), ''), 'Nossa casa'), 60), cod) returning id into cid;
  insert into public.mf_membro (user_id, casa_id, nome) values (auth.uid(), cid, left(trim(p_meu_nome), 40));
  perform public.mf_semear(cid);
  insert into public.mf_conta (casa_id, nome, tipo, dono) values (cid, 'Carteira', 'carteira', auth.uid());
  return jsonb_build_object('ok', true, 'convite', cod);
end $$;

create or replace function public.mf_entrar_casa(p_codigo text, p_meu_nome text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'erro', 'login'); end if;
  if exists (select 1 from public.mf_membro where user_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'erro', 'ja_tem_casa');
  end if;
  if length(trim(coalesce(p_meu_nome, ''))) < 1 then
    return jsonb_build_object('ok', false, 'erro', 'nome');
  end if;
  select id into cid from public.mf_casa where convite = upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  if cid is null then return jsonb_build_object('ok', false, 'erro', 'codigo'); end if;
  if (select count(*) from public.mf_membro where casa_id = cid) >= 2 then
    return jsonb_build_object('ok', false, 'erro', 'cheia');
  end if;
  insert into public.mf_membro (user_id, casa_id, nome) values (auth.uid(), cid, left(trim(p_meu_nome), 40));
  update public.mf_casa set convite = null where id = cid;   -- o convite vale uma vez só
  return jsonb_build_object('ok', true);
end $$;

-- gera outro convite (só enquanto a casa tiver uma pessoa)
create or replace function public.mf_novo_convite() returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid uuid := public.mf_minha_casa(); cod text := public.mf_codigo();
begin
  if cid is null then return jsonb_build_object('ok', false, 'erro', 'sem_casa'); end if;
  if (select count(*) from public.mf_membro where casa_id = cid) >= 2 then
    return jsonb_build_object('ok', false, 'erro', 'cheia');
  end if;
  update public.mf_casa set convite = cod where id = cid;
  return jsonb_build_object('ok', true, 'convite', cod);
end $$;

-- ───────────── categoria que o app aprende ─────────────
-- Muda a categoria de um lançamento, guarda a regra e (se pedir) aplica nos parecidos sem categoria.
create or replace function public.mf_categorizar(p_lanc uuid, p_cat uuid, p_similares boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cs uuid := public.mf_minha_casa(); d text; k text; n int := 0;
begin
  if cs is null then return jsonb_build_object('ok', false); end if;
  if not exists (select 1 from public.mf_categoria where id = p_cat and casa_id = cs) then
    return jsonb_build_object('ok', false, 'erro', 'categoria');
  end if;
  update public.mf_lancamento set categoria_id = p_cat where id = p_lanc and casa_id = cs returning descricao into d;
  if not found then return jsonb_build_object('ok', false, 'erro', 'lancamento'); end if;
  k := public.mf_chave(d);
  if length(k) >= 3 then
    insert into public.mf_regra (casa_id, padrao, categoria_id) values (cs, k, p_cat)
    on conflict (casa_id, padrao) do update set categoria_id = excluded.categoria_id;
    if p_similares then
      update public.mf_lancamento set categoria_id = p_cat
      where casa_id = cs and categoria_id is null and public.mf_norm(descricao) ~ ('\m' || k);
      get diagnostics n = row_count;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'similares', n);
end $$;

create or replace function public.mf_cat_regra(p_casa uuid, p_desc text) returns uuid
language sql stable security definer set search_path = public as $$
  select categoria_id from public.mf_regra
  where casa_id = p_casa and public.mf_norm(p_desc) ~ ('\m' || regexp_replace(padrao, '[^a-z0-9 ]', '', 'g'))
  order by length(padrao) desc limit 1;
$$;
revoke all on function public.mf_cat_regra(uuid, text) from public;

-- ───────────── importar extrato (OFX/CSV já lido no app) ─────────────
-- p_itens: [{"id":"...","data":"2026-05-02","valor":-123.45,"descricao":"..."}]  (negativo = saiu dinheiro)
-- Não duplica (mesmo id), e se você já tinha lançado igual à mão (mesmo valor, até 3 dias de diferença), junta os dois.
create or replace function public.mf_importar(p_conta uuid, p_arquivo text, p_formato text, p_itens jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cs uuid := public.mf_minha_casa(); it jsonb; v numeric; tp text; dt date; ds text; xid text; cat uuid; lid uuid;
  n_novos int := 0; n_dup int := 0; n_conc int := 0; n_cat int := 0; dmin date; dmax date;
begin
  if cs is null then return jsonb_build_object('ok', false, 'erro', 'sem_casa'); end if;
  if not exists (select 1 from public.mf_conta where id = p_conta and casa_id = cs) then
    return jsonb_build_object('ok', false, 'erro', 'conta');
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 5000 then
    return jsonb_build_object('ok', false, 'erro', 'itens');
  end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    v := (it->>'valor')::numeric;
    dt := (it->>'data')::date;
    if v is null or v = 0 or dt is null then continue; end if;
    ds := left(coalesce(it->>'descricao', ''), 200);
    xid := left(coalesce(nullif(it->>'id', ''), md5(dt::text || v::text || ds)), 120);
    tp := case when v < 0 then 'despesa' else 'receita' end;
    v := abs(v);
    dmin := least(coalesce(dmin, dt), dt); dmax := greatest(coalesce(dmax, dt), dt);

    if exists (select 1 from public.mf_lancamento where conta_id = p_conta and externo_id = xid) then
      n_dup := n_dup + 1; continue;
    end if;

    select id into lid from public.mf_lancamento
    where casa_id = cs and conta_id = p_conta and tipo = tp and valor = v and externo_id is null
      and data between dt - 3 and dt + 3
    order by abs(data - dt), criado_em limit 1;
    if lid is not null then
      update public.mf_lancamento set externo_id = xid, status = 'confirmado', data = dt where id = lid;
      n_conc := n_conc + 1;
      continue;
    end if;

    cat := case when tp = 'despesa' then public.mf_cat_regra(cs, ds) else null end;
    if cat is not null then n_cat := n_cat + 1; end if;
    insert into public.mf_lancamento (casa_id, conta_id, tipo, valor, data, descricao, categoria_id, status, origem, externo_id)
    values (cs, p_conta, tp, v, dt, ds, cat, 'confirmado', 'extrato', xid);
    n_novos := n_novos + 1;
  end loop;
  insert into public.mf_importacao (casa_id, conta_id, arquivo, formato, periodo_ini, periodo_fim, novos, duplicados, conciliados)
  values (cs, p_conta, left(p_arquivo, 120), left(p_formato, 10), dmin, dmax, n_novos, n_dup, n_conc);
  return jsonb_build_object('ok', true, 'novos', n_novos, 'duplicados', n_dup, 'conciliados', n_conc, 'categorizados', n_cat);
end $$;

-- ───────────── nota fiscal do mercado ─────────────
create or replace function public.mf_cat_item(p_desc text) returns text
language plpgsql immutable as $$
declare d text := public.mf_norm(p_desc);
begin
  if d ~ '(sabao|detergente|desinfetante|amaciante|agua sanitaria|esponja|limpa|multiuso|saco de lixo|papel toalha|cloro|lava)' then return 'Limpeza'; end if;
  if d ~ '(shampoo|condicionador|sabonete|creme dental|pasta de dente|escova|desodorante|papel higienico|absorvente|fralda|hidratante|fio dental)' then return 'Higiene e beleza'; end if;
  if d ~ '(alface|tomate|cebola|batata|banana|maca|laranja|limao|cenoura|abobora|mamao|melancia|uva|manga|abacate|pepino|pimentao|brocolis|couve|repolho|alho|cheiro verde|fruta|verdura|legume)' then return 'Hortifruti'; end if;
  if d ~ '(carne|frango|file|bife|picanha|acem|patinho|linguica|salsicha|peixe|tilapia|bacon|costela|hamburguer|coxa|peito)' then return 'Carnes e peixes'; end if;
  if d ~ '(leite|queijo|iogurte|manteiga|requeijao|presunto|mussarela|nata|creme de leite|margarina|ovo)' then return 'Laticínios e frios'; end if;
  if d ~ '(pao|bolo|biscoito|bolacha|torrada|rosca|croissant|padaria)' then return 'Padaria'; end if;
  if d ~ '(refri|coca|guarana|suco|agua|cerveja|vinho|vodka|energetico|cha |cafe|isotonico|\mh2o)' then return 'Bebidas'; end if;
  if d ~ '(sorvete|congelad|pizza|lasanha|nuggets|polpa)' then return 'Congelados'; end if;
  if d ~ '(arroz|feijao|macarrao|farinha|acucar|sal |oleo|azeite|molho|extrato|milho|ervilha|aveia|cereal|tempero|vinagre|atum|sardinha|granola|chocolate|bomboniere|barra)' then return 'Mercearia'; end if;
  return 'Outros itens';
end $$;

-- p_nota: {"chave","uf","estabelecimento","cnpj","emitida_em","total","desconto","pagamento","url"}
-- p_itens: [{"descricao","codigo","qtd","un","valor_unit","valor_total"}]
create or replace function public.mf_salvar_nota(p_nota jsonb, p_itens jsonb, p_conta uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cs uuid := public.mf_minha_casa(); nid uuid; lid uuid; it jsonb; i int := 0; ch text; tot numeric; dt date; est text;
  catm uuid; ci uuid; conc boolean := false;
begin
  if cs is null then return jsonb_build_object('ok', false, 'erro', 'sem_casa'); end if;
  if not exists (select 1 from public.mf_conta where id = p_conta and casa_id = cs) then
    return jsonb_build_object('ok', false, 'erro', 'conta');
  end if;
  ch := regexp_replace(coalesce(p_nota->>'chave', ''), '[^0-9]', '', 'g');
  if length(ch) <> 44 then return jsonb_build_object('ok', false, 'erro', 'chave'); end if;
  if exists (select 1 from public.mf_nota where casa_id = cs and chave = ch) then
    return jsonb_build_object('ok', false, 'erro', 'duplicada');
  end if;
  tot := (p_nota->>'total')::numeric;
  est := left(coalesce(nullif(p_nota->>'estabelecimento', ''), 'Mercado'), 120);
  dt := coalesce(((p_nota->>'emitida_em')::timestamptz at time zone 'America/Sao_Paulo')::date, current_date);

  insert into public.mf_nota (casa_id, chave, uf, status, estabelecimento, cnpj, emitida_em, total, desconto, pagamento, url)
  values (cs, ch, left(p_nota->>'uf', 2), 'ok', est, left(p_nota->>'cnpj', 20), (p_nota->>'emitida_em')::timestamptz,
          tot, coalesce((p_nota->>'desconto')::numeric, 0), left(p_nota->>'pagamento', 60), left(p_nota->>'url', 500))
  returning id into nid;

  for it in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) loop
    i := i + 1;
    select id into ci from public.mf_categoria
      where casa_id = cs and tipo = 'item' and nome = public.mf_cat_item(it->>'descricao');
    insert into public.mf_nota_item (casa_id, nota_id, ordem, descricao, codigo, qtd, un, valor_unit, valor_total, categoria_id)
    values (cs, nid, i, left(it->>'descricao', 160), left(it->>'codigo', 40),
            coalesce((it->>'qtd')::numeric, 1), left(it->>'un', 6), (it->>'valor_unit')::numeric,
            (it->>'valor_total')::numeric, ci);
  end loop;

  if tot is not null and tot > 0 then
    -- se o extrato já trouxe essa compra, só liga a nota nela
    select id into lid from public.mf_lancamento
    where casa_id = cs and conta_id = p_conta and tipo = 'despesa' and valor = tot and nota_id is null
      and data between dt - 3 and dt + 3
    order by abs(data - dt), criado_em limit 1;
    if lid is not null then
      update public.mf_lancamento set nota_id = nid, categoria_id = coalesce(categoria_id, (select id from public.mf_categoria where casa_id = cs and tipo = 'despesa' and nome = 'Mercado')) where id = lid;
      conc := true;
    else
      select id into catm from public.mf_categoria where casa_id = cs and tipo = 'despesa' and nome = 'Mercado';
      insert into public.mf_lancamento (casa_id, conta_id, tipo, valor, data, descricao, categoria_id, status, origem, nota_id)
      values (cs, p_conta, 'despesa', tot, dt, est, catm, 'confirmado', 'nota', nid) returning id into lid;
    end if;
    update public.mf_nota set lancamento_id = lid where id = nid;
  end if;
  return jsonb_build_object('ok', true, 'nota_id', nid, 'lancamento_id', lid, 'conciliado', conc, 'itens', i);
end $$;

-- guarda só a chave quando não deu para ler a nota (o app tenta de novo depois)
create or replace function public.mf_nota_pendente(p_chave text, p_url text, p_uf text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cs uuid := public.mf_minha_casa(); ch text := regexp_replace(coalesce(p_chave, ''), '[^0-9]', '', 'g');
begin
  if cs is null then return jsonb_build_object('ok', false, 'erro', 'sem_casa'); end if;
  if length(ch) <> 44 then return jsonb_build_object('ok', false, 'erro', 'chave'); end if;
  insert into public.mf_nota (casa_id, chave, uf, status, url) values (cs, ch, left(p_uf, 2), 'pendente', left(p_url, 500))
  on conflict (casa_id, chave) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- ───────────── parcelas e fixos ─────────────
create or replace function public.mf_parcelar(p_conta uuid, p_descricao text, p_total numeric, p_n int,
                                              p_primeira date, p_categoria uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cs uuid := public.mf_minha_casa(); g uuid := gen_random_uuid(); base numeric; resto numeric; i int; v numeric;
begin
  if cs is null then return jsonb_build_object('ok', false, 'erro', 'sem_casa'); end if;
  if p_n < 2 or p_n > 60 or p_total is null or p_total <= 0 then return jsonb_build_object('ok', false, 'erro', 'dados'); end if;
  if not exists (select 1 from public.mf_conta where id = p_conta and casa_id = cs) then
    return jsonb_build_object('ok', false, 'erro', 'conta');
  end if;
  base := trunc(p_total / p_n, 2);
  resto := p_total - base * p_n;                                  -- centavos que sobram vão na 1ª parcela
  for i in 1..p_n loop
    v := base + case when i = 1 then resto else 0 end;
    insert into public.mf_lancamento (casa_id, conta_id, tipo, valor, data, descricao, categoria_id, status, origem,
                                      parcela_grupo, parcela_n, parcela_total)
    values (cs, p_conta, 'despesa', v, (p_primeira + ((i - 1) || ' month')::interval)::date,
            left(p_descricao, 160), p_categoria,
            case when (p_primeira + ((i - 1) || ' month')::interval)::date <= current_date then 'confirmado' else 'previsto' end,
            'parcela', g, i, p_n);
  end loop;
  return jsonb_build_object('ok', true, 'grupo', g);
end $$;

-- cria os lançamentos "previstos" dos fixos (aluguel, internet, salário…) até 31 dias à frente. Pode chamar sempre.
create or replace function public.mf_gerar_recorrentes() returns int
language plpgsql security definer set search_path = public as $$
declare cs uuid := public.mf_minha_casa(); r record; d date; n int := 0; lim date := current_date + 31; ult int;
begin
  if cs is null then return 0; end if;
  for r in select * from public.mf_recorrente where casa_id = cs and ativo for update loop
    d := r.proxima;
    while d <= lim loop
      insert into public.mf_lancamento (casa_id, conta_id, tipo, valor, data, descricao, categoria_id, status, origem, recorrente_id)
      values (cs, r.conta_id, r.tipo, r.valor, d, r.descricao, r.categoria_id,
              case when d <= current_date then 'confirmado' else 'previsto' end, 'recorrente', r.id)
      on conflict do nothing;
      n := n + 1;
      if r.frequencia = 'semanal' then d := d + 7;
      else
        d := (date_trunc('month', d) + interval '1 month')::date;
        ult := extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))::int;
        d := d + (least(r.dia, ult) - 1);
      end if;
    end loop;
    update public.mf_recorrente set proxima = d where id = r.id;
  end loop;
  return n;
end $$;

-- ───────────── permissões das funções ─────────────
do $$
declare f text;
begin
  foreach f in array array[
    'mf_criar_casa(text,text)','mf_entrar_casa(text,text)','mf_novo_convite()','mf_categorizar(uuid,uuid,boolean)',
    'mf_importar(uuid,text,text,jsonb)','mf_salvar_nota(jsonb,jsonb,uuid)','mf_nota_pendente(text,text,text)',
    'mf_parcelar(uuid,text,numeric,int,date,uuid)','mf_gerar_recorrentes()','mf_minha_casa()'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Conferência: deve listar as tabelas mf_ e dizer quantas casas existem (0 agora).
select count(*) as tabelas_mf from information_schema.tables where table_schema = 'public' and table_name like 'mf\_%';
select count(*) as casas from public.mf_casa;
