-- Kıyı Atlası · Paylaşım altyapısı (Supabase / PostgreSQL)
-- Supabase panelinde SQL Editor > New query içine yapıştırıp Run ile çalıştır.
-- Tekrar çalıştırmak güvenlidir: yeni sürümde dosyayı yine baştan sona çalıştırman yeterli.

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

-- Satır düzeyi güvenlik (RLS)
alter table public.profiller enable row level security;
alter table public.gonderiler enable row level security;
alter table public.takipler enable row level security;
alter table public.begeniler enable row level security;
alter table public.sikayetler enable row level security;
alter table public.engeller enable row level security;

drop policy if exists "profil herkes okur" on public.profiller;
create policy "profil herkes okur" on public.profiller for select using (true);
drop policy if exists "profil kendin ekle" on public.profiller;
create policy "profil kendin ekle" on public.profiller for insert with check (auth.uid() = id);
drop policy if exists "profil kendin güncelle" on public.profiller;
create policy "profil kendin güncelle" on public.profiller for update using (auth.uid() = id);

drop policy if exists "gönderi herkes okur" on public.gonderiler;
create policy "gönderi herkes okur" on public.gonderiler for select using (not gizli or kullanici_id = auth.uid());
drop policy if exists "gönderi kendin ekle" on public.gonderiler;
create policy "gönderi kendin ekle" on public.gonderiler for insert with check (auth.uid() = kullanici_id);
drop policy if exists "gönderi kendin sil" on public.gonderiler;
create policy "gönderi kendin sil" on public.gonderiler for delete using (auth.uid() = kullanici_id);

drop policy if exists "takip herkes okur" on public.takipler;
create policy "takip herkes okur" on public.takipler for select using (true);
drop policy if exists "takip kendin ekle" on public.takipler;
create policy "takip kendin ekle" on public.takipler for insert with check (auth.uid() = takip_eden);
drop policy if exists "takip kendin sil" on public.takipler;
create policy "takip kendin sil" on public.takipler for delete using (auth.uid() = takip_eden);

drop policy if exists "beğeni herkes okur" on public.begeniler;
create policy "beğeni herkes okur" on public.begeniler for select using (true);
drop policy if exists "beğeni kendin ekle" on public.begeniler;
create policy "beğeni kendin ekle" on public.begeniler for insert with check (auth.uid() = kullanici_id);
drop policy if exists "beğeni kendin sil" on public.begeniler;
create policy "beğeni kendin sil" on public.begeniler for delete using (auth.uid() = kullanici_id);

drop policy if exists "şikâyet kendin ekle" on public.sikayetler;
create policy "şikâyet kendin ekle" on public.sikayetler for insert with check (auth.uid() = sikayet_eden);
drop policy if exists "engel kendin gör" on public.engeller;
create policy "engel kendin gör" on public.engeller for select using (auth.uid() = engelleyen);
drop policy if exists "engel kendin ekle" on public.engeller;
create policy "engel kendin ekle" on public.engeller for insert with check (auth.uid() = engelleyen);
drop policy if exists "engel kendin sil" on public.engeller;
create policy "engel kendin sil" on public.engeller for delete using (auth.uid() = engelleyen);

-- Fotoğraf deposu: herkes görür, kullanıcı yalnızca kendi klasörüne yükler/siler
insert into storage.buckets (id, name, public) values ('fotograflar', 'fotograflar', true)
on conflict (id) do nothing;
drop policy if exists "foto kendin yükle" on storage.objects;
create policy "foto kendin yükle" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotograflar' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "foto kendin gör" on storage.objects;
create policy "foto kendin gör" on storage.objects for select to authenticated
  using (bucket_id = 'fotograflar' and (storage.foldername(name))[1] = (select auth.uid())::text);  -- silme ve listeleme için gerekli
drop policy if exists "foto kendin sil" on storage.objects;
create policy "foto kendin sil" on storage.objects for delete to authenticated
  using (bucket_id = 'fotograflar' and (storage.foldername(name))[1] = auth.uid()::text);

-- Hesabı ve tüm verileri silme (Google Play hesap silme şartı)
create or replace function public.hesabimi_sil() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Fotoğraflar uygulama tarafından Storage API ile önce silinir.
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  delete from auth.users where id = auth.uid();
end; $$;
revoke all on function public.hesabimi_sil() from public, anon;
grant execute on function public.hesabimi_sil() to authenticated;

-- Fotoğraf ya da yazıdan en az biri olmalı (önceki sürümü kurduysan bu blok da günceller)
alter table public.gonderiler alter column foto_yol drop not null;
alter table public.gonderiler drop constraint if exists gonderi_bos_olmasin;
alter table public.gonderiler add constraint gonderi_bos_olmasin
  check (foto_yol is not null or char_length(coalesce(metin, '')) > 0);

