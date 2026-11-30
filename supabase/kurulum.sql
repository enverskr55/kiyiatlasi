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

-- =====================================================================
-- v18 EKLERİ: profil fotoğrafı/biyografi, bildirimler, mesajlar
-- (Bu bölüm yukarıdakilerden sonra çalıştırılır; tekrar çalıştırılabilir.)
-- =====================================================================

alter table public.profiller add column if not exists avatar_yol text;
alter table public.profiller add column if not exists biyografi text;
alter table public.profiller drop constraint if exists biyografi_uzunluk;
alter table public.profiller add constraint biyografi_uzunluk check (char_length(biyografi) <= 200);
drop policy if exists "profil kendin güncelle" on public.profiller;
create policy "profil kendin güncelle" on public.profiller for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke update on public.profiller from anon, authenticated;
grant update (ad, avatar_yol, biyografi) on public.profiller to authenticated;

create or replace view public.akis with (security_invoker = on) as
select g.id, g.kullanici_id, g.metin, g.tur, g.foto_yol, g.enlem, g.boylam, g.gizli, g.olusturma, g.medya_tur,
  p.kullanici_adi, p.ad,
  (select count(*) from public.begeniler b where b.gonderi_id = g.id) as begeni_sayisi,
  exists (select 1 from public.begeniler b where b.gonderi_id = g.id and b.kullanici_id = auth.uid()) as begendim,
  (select count(*) from public.yorumlar y where y.gonderi_id = g.id
     and not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = y.kullanici_id)) as yorum_sayisi,
  (select count(*) from public.repostlar r where r.gonderi_id = g.id) as repost_sayisi,
  exists (select 1 from public.repostlar r where r.gonderi_id = g.id and r.kullanici_id = auth.uid()) as repostladim,
  exists (select 1 from public.kaydedilenler k where k.gonderi_id = g.id and k.kullanici_id = auth.uid()) as kaydettim,
  g.duzenleme, p.avatar_yol
from public.gonderiler g join public.profiller p on p.id = g.kullanici_id
where not g.gizli and not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = g.kullanici_id);

create or replace view public.yorum_akis with (security_invoker = on) as
select y.id, y.gonderi_id, y.kullanici_id, y.metin, y.olusturma, p.kullanici_adi, p.avatar_yol
from public.yorumlar y join public.profiller p on p.id = y.kullanici_id
where not exists (select 1 from public.engeller e where e.engelleyen = auth.uid() and e.engellenen = y.kullanici_id);

-- Bildirimler: yalnızca tetikleyici yazar, alıcı okur/okundu işaretler/siler
create table if not exists public.bildirimler (
  id bigint generated always as identity primary key,
  alici_id uuid not null references public.profiller(id) on delete cascade,
  yapan_id uuid not null references public.profiller(id) on delete cascade,
  tur text not null check (tur in ('begeni','takip','yorum','repost')),
  gonderi_id bigint references public.gonderiler(id) on delete cascade,
  okundu boolean not null default false,
  olusturma timestamptz not null default now()
);
create index if not exists bildirimler_alici on public.bildirimler (alici_id, olusturma desc);
alter table public.bildirimler enable row level security;
revoke insert, update on public.bildirimler from anon, authenticated;
grant update (okundu) on public.bildirimler to authenticated;
drop policy if exists "bildirim kendin gör" on public.bildirimler;
create policy "bildirim kendin gör" on public.bildirimler for select to authenticated using ((select auth.uid()) = alici_id);
drop policy if exists "bildirim kendin okundu" on public.bildirimler;
create policy "bildirim kendin okundu" on public.bildirimler for update to authenticated
  using ((select auth.uid()) = alici_id) with check ((select auth.uid()) = alici_id);
drop policy if exists "bildirim kendin sil" on public.bildirimler;
create policy "bildirim kendin sil" on public.bildirimler for delete to authenticated using ((select auth.uid()) = alici_id);

