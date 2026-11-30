-- =====================================================================
-- v67 EKİ: Ortak av planı (Akış > Av planları)
-- Plan herkese ya da yalnız takipçilere açık; birbirini engelleyenler
-- birbirinin planını görmez. Geçmiş tarihli plan açılamaz; plan saatinden
-- 6 saat sonra kendiliğinden kaybolur (biri plan açınca silinir).
-- =====================================================================
create table if not exists public.av_planlari (
  id bigint generated always as identity primary key,
  olusturan uuid not null references public.profiller(id) on delete cascade,
  baslik text not null check (char_length(btrim(baslik)) between 3 and 60),
  tarih timestamptz not null,
  yer_adi text not null check (char_length(btrim(yer_adi)) between 2 and 80),
  enlem double precision check (enlem between 35 and 43),
  boylam double precision check (boylam between 25 and 45),
  tur text check (char_length(tur) <= 40),
  not_metin text check (char_length(not_metin) <= 300),
  kontenjan int check (kontenjan between 2 and 30),
  gorunurluk text not null default 'takipci' check (gorunurluk in ('herkes','takipci')),
  olusturma timestamptz not null default now(),
  check ((enlem is null) = (boylam is null))
);
create index if not exists av_planlari_tarih on public.av_planlari (tarih);
create index if not exists av_planlari_olusturan on public.av_planlari (olusturan);

create table if not exists public.av_plan_katilim (
  plan_id bigint not null references public.av_planlari(id) on delete cascade,
  kullanici_id uuid not null references public.profiller(id) on delete cascade,
  olusturma timestamptz not null default now(),
  primary key (plan_id, kullanici_id)
);
create index if not exists av_plan_katilim_kullanici on public.av_plan_katilim (kullanici_id);

alter table public.av_planlari enable row level security;
alter table public.av_plan_katilim enable row level security;
revoke all on public.av_planlari, public.av_plan_katilim from anon;
grant select, insert, delete on public.av_planlari to authenticated;
grant update (baslik, tarih, yer_adi, enlem, boylam, tur, not_metin, kontenjan, gorunurluk) on public.av_planlari to authenticated;
grant select, insert, delete on public.av_plan_katilim to authenticated;

-- Planı görebilir mi? (kendi planın her zaman; başkasınınki süresi geçmemişse,
-- engel yoksa ve herkese açıksa ya da sahibini takip ediyorsan)
create or replace function ozel.plan_gorunur(p bigint, u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.av_planlari a
    where a.id = p and (a.olusturan = u or (
      a.tarih > now() - interval '6 hours'
      and not ozel.engel_var(a.olusturan, u)
      and (a.gorunurluk = 'herkes' or exists (select 1 from public.takipler t where t.takip_eden = u and t.takip_edilen = a.olusturan)))));
$$;
revoke all on function ozel.plan_gorunur(bigint,uuid) from public, anon;
grant execute on function ozel.plan_gorunur(bigint,uuid) to authenticated;

drop policy if exists "plan görünür" on public.av_planlari;
create policy "plan görünür" on public.av_planlari for select to authenticated using (
  olusturan = (select auth.uid())
  or (tarih > now() - interval '6 hours'
      and not ozel.engel_var(olusturan, (select auth.uid()))
      and (gorunurluk = 'herkes' or exists (select 1 from public.takipler t where t.takip_eden = (select auth.uid()) and t.takip_edilen = olusturan))));
drop policy if exists "plan kendin aç" on public.av_planlari;
create policy "plan kendin aç" on public.av_planlari for insert to authenticated with check (olusturan = (select auth.uid()));
drop policy if exists "plan kendin düzenle" on public.av_planlari;
create policy "plan kendin düzenle" on public.av_planlari for update to authenticated
  using (olusturan = (select auth.uid())) with check (olusturan = (select auth.uid()));
drop policy if exists "plan kendin sil" on public.av_planlari;
create policy "plan kendin sil" on public.av_planlari for delete to authenticated using (olusturan = (select auth.uid()));

-- Tarih sunucuda denetlenir: geçmişe ya da 60 günden ileriye plan açılamaz
create or replace function ozel.plan_tarih_denetle()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.tarih is distinct from old.tarih then
    if new.tarih < now() then raise exception 'Geçmiş tarihli plan açılamaz' using errcode = '22023'; end if;
    if new.tarih > now() + interval '60 days' then raise exception 'Plan en fazla 60 gün sonrası için açılabilir' using errcode = '22023'; end if;
  end if;
  if tg_op = 'INSERT' then new.olusturma := now(); end if;
  return new;
end $$;
drop trigger if exists plan_tarih_denetle on public.av_planlari;
create trigger plan_tarih_denetle before insert or update on public.av_planlari
  for each row execute function ozel.plan_tarih_denetle();

-- Biri plan açınca süresi 6 saatten fazla geçmiş planlar silinir (zamanlayıcı gerekmez)
create or replace function ozel.plan_eskileri_sil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.av_planlari where tarih < now() - interval '6 hours';
  return null;
end $$;
revoke all on function ozel.plan_eskileri_sil() from public, anon, authenticated;
drop trigger if exists plan_eskileri_sil on public.av_planlari;
create trigger plan_eskileri_sil after insert on public.av_planlari
  for each statement execute function ozel.plan_eskileri_sil();