-- 6) Yorumlar, kaydedilenler, yeniden paylaşımlar (repost)
create table if not exists public.yorumlar (
  id bigint generated always as identity primary key,
  gonderi_id bigint not null references public.gonderiler(id) on delete cascade,
  kullanici_id uuid not null references public.profiller(id) on delete cascade,
  metin text not null check (char_length(metin) between 1 and 500),
  olusturma timestamptz not null default now()
);
create index if not exists yorumlar_gonderi on public.yorumlar (gonderi_id, olusturma);
create table if not exists public.kaydedilenler (
  kullanici_id uuid not null references public.profiller(id) on delete cascade,
  gonderi_id bigint not null references public.gonderiler(id) on delete cascade,
  olusturma timestamptz not null default now(),
  primary key (kullanici_id, gonderi_id)
);
create table if not exists public.repostlar (
  kullanici_id uuid not null references public.profiller(id) on delete cascade,
  gonderi_id bigint not null references public.gonderiler(id) on delete cascade,
  olusturma timestamptz not null default now(),
  primary key (kullanici_id, gonderi_id)
);
alter table public.yorumlar enable row level security;
alter table public.kaydedilenler enable row level security;
alter table public.repostlar enable row level security;

drop policy if exists "yorum herkes okur" on public.yorumlar;
create policy "yorum herkes okur" on public.yorumlar for select using (true);
drop policy if exists "yorum kendin ekle" on public.yorumlar;
create policy "yorum kendin ekle" on public.yorumlar for insert with check (auth.uid() = kullanici_id);
drop policy if exists "yorum sil: yazan ya da gönderi sahibi" on public.yorumlar;
create policy "yorum sil: yazan ya da gönderi sahibi" on public.yorumlar for delete using (
  auth.uid() = kullanici_id or auth.uid() = (select g.kullanici_id from public.gonderiler g where g.id = gonderi_id));

drop policy if exists "kayıt yalnız sen" on public.kaydedilenler;
create policy "kayıt yalnız sen" on public.kaydedilenler for all using (auth.uid() = kullanici_id) with check (auth.uid() = kullanici_id);

drop policy if exists "repost herkes okur" on public.repostlar;
create policy "repost herkes okur" on public.repostlar for select using (true);
drop policy if exists "repost kendin ekle" on public.repostlar;
create policy "repost kendin ekle" on public.repostlar for insert with check (auth.uid() = kullanici_id);
drop policy if exists "repost kendin sil" on public.repostlar;
create policy "repost kendin sil" on public.repostlar for delete using (auth.uid() = kullanici_id);

alter table public.sikayetler add column if not exists yorum_id bigint references public.yorumlar(id) on delete cascade;

-- Video desteği: medya türü ve 50 MB dosya sınırı
alter table public.gonderiler add column if not exists medya_tur text check (medya_tur in ('foto','video'));
update storage.buckets set file_size_limit = 52428800 where id = 'fotograflar';

-- Gönderi düzenleme: yalnızca sahibi, yalnızca yazı ve tür alanları
alter table public.gonderiler add column if not exists duzenleme timestamptz;
drop policy if exists "gönderi kendin düzenle" on public.gonderiler;
create policy "gönderi kendin düzenle" on public.gonderiler for update to authenticated
  using ((select auth.uid()) = kullanici_id) with check ((select auth.uid()) = kullanici_id);
revoke update on public.gonderiler from anon, authenticated;
grant update (metin, tur, duzenleme) on public.gonderiler to authenticated;

-- Sayaçlı akış görünümü
drop view if exists public.akis;
create view public.akis with (security_invoker = on) as
select g.*, p.kullanici_adi, p.ad,
  (select count(*) from public.begeniler b where b.gonderi_id = g.id) as begeni_sayisi,
  exists (select 1 from public.begeniler b where b.gonderi_id = g.id and b.kullanici_id = auth.uid()) as begendim,
  (select count(*) from public.yorumlar y where y.gonderi_id = g.id
     and not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = y.kullanici_id)) as yorum_sayisi,
  (select count(*) from public.repostlar r where r.gonderi_id = g.id) as repost_sayisi,
  exists (select 1 from public.repostlar r where r.gonderi_id = g.id and r.kullanici_id = auth.uid()) as repostladim,
  exists (select 1 from public.kaydedilenler k where k.gonderi_id = g.id and k.kullanici_id = auth.uid()) as kaydettim
from public.gonderiler g join public.profiller p on p.id = g.kullanici_id
where not g.gizli
  and not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = g.kullanici_id);

-- Yorumlar, yazan kullanıcı adıyla (engellediklerin hariç)
drop view if exists public.yorum_akis;
create view public.yorum_akis with (security_invoker = on) as
select y.*, p.kullanici_adi from public.yorumlar y join public.profiller p on p.id = y.kullanici_id
where not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = y.kullanici_id);