create schema if not exists ozel;
revoke all on schema ozel from anon, authenticated;
create or replace function ozel.bildirim_olustur() returns trigger
language plpgsql security definer set search_path = public as $$
declare alici uuid; yapan uuid; t text; gid bigint;
begin
  if TG_TABLE_NAME = 'takipler' then alici := new.takip_edilen; yapan := new.takip_eden; t := 'takip'; gid := null;
  else
    gid := new.gonderi_id; yapan := new.kullanici_id;
    select kullanici_id into alici from public.gonderiler where id = gid;
    t := case TG_TABLE_NAME when 'begeniler' then 'begeni' when 'yorumlar' then 'yorum' else 'repost' end;
  end if;
  if alici is null or alici = yapan then return new; end if;
  if exists (select 1 from public.engeller where engelleyen = alici and engellenen = yapan) then return new; end if;
  if t <> 'yorum' then delete from public.bildirimler where alici_id = alici and yapan_id = yapan and tur = t and gonderi_id is not distinct from gid; end if;
  insert into public.bildirimler (alici_id, yapan_id, tur, gonderi_id) values (alici, yapan, t, gid);
  return new;
end; $$;
revoke all on function ozel.bildirim_olustur() from public, anon, authenticated;
drop trigger if exists bildirim_begeni on public.begeniler;
create trigger bildirim_begeni after insert on public.begeniler for each row execute function ozel.bildirim_olustur();
drop trigger if exists bildirim_takip on public.takipler;
create trigger bildirim_takip after insert on public.takipler for each row execute function ozel.bildirim_olustur();
drop trigger if exists bildirim_yorum on public.yorumlar;
create trigger bildirim_yorum after insert on public.yorumlar for each row execute function ozel.bildirim_olustur();
drop trigger if exists bildirim_repost on public.repostlar;
create trigger bildirim_repost after insert on public.repostlar for each row execute function ozel.bildirim_olustur();

create or replace view public.bildirim_akis with (security_invoker = on) as
select b.id, b.alici_id, b.yapan_id, b.tur, b.gonderi_id, b.okundu, b.olusturma,
  p.kullanici_adi as yapan_adi, p.avatar_yol as yapan_avatar, g.foto_yol, g.medya_tur,
  left(g.metin, 60) as gonderi_ozet,
  case when b.tur = 'yorum' then (select left(y.metin, 80) from public.yorumlar y
    where y.gonderi_id = b.gonderi_id and y.kullanici_id = b.yapan_id order by y.olusturma desc limit 1) end as yorum_ozet
from public.bildirimler b join public.profiller p on p.id = b.yapan_id
left join public.gonderiler g on g.id = b.gonderi_id;

-- Mesajlar
create table if not exists public.mesajlar (
  id bigint generated always as identity primary key,
  gonderen_id uuid not null references public.profiller(id) on delete cascade,
  alici_id uuid not null references public.profiller(id) on delete cascade,
  metin text check (char_length(metin) <= 1000),
  gonderi_id bigint references public.gonderiler(id) on delete set null,
  okundu boolean not null default false,
  olusturma timestamptz not null default now(),
  check (gonderen_id <> alici_id),
  check (char_length(coalesce(metin,'')) > 0 or gonderi_id is not null)
);
create index if not exists mesajlar_alici on public.mesajlar (alici_id, olusturma desc);
create index if not exists mesajlar_gonderen on public.mesajlar (gonderen_id, olusturma desc);
alter table public.mesajlar enable row level security;
revoke update on public.mesajlar from anon, authenticated;
grant update (okundu) on public.mesajlar to authenticated;
drop policy if exists "mesaj taraflar görür" on public.mesajlar;
create policy "mesaj taraflar görür" on public.mesajlar for select to authenticated
  using ((select auth.uid()) = gonderen_id or (select auth.uid()) = alici_id);
drop policy if exists "mesaj gönder" on public.mesajlar;
create policy "mesaj gönder" on public.mesajlar for insert to authenticated
  with check ((select auth.uid()) = gonderen_id and not exists (select 1 from public.engeller e
    where (e.engelleyen = alici_id and e.engellenen = gonderen_id) or (e.engelleyen = gonderen_id and e.engellenen = alici_id)));
drop policy if exists "mesaj okundu" on public.mesajlar;
create policy "mesaj okundu" on public.mesajlar for update to authenticated
  using ((select auth.uid()) = alici_id) with check ((select auth.uid()) = alici_id);
drop policy if exists "mesaj gönderen siler" on public.mesajlar;
create policy "mesaj gönderen siler" on public.mesajlar for delete to authenticated using ((select auth.uid()) = gonderen_id);

alter table public.sikayetler add column if not exists mesaj_id bigint references public.mesajlar(id) on delete cascade;
alter table public.sikayetler add column if not exists kullanici_id uuid references public.profiller(id) on delete cascade;

-- =====================================================================
-- v20 EKLERİ: canlı konum, kullanıcı adı değiştirme, engel kontrolü
-- =====================================================================

