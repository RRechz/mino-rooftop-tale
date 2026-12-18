# MINO — Rooftop Tale (Proje Devir & Geliştirme Rehberi)

Bu klasör, yeni bir sohbette projeye **sıfırdan anlatmadan, kaldığın yerden doğrudan devam edebilmen** için her alt sistemin kararlarını, mevcut kod konumlarını ve sonraki adımlarını ayrı `.md` dosyalarında toplar.

## Proje Özeti
- **Konum:** `C:\Users\Burak's Asus\AndroidStudioProjects\MinoGame`
- **Oyun Türü:** Sıcak monokrom, kilo-tabanlı 2D çatı platform & hikaye oyunu (konsept: *yemek istiyorum ama o zaman zıplayamıyorum*, atmosfer: *Stray* benzeri sessiz şehir hikayesi).
- **Hedef Platformlar (Tek Kod Tabanı):** Tarayıcı (Web / PWA) · Android (APK/AAB + Play Games v2) · Windows (WebView2 / Tauri `.exe`).
- **Temel Mimari:** TypeScript + Vite + HTML5 Canvas 2D + Web Audio API + Vitest.

## Konu Başlıklarına Göre Dokümanlar

1. [01-game-design-and-mechanics.md](./01-game-design-and-mechanics.md) — Konsept sadakati, 6 renkli palet, kilo fiziği, kırılgan çatı camları, kilo yakma patlaması, ses sentezi.
2. [02-story-and-chapters.md](./02-story-and-chapters.md) — *Stray* ilhamlı 5 bölümlük hikaye kurgusu, oynanabilir Bölüm 1 haritası ve Bölüm 2–5 planı.
3. [03-gamepad-and-controls.md](./03-gamepad-and-controls.md) — 3 platformda W3C Gamepad API, çift gamepad Co-op, klavye ve dokunmatik kontroller.
4. [04-cross-platform-save-sync.md](./04-cross-platform-save-sync.md) — Android ↔ Web ↔ Windows kaldığın yerden devam, `SaveEnvelope` şeması, çakışma birleştirme ve Firebase Bulut Kayıt bağlantısı.
5. [05-multiplayer-lan-firebase-playgames.md](./05-multiplayer-lan-firebase-playgames.md) — Online hikaye Co-op, aynı Wi-Fi LAN, Firebase RTDB/WebRTC oda sinyalleşmesi ve Play Games v2 arkadaş daveti.
6. [06-platform-packaging-web-android-windows.md](./06-platform-packaging-web-android-windows.md) — Tek `dist/` çıktısından Web (Vercel), Android (Capacitor/Kotlin WebView) ve Windows (Tauri/WebView2) paketleme rehberi.
7. [07-progress-log-and-roadmap.md](./07-progress-log-and-roadmap.md) — Tamamlananlar, test durumu ve kontrollü faz bazlı yol haritası.

## Yeni Sohbette Kaldığın Yerden Devam Etme İsteği
Yeni bir sohbet açtığında çalışma klasörünü `MinoGame` olarak açıp şunu yazman yeterli:
> *"Önce `docs/README.md` ve `docs/07-progress-log-and-roadmap.md` dosyalarını oku; ardından [seçtiğin faz/konu] üzerinde çalışmaya devam edelim."*

## Hızlı Çalıştırma
```powershell
npm install
npm run dev       # Tarayıcıda hemen oyna (http://localhost:5173)
npm test          # Birim testleri (Vitest)
npm run build     # TypeScript kontrol + üretim paketi (dist/)
```
