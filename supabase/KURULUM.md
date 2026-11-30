# Paylaşım sekmesini canlıya alma (Supabase)

Bu adımlar tamamlanana kadar Paylaşım sekmesi **deneme modunda** çalışır: gönderiler yalnızca o telefonda saklanır, kimse kimseyi göremez. Aşağıdaki adımlardan sonra gerçek kayıt, takip ve ortak akış açılır. Ücretsiz plan başlangıç için yeterlidir.

## 1. Proje oluştur
1. https://supabase.com adresine gir ve GitHub hesabınla oturum aç.
2. **New project** düğmesine bas. Bölge olarak **Central EU (Frankfurt)** seç, çünkü Türkiye'ye en yakın bölge bu. Güçlü bir veritabanı şifresi belirle ve bir yere not et.

## 2. Tabloları kur
1. Sol menüde **SQL Editor** → **New query** aç.
2. Bu klasördeki `kurulum.sql` dosyasının tamamını yapıştır ve **Run** de. "Success" yazısını görmelisin. Dosya güncellendiğinde (yorum, repost ve video gibi yeni özellikler geldiğinde) aynı şekilde yeniden çalıştır; tekrar çalıştırmak güvenlidir. Ardından `av_planlari.sql` dosyasını da aynı şekilde çalıştır (ortak av planı, v67).
   - Bu adım şunları kurar: tablolar (profiller, gonderiler, takipler, begeniler, sikayetler, engeller), güvenlik kuralları, `fotograflar` deposu ve hesap silme fonksiyonu.

## 3. Giriş ayarları
1. **Authentication → URL Configuration** bölümüne gir.
   - **Site URL:** `https://enverskr55.github.io/kiyiatlasi/`
   - **Redirect URLs** listesine de aynı adresi ekle.
2. **Authentication → Providers → Email** açık olmalı. "Confirm email" seçeneği açık kalsın; sahte hesapları azaltır.
3. İsteğe bağlı: **Authentication → Email Templates** altındaki e-postaları Türkçeye çevirebilirsin.

## 4. Anahtarları uygulamaya yaz
1. **Project Settings → API** sayfasından iki değeri kopyala:
   - **Project URL**
   - **anon public** anahtarı
2. Depodaki `ayar.js` dosyasını şöyle doldur:
   ```js
   window.KIYI_AYAR = {
     supabaseUrl: "https://xxxxxxxx.supabase.co",
     supabaseAnonKey: "eyJhbGciOi..."
   };
   ```
3. Dosyayı GitHub'a gönder. Birkaç dakika sonra Paylaşım sekmesinde "Giriş yap / Kayıt ol" görünür.

> `anon` anahtarı herkese açık olacak şekilde tasarlanmıştır; veri güvenliğini `kurulum.sql` içindeki satır düzeyi güvenlik (RLS) kuralları sağlar. **`service_role` anahtarını asla `ayar.js` dosyasına yazma.**

## 5. Moderasyon
- Şikâyetleri **Table Editor → sikayetler** tablosunda görürsün.
- Bir gönderiyi gizlemek için `gonderiler` tablosunda o satırın `gizli` alanını `true` yap.
- Bir kullanıcıyı kapatmak için **Authentication → Users** sayfasında kullanıcıyı bul ve **Ban** seç.
- Google Play, şikâyetlere makul sürede bakılmasını bekler. Bunu günlük bir alışkanlık hâline getir.

## 6. Yayından önce
- `gizlilik.html` ve `kosullar.html` dosyalarındaki köşeli parantezli alanları doldur ve bir avukata kontrol ettir.
- Play Console'da şunları ekle:
  - Gizlilik politikası adresi: `https://enverskr55.github.io/kiyiatlasi/gizlilik.html`
  - Hesap silme adresi: aynı sayfadaki "7. Hesap silme" bölümü
