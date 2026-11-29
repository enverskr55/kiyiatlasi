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
