-- =========================================================
-- D&S Cerimonial — banco de dados (Supabase / PostgreSQL)
-- Cole tudo isto no Supabase: SQL Editor > New query > Run
-- =========================================================

-- Textos editáveis do site (chave → texto)
create table if not exists site_texts (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

-- Tipos de evento / serviços (lista com ícone)
create table if not exists services (
  id bigint generated always as identity primary key,
  icon text not null default 'coracao',      -- coroa | aliancas | bolo | tacas | coracao
  title text not null,
  description text not null default '',
  sort int not null default 0
);

-- Eventos realizados (cada um vira um álbum na galeria)
create table if not exists events (
  id bigint generated always as identity primary key,
  type text not null,                        -- 15 anos | Casamento | Aniversário | Confraternização | Outro
  name text not null,                        -- ex.: 15 anos da Júlia
  date_label text not null default '',       -- ex.: março de 2026
  place text not null default '',
  description text not null default '',
  cover_url text,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);

-- Fotos e vídeos de cada evento
create table if not exists media (
  id bigint generated always as identity primary key,
  event_id bigint not null references events(id) on delete cascade,
  kind text not null check (kind in ('foto', 'video')),
  url text not null,
  path text not null,                        -- caminho no Storage (para apagar o arquivo)
  size text not null default 'media',        -- pequena | media | grande | destaque
  zoom int not null default 100,             -- 100 a 200 (%)
  pos_x int not null default 50,             -- ponto de foco (0 a 100 %)
  pos_y int not null default 50,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- Opiniões sobre os eventos (contratantes e convidados)
create table if not exists opinions (
  id bigint generated always as identity primary key,
  event_id bigint references events(id) on delete cascade,
  author text not null,
  role text not null check (role in ('contratante', 'convidado')),
  text text not null,
  stars int not null default 5 check (stars between 1 and 5),
  created_at timestamptz not null default now()
);

-- Parceiros
create table if not exists partners (
  id bigint generated always as identity primary key,
  name text not null,
  description text not null default '',
  instagram text not null default '',
  logo_url text,
  sort int not null default 0
);

-- ---------------------------------------------------------
-- Segurança: qualquer pessoa LÊ, só quem está logada ESCREVE
-- ---------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['site_texts','services','events','media','opinions','partners'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "leitura publica" on %I', t);
    execute format('drop policy if exists "escrita admin" on %I', t);
    execute format('create policy "leitura publica" on %I for select using (true)', t);
    execute format('create policy "escrita admin" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Eventos escondidos não aparecem para o público
drop policy if exists "leitura publica" on events;
create policy "leitura publica" on events for select using (visible or auth.role() = 'authenticated');

-- ---------------------------------------------------------
-- Pasta de arquivos (fotos e vídeos)
-- ---------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('midia', 'midia', true)
on conflict (id) do nothing;

drop policy if exists "midia leitura" on storage.objects;
drop policy if exists "midia envio" on storage.objects;
drop policy if exists "midia alteracao" on storage.objects;
drop policy if exists "midia exclusao" on storage.objects;
create policy "midia leitura" on storage.objects for select using (bucket_id = 'midia');
create policy "midia envio" on storage.objects for insert to authenticated with check (bucket_id = 'midia');
create policy "midia alteracao" on storage.objects for update to authenticated using (bucket_id = 'midia');
create policy "midia exclusao" on storage.objects for delete to authenticated using (bucket_id = 'midia');

-- ---------------------------------------------------------
-- Conteúdo inicial
-- ---------------------------------------------------------
insert into services (icon, title, description, sort) values
  ('coroa',    'Festa de 15 anos',       'Entrada da debutante, homenagens, valsa e cronograma do começo ao fim.', 1),
  ('aliancas', 'Casamentos',             'Cerimônia, cortejo, recepção e apoio aos noivos e às famílias.', 2),
  ('bolo',     'Aniversários',           'Festas de todas as idades, com logística e coordenação das atrações.', 3),
  ('tacas',    'Confraternizações',      'Encontros de empresas, turmas e amigos, organizados sem estresse.', 4),
  ('coracao',  'Celebrações em família', 'Batizados, bodas, chás e outros momentos especiais da sua família.', 5)
on conflict do nothing;

insert into partners (name, description, instagram, sort) values
  ('DSV Tour Viagens', 'Viagens de lua de mel e pacotes comemorativos.', 'dsvtour.viagens', 1),
  ('AKC Fest', 'Parceira em festas e eventos.', 'akcfest', 2)
on conflict do nothing;
