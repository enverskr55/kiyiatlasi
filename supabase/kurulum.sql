-- Kıyı Atlası · Paylaşım altyapısı (Supabase / PostgreSQL)
-- Supabase panelinde SQL Editor > New query içine yapıştırıp Run ile bir kez çalıştır.

-- 1) Profiller (her kullanıcıya bir tane)
create table if not exists public.profiller (
  id uuid primary key references auth.users(id) on delete cascade,
  kullanici_adi text unique not null check (kullanici_adi ~ '^[a-z0-9_.]{3,20}$'),
  ad text check (char_length(ad) <= 40),
  olusturma timestamptz not null default now()
);

-- 2) Gönderiler
create table if not exists public.gonderiler (
  id bigint generated always as identity primary key,
  kullanici_id uuid not null references public.profiller(id) on delete cascade,
  metin text check (char_length(metin) <= 1000),
  tur text,
  foto_yol text,               -- boş olabilir: yalnızca yazı paylaşımı
  enlem double precision,      -- yaklaşık (~1 km'ye yuvarlanmış) konum, isteğe bağlı
  boylam double precision,
  gizli boolean not null default false,  -- şikâyet sonrası yönetici gizleyebilir
  olusturma timestamptz not null default now()
);
create index if not exists gonderiler_zaman on public.gonderiler (olusturma desc);
create index if not exists gonderiler_kullanici on public.gonderiler (kullanici_id, olusturma desc);

-- 3) Takip
create table if not exists public.takipler (
  takip_eden uuid not null references public.profiller(id) on delete cascade,
  takip_edilen uuid not null references public.profiller(id) on delete cascade,
  olusturma timestamptz not null default now(),
  primary key (takip_eden, takip_edilen),
  check (takip_eden <> takip_edilen)
);

-- 4) Beğeni
create table if not exists public.begeniler (
  kullanici_id uuid not null references public.profiller(id) on delete cascade,
  gonderi_id bigint not null references public.gonderiler(id) on delete cascade,
  primary key (kullanici_id, gonderi_id)
);

-- 5) Şikâyet ve engelleme (Google Play kullanıcı içeriği politikası için gerekli)
create table if not exists public.sikayetler (
  id bigint generated always as identity primary key,
  sikayet_eden uuid not null references public.profiller(id) on delete cascade,
  gonderi_id bigint references public.gonderiler(id) on delete cascade,
  neden text check (char_length(neden) <= 300),
  olusturma timestamptz not null default now()
);
create table if not exists public.engeller (
  engelleyen uuid not null references public.profiller(id) on delete cascade,
  engellenen uuid not null references public.profiller(id) on delete cascade,
  primary key (engelleyen, engellenen)
);

-- Sayaçlı akış görünümü
create or replace view public.akis with (security_invoker = on) as
select g.*, p.kullanici_adi, p.ad,
  (select count(*) from public.begeniler b where b.gonderi_id = g.id) as begeni_sayisi,
  exists (select 1 from public.begeniler b where b.gonderi_id = g.id and b.kullanici_id = auth.uid()) as begendim
from public.gonderiler g join public.profiller p on p.id = g.kullanici_id
where not g.gizli
  and not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = g.kullanici_id);

-- Satır düzeyi güvenlik (RLS)
alter table public.profiller enable row level security;
alter table public.gonderiler enable row level security;
alter table public.takipler enable row level security;
alter table public.begeniler enable row level security;
alter table public.sikayetler enable row level security;
alter table public.engeller enable row level security;

create policy "profil herkes okur" on public.profiller for select using (true);
create policy "profil kendin ekle" on public.profiller for insert with check (auth.uid() = id);
create policy "profil kendin güncelle" on public.profiller for update using (auth.uid() = id);

create policy "gönderi herkes okur" on public.gonderiler for select using (not gizli or kullanici_id = auth.uid());
create policy "gönderi kendin ekle" on public.gonderiler for insert with check (auth.uid() = kullanici_id);
create policy "gönderi kendin sil" on public.gonderiler for delete using (auth.uid() = kullanici_id);

create policy "takip herkes okur" on public.takipler for select using (true);
create policy "takip kendin ekle" on public.takipler for insert with check (auth.uid() = takip_eden);
create policy "takip kendin sil" on public.takipler for delete using (auth.uid() = takip_eden);

create policy "beğeni herkes okur" on public.begeniler for select using (true);
create policy "beğeni kendin ekle" on public.begeniler for insert with check (auth.uid() = kullanici_id);
create policy "beğeni kendin sil" on public.begeniler for delete using (auth.uid() = kullanici_id);

create policy "şikâyet kendin ekle" on public.sikayetler for insert with check (auth.uid() = sikayet_eden);
create policy "engel kendin gör" on public.engeller for select using (auth.uid() = engelleyen);
create policy "engel kendin ekle" on public.engeller for insert with check (auth.uid() = engelleyen);
create policy "engel kendin sil" on public.engeller for delete using (auth.uid() = engelleyen);

-- Fotoğraf deposu: herkes görür, kullanıcı yalnızca kendi klasörüne yükler/siler
insert into storage.buckets (id, name, public) values ('fotograflar', 'fotograflar', true)
on conflict (id) do nothing;
create policy "foto kendin yükle" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotograflar' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "foto kendin sil" on storage.objects for delete to authenticated
  using (bucket_id = 'fotograflar' and (storage.foldername(name))[1] = auth.uid()::text);

-- Hesabı ve tüm verileri silme (Google Play hesap silme şartı)
create or replace function public.hesabimi_sil() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Fotoğraflar uygulama tarafından Storage API ile önce silinir.
  delete from auth.users where id = auth.uid();
end; $$;
revoke all on function public.hesabimi_sil() from public;
grant execute on function public.hesabimi_sil() to authenticated;

-- Fotoğraf ya da yazıdan en az biri olmalı (önceki sürümü kurduysan bu blok da günceller)
alter table public.gonderiler alter column foto_yol drop not null;
alter table public.gonderiler drop constraint if exists gonderi_bos_olmasin;
alter table public.gonderiler add constraint gonderi_bos_olmasin
  check (foto_yol is not null or char_length(coalesce(metin, '')) > 0);