-- Engel kontrolü (iki yönlü). engeller tablosunda herkes yalnızca kendi
-- engellediklerini görür; bu yüzden "beni engelleyen var mı" kontrolü
-- RLS'i aşan dar bir yardımcıyla yapılır. ozel şeması API'ye açık değildir.
create or replace function ozel.engel_var(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.engeller e where (e.engelleyen = a and e.engellenen = b) or (e.engelleyen = b and e.engellenen = a));
$$;
revoke all on function ozel.engel_var(uuid,uuid) from public, anon;
grant usage on schema ozel to authenticated;
grant execute on function ozel.engel_var(uuid,uuid) to authenticated;

drop policy if exists "mesaj gönder" on public.mesajlar;
create policy "mesaj gönder" on public.mesajlar for insert to authenticated
  with check ((select auth.uid()) = gonderen_id and not ozel.engel_var(gonderen_id, alici_id));

-- Kullanıcı adı değiştirilebilir (benzersizlik ve biçim kısıtları korunur)
revoke update on public.profiller from anon, authenticated;
grant update (ad, avatar_yol, biyografi, kullanici_adi) on public.profiller to authenticated;

-- Canlı konum (Hayalet avcı kapalıyken): ~100 m'ye yuvarlanmış, kişi kapatana kadar görünür
create table if not exists public.canli_konumlar (
  kullanici_id uuid primary key references public.profiller(id) on delete cascade,
  enlem double precision not null,
  boylam double precision not null,
  gorunurluk text not null default 'takipci' check (gorunurluk in ('herkes','takipci')),
  not_metin text check (char_length(not_metin) <= 80),
  guncelleme timestamptz not null default now()
);
alter table public.canli_konumlar drop constraint if exists canli_konumlar_enlem_check, drop constraint if exists canli_konumlar_boylam_check;
alter table public.canli_konumlar add constraint canli_konumlar_enlem_check check (enlem between 35 and 43), add constraint canli_konumlar_boylam_check check (boylam between 25 and 45);
alter table public.canli_konumlar enable row level security;
revoke all on public.canli_konumlar from anon;
grant select, insert, update, delete on public.canli_konumlar to authenticated;
drop policy if exists "canlı konum görünür" on public.canli_konumlar;
-- Başkaları yalnız son 2 saatte güncellenmiş konumu görür (kendi kaydın her zaman görünür)
create policy "canlı konum görünür" on public.canli_konumlar for select to authenticated using (
  kullanici_id = (select auth.uid())
  or (guncelleme > now() - interval '2 hours'
      and not ozel.engel_var(kullanici_id, (select auth.uid()))
      and (gorunurluk = 'herkes' or exists (select 1 from public.takipler t where t.takip_eden = (select auth.uid()) and t.takip_edilen = kullanici_id))));
-- Güncelleme zamanını sunucu belirler (istemci ileri tarih yazıp konumunu sonsuza dek açık tutamasın)
create or replace function ozel.canli_konum_zaman()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.guncelleme := now();
  return new;
end $$;
drop trigger if exists canli_konum_zaman on public.canli_konumlar;
create trigger canli_konum_zaman before insert or update on public.canli_konumlar
  for each row execute function ozel.canli_konum_zaman();
-- Biri konum gönderdikçe 2 saatten eski kayıtlar silinir (zamanlayıcı gerekmez)
create or replace function ozel.canli_konum_eskileri_sil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.canli_konumlar where guncelleme < now() - interval '2 hours';
  return null;
end $$;
revoke all on function ozel.canli_konum_eskileri_sil() from public, anon, authenticated;
drop trigger if exists canli_konum_eskileri_sil on public.canli_konumlar;
create trigger canli_konum_eskileri_sil after insert or update on public.canli_konumlar
  for each statement execute function ozel.canli_konum_eskileri_sil();
drop policy if exists "canlı konum kendin ekle" on public.canli_konumlar;
create policy "canlı konum kendin ekle" on public.canli_konumlar for insert to authenticated with check (kullanici_id = (select auth.uid()));
drop policy if exists "canlı konum kendin güncelle" on public.canli_konumlar;
create policy "canlı konum kendin güncelle" on public.canli_konumlar for update to authenticated using (kullanici_id = (select auth.uid())) with check (kullanici_id = (select auth.uid()));
drop policy if exists "canlı konum kendin sil" on public.canli_konumlar;
create policy "canlı konum kendin sil" on public.canli_konumlar for delete to authenticated using (kullanici_id = (select auth.uid()));