-- Katılım: plana katılanları planı görebilen görür
drop policy if exists "katılım görünür" on public.av_plan_katilim;
create policy "katılım görünür" on public.av_plan_katilim for select to authenticated
  using (ozel.plan_gorunur(plan_id, (select auth.uid())));
drop policy if exists "katılım kendin ekle" on public.av_plan_katilim;
create policy "katılım kendin ekle" on public.av_plan_katilim for insert to authenticated
  with check (kullanici_id = (select auth.uid()) and ozel.plan_gorunur(plan_id, (select auth.uid())));
-- Kendin ayrılırsın; plan sahibi de birini çıkarabilir
drop policy if exists "katılım ayrıl" on public.av_plan_katilim;
create policy "katılım ayrıl" on public.av_plan_katilim for delete to authenticated using (
  kullanici_id = (select auth.uid())
  or exists (select 1 from public.av_planlari a where a.id = plan_id and a.olusturan = (select auth.uid())));

-- Katılım kuralları: plan saati geçmemiş olmalı, sahibi kendi planına katılmaz, kontenjan dolmamış olmalı
create or replace function ozel.plan_katilim_denetle()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.av_planlari; sayi int;
begin
  select * into a from public.av_planlari where id = new.plan_id for update;
  if not found then raise exception 'Plan bulunamadı' using errcode = '22023'; end if;
  if a.olusturan = new.kullanici_id then raise exception 'Kendi planına zaten katılıyorsun' using errcode = '22023'; end if;
  if a.tarih < now() then raise exception 'Bu planın saati geçti' using errcode = '22023'; end if;
  if a.kontenjan is not null then
    select count(*) into sayi from public.av_plan_katilim where plan_id = new.plan_id;
    if sayi + 1 >= a.kontenjan then raise exception 'Plan dolu' using errcode = '22023'; end if;
  end if;
  new.olusturma := now();
  return new;
end $$;
revoke all on function ozel.plan_katilim_denetle() from public, anon, authenticated;
drop trigger if exists plan_katilim_denetle on public.av_plan_katilim;
create trigger plan_katilim_denetle before insert on public.av_plan_katilim
  for each row execute function ozel.plan_katilim_denetle();

-- Bildirim: biri planına katılınca plan sahibine
alter table public.bildirimler add column if not exists plan_id bigint references public.av_planlari(id) on delete cascade;
alter table public.bildirimler drop constraint if exists bildirimler_tur_check;
alter table public.bildirimler add constraint bildirimler_tur_check check (tur in ('begeni','takip','yorum','repost','plan'));

create or replace function ozel.plan_katilim_bildir()
returns trigger language plpgsql security definer set search_path = '' as $$
declare alici uuid;
begin
  select olusturan into alici from public.av_planlari where id = new.plan_id;
  if alici is null or alici = new.kullanici_id then return new; end if;
  if exists (select 1 from public.engeller where engelleyen = alici and engellenen = new.kullanici_id) then return new; end if;
  delete from public.bildirimler where alici_id = alici and yapan_id = new.kullanici_id and tur = 'plan' and plan_id = new.plan_id;
  insert into public.bildirimler (alici_id, yapan_id, tur, plan_id) values (alici, new.kullanici_id, 'plan', new.plan_id);
  return new;
end $$;
revoke all on function ozel.plan_katilim_bildir() from public, anon, authenticated;
drop trigger if exists plan_katilim_bildir on public.av_plan_katilim;
create trigger plan_katilim_bildir after insert on public.av_plan_katilim
  for each row execute function ozel.plan_katilim_bildir();

create or replace function ozel.push_bildirim()
returns trigger language plpgsql security definer set search_path = '' as $$
declare ad text; yazi text;
begin
  select kullanici_adi into ad from public.profiller where id = new.yapan_id;
  yazi := case new.tur when 'begeni' then 'gönderini beğendi' when 'yorum' then 'gönderine yorum yaptı'
    when 'takip' then 'seni takip etmeye başladı' when 'repost' then 'gönderini yeniden paylaştı'
    when 'plan' then 'av planına katıldı' else 'bir bildirim gönderdi' end;
  perform ozel.push_gonder(new.alici_id, 'Kıyı Atlası', '@' || coalesce(ad,'biri') || ' ' || yazi, '#bildirimler',
    'bildirim-' || new.tur || '-' || coalesce(new.gonderi_id::text, new.plan_id::text, ''));
  return new;
end $$;

-- Bildirim listesinde plan başlığı
create or replace view public.bildirim_akis with (security_invoker = on) as
 select b.id, b.alici_id, b.yapan_id, b.tur, b.gonderi_id, b.okundu, b.olusturma,
    p.kullanici_adi as yapan_adi, p.avatar_yol as yapan_avatar, g.foto_yol, g.medya_tur,
    left(g.metin, 60) as gonderi_ozet,
    case when b.tur = 'yorum' then (select left(y.metin, 80) from public.yorumlar y
       where y.gonderi_id = b.gonderi_id and y.kullanici_id = b.yapan_id order by y.olusturma desc limit 1) else null end as yorum_ozet,
    b.plan_id, ap.baslik as plan_baslik
   from public.bildirimler b
     join public.profiller p on p.id = b.yapan_id
     left join public.gonderiler g on g.id = b.gonderi_id
     left join public.av_planlari ap on ap.id = b.plan_id;
