# Kıyı Atlası — çalışma notları

## Kullanma kılavuzu (HER DEĞİŞİKLİKTEN SONRA GÜNCELLE)
Kullanma kılavuzu bir Claude Docs belgesidir:
https://claude.ai/artifact/EVLSk8r1sR9VuTt41s7d9v  (doc id: 6d3b9c60-2d42-4b53-b81b-6b9cc08c8165)

Uygulamada kullanıcıya görünen her değişiklikten sonra:
1. Kılavuzun ilgili bölümünü güncelle (docs araçlarıyla; önce oku, sadece değişen yeri düzenle).
2. "Değişiklik geçmişi" tablosunun en üstüne tarih · sürüm (sw.js SURUM) · tek satır ekle.
3. Girişteki "Bu kılavuz uygulamanın N. sürümünü anlatır." cümlesini güncelle.
4. Altyapı/güvenlik/dosya değişikliklerini "Yönetici notları" sekmesine işle (sır, şifre, anahtar yazma).
**Kullanıcıyla HER ZAMAN Türkçe konuş:** bütün cevaplar, ara notlar ve açıklamalar Türkçe olsun (kullanıcı birçok kez uyardı, bir daha uyarmak istemiyor).

## Yayınlama
- index.html / sw.js içindeki ?v= numaralarını ve sw.js SURUM'u artır, commit, `git -c push.negotiate=true push -q`.
- **Kullanıcı kalıcı onayı (30 Kasım 2026): "maine gönder ve bir daha sorma."** Her değişiklik test edilip commit'lendikten sonra sormadan `main`'e de gönder (GitHub Pages'te yayınlanır), sonra canlıda sw.js SURUM'unu kontrol et.
- Supabase projesi: tqvbhzqevnvwtmeabbvk. service_role anahtarı asla istemciye konmaz.
- **Eski telefon uyumu:** Kod ES2019'u geçmemeli (`?.` ve `??` kullanma). Yayından önce `npx es-check es2019` ile denetle. Supabase kütüphanesi 2.85.0'a sabit (2.86+ ES2021 ister); "@2" gibi kayan sürüm kullanma.
- **Veri kotası:** Supabase ücretsiz planda aylık 5 GB aktarım. Video/fotoğrafı tam boyutta tekrar tekrar indirtecek bir şey ekleme (video preload="none", fotoğraflar servis çalışanında önbellekte).

## Harita kaynakları
**30 Kasım 2026 kullanıcı kararı:** "Ticari kuralları bir kenara bırak, en güncel ve en iyi görüntüyü kullan." Bu yüzden uydu yeniden Esri.
- Uydu: Esri World Imagery (server.arcgisonline.com, Türkiye'de ~0,3–0,5 m). Esri'nin ücretsiz karoları ticari ve çevrimdışı (önbellek) kullanım için lisans ister: uygulama para kazanmaya başlamadan önce Esri lisansı al ya da ücretsiz bir kaynağa dön (EOX s2cloudless 2016, CC BY 4.0, 10 m). Atıf haritada zorunlu.
- Sokak: OpenFreeMap `liberty` stili, MapLibre GL 4.7.1 + maplibre-gl-leaflet 0.1.4 ile; yalnızca Sokak seçilince yüklenir. Sokak'ta döndürme kapalı.
- Google uydu karoları kullanılmaz: ticari olsun olmasın Google'ın kuralları doğrudan karo çekmeyi yasaklar.

## Devam eden iş (30 Kasım 2026 başladı) — oturum kapanırsa buradan devam et
Kullanıcı: "hepsiyle yap; yazı ve arka plan renkleri iyi ayarlansın, görünme problemi olmasın."
Her grup bitince: test (telefon öykünmesi, açık+koyu tema, kontrast denetimi), kılavuz, commit, main'e yayın. İşaretle [x].
- [x] A. Bugün: 7 günlük plan · türe göre skor
- [x] B. Harita: favori noktalar · mesafe ölçme · konumda yön oku · rüzgâr okları
- [x] C. Av günlüğü: boy/ağırlık + kişisel rekorlar · rozetler · paylaşılabilir tutuş kartı · takvim · fotoğraftan tarih/saat
- [x] D. Bilgi: düğüm rehberi · takım çantam
- [x] E. Ayarlar: yazı boyutu · gece (kırmızı) modu
- [x] F. Topluluk: haftanın tutuşu ve il sıralaması (v66) · ortak av planı (v67): av_planlari + av_plan_katilim tabloları Supabase'de (göç `ortak_av_plani`, `bildirim_akis_plan`; dosya supabase/av_planlari.sql). Arayüz: Bugün sayfasında "Av planları" kartı (v72'de Akış'tan taşındı; Akış'ta yalnız gönderiler) (paylasim.js `planCiz`, `planModal`). Katılınca plan sahibine 'plan' bildirimi + push.
- [x] G. Tüm ekranlarda kontrast denetimi (açık/koyu): 12 ekran, 0 sorun (v66)

## Açık işler (30 Kasım 2026, v58)
- Uydu Esri (v58): ticarileşmeden önce Esri lisansı ya da ücretsiz kaynağa dönüş (bkz. Harita kaynakları).
- İl il çevrimdışı harita indirme: kendi barındırılan Protomaps PMTiles (il başına dosya) planlandı, yapılmadı.
- v51–v54 canlıda gerçek telefonda henüz test edilmedi (yalnız Playwright telefon öykünmesiyle).
- Open-Meteo'nun ücretsiz sürümü bildiğimiz kadarıyla yalnız ticari olmayan kullanım için: hava paneli ve Bugün av skoru buna dayanıyor. Ticarileşmeden önce lisansı netleştir ya da başka kaynak bul. Test makinesi 429 alıyor; testlerde sahte hava verisi kullan.
- Tür ve tarif görselleri hâlâ Wikipedia'dan anlık geliyor (artık yalnız ilgili sayfa açılınca). Kendi sunucuna taşımak için her görselin lisansı ve atfı tek tek çıkarılmalı.
- Denizdeyim otomatik haber vermez (sunucuda zamanlı iş yok); istenirse Supabase zamanlı iş + push.
- GitHub Pages ticari bir işin ücretsiz barındırılması için uygun olmayabilir; ticarileşince Cloudflare gibi bir yere taşımayı düşün.
