# Kıyı Atlası — çalışma notları

## Kullanma kılavuzu (HER DEĞİŞİKLİKTEN SONRA GÜNCELLE)
Kullanma kılavuzu bir Claude Docs belgesidir:
https://claude.ai/artifact/EVLSk8r1sR9VuTt41s7d9v  (doc id: 6d3b9c60-2d42-4b53-b81b-6b9cc08c8165)

Uygulamada kullanıcıya görünen her değişiklikten sonra:
1. Kılavuzun ilgili bölümünü güncelle (docs araçlarıyla; önce oku, sadece değişen yeri düzenle).
2. "Değişiklik geçmişi" tablosunun en üstüne tarih · sürüm (sw.js SURUM) · tek satır ekle.
3. Girişteki "Bu kılavuz uygulamanın N. sürümünü anlatır." cümlesini güncelle.
4. Altyapı/güvenlik/dosya değişikliklerini "Yönetici notları" sekmesine işle (sır, şifre, anahtar yazma).
Kullanıcıyla Türkçe konuş.

## Yayınlama
- index.html / sw.js içindeki ?v= numaralarını ve sw.js SURUM'u artır, commit, `git -c push.negotiate=true push -q`.
- Supabase projesi: tqvbhzqevnvwtmeabbvk. service_role anahtarı asla istemciye konmaz.

## Harita kaynakları (ticari kullanımda ücretsiz olmalı)
Kural: lisans ücreti ya da ceza riski olan hiçbir kaynak kullanılmaz.
- Uydu: EOX `s2cloudless_3857` (Sentinel-2 cloudless 2016, CC BY 4.0). 2018+ yıllar ticari değil, kullanma. Atıf haritada zorunlu.
- Sokak: OpenFreeMap `liberty` stili, MapLibre GL 4.7.1 + maplibre-gl-leaflet 0.1.4 ile; yalnızca Sokak seçilince yüklenir. Sokak'ta döndürme kapalı.
- Kullanılmaz: Esri (ticari ücretli, çevrimdışı yasak), tile.openstreetmap.org (ticari ve toplu indirme yasak), Protomaps API, EOX 2018+.

## Açık işler (30 Kasım 2026, v54)
- EOX'un ücretsiz karo sunucusunun ticari kullanımı net değil: ücretli sürümden önce cloudless@eox.at'e yazılı sor ya da 2016 karolarını kendi sunucuna taşı.
- İl il çevrimdışı harita indirme: kendi barındırılan Protomaps PMTiles (il başına dosya) planlandı, yapılmadı.
- v51–v54 canlıda gerçek telefonda henüz test edilmedi (yalnız Playwright telefon öykünmesiyle).
- Open-Meteo'nun ücretsiz sürümü bildiğimiz kadarıyla yalnız ticari olmayan kullanım için: hava paneli ve Bugün av skoru buna dayanıyor. Ticarileşmeden önce lisansı netleştir ya da başka kaynak bul. Test makinesi 429 alıyor; testlerde sahte hava verisi kullan.
- Tür ve tarif görselleri hâlâ Wikipedia'dan anlık geliyor (artık yalnız ilgili sayfa açılınca). Kendi sunucuna taşımak için her görselin lisansı ve atfı tek tek çıkarılmalı.
- Denizdeyim otomatik haber vermez (sunucuda zamanlı iş yok); istenirse Supabase zamanlı iş + push.
- GitHub Pages ticari bir işin ücretsiz barındırılması için uygun olmayabilir; ticarileşince Cloudflare gibi bir yere taşımayı düşün.
