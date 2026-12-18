# 07 — İlerleme Kaydı ve Kontrollü Yol Haritası

> **Kapsam Disiplini Notu:** Bu proje *AirNote* gibi 80 bin satırlık tek blokta boğulmamak için **küçük, oynanabilir ve test edilebilir fazlara** bölünmüştür. Bir faz fiziksel olarak oynanıp onaylanmadan sonraki faza geçilmemelidir.

## İlerleme Kaydı

### 18 Aralık 2026 — Faz 0 & Faz 1 Temeli (Tamamlandı)
- `C:\Users\Burak's Asus\AndroidStudioProjects\MinoGame` altında bağımsız TypeScript + Vite + HTML5 Canvas 2D + Vitest projesi kuruldu.
- **Görsel & Fizik:** Konsept sayfasına sadık 6 renkli sıcak monokrom palet, parallax şehir çatıları, 3 kilo durumlu (Hafif/Normal/Ağır) animasyonlu kedi çizimi (`Mino` & `Sora`), kuru mama + kedi konservesi, kırılgan çatı camı, kilo yakma patlaması, squash & stretch, ekran sarsıntısı ve prosedürel Web Audio ses motoru yazıldı.
- **Kontroller:** Klavye (P1 + P2), dokunmatik düğmeler ve W3C Gamepad API (1. ve 2. kol + tak-çıkar HUD rozeti) eklendi.
- **Hikaye & Modlar:** *Stray* ilhamlı **Bölüm 01: Sessiz Çatılar** (5 çevresel hikaye anı, 2 fener kontrol noktası, gizli cam altı tavan arası, sıcak ev penceresi finali), **Sonsuz Çatılar** ve **2 Oyunculu Yerel Co-op** eklendi.
- **Kayıt & Ağ Temelleri:** Çapraz platform `SaveEnvelope` + revizyon/zaman bazlı çakışma birleştirme (`SaveManager`), `FirebaseCloudSaveProvider` sözleşmesi, Co-op paket kodeği (`protocol.ts`), `MultiplayerTransport`, `LanWebSocketTransport`, `FirebaseRoomTransport` ve Android `PlayGamesBridge` sözleşmeleri oluşturuldu.
- **Doğrulama:** `vitest run` birim testleri (fizik, çapraz platform kayıt birleştirme, Co-op protokol) ve `npm run build` (TypeScript + Vite üretim derlemesi) kontrol edildi.

---

## Faz Bazlı Yol Haritası (Yeni Sohbetlerde Sırayla İlerlenecek)

### Faz 1.5 — Oynanış Hissi & Sanat Cilası *(Önerilen sıradaki adım)*
- [ ] Kendi bilgisayarında `npm run dev` ile Bölüm 1'i ve Gamepad'i bizzat test et; zıplama/kilo/hız parametrelerini hissederek ince ayarla.
- [ ] Menüde tam Gamepad D-Pad + A/B gezinmesi ve inişlerde Gamepad titreşimi (`vibrationActuator`).
- [ ] Kedi yürüyüş/zıplama/düşüş karelerini daha da yumuşatmak veya el çizimi sprite katmanı eklemek.
- [ ] Co-op'ta 2 kedilik etkileşim (ör. ağır kedi tahterevalliye basınca hafif kedinin yüksek çatıya fırlaması).

### Faz 2 — Hikaye Genişletme & Çapraz Platform Bulut Kayıt
- [ ] **Bölüm 02 (Sisli Çarşı Üstü — rüzgâr mekaniği)** ve **Bölüm 03 (Cam Sera Kulesi — ağırlık asansörleri)** haritaları.
- [ ] Yeni Firebase projesi (`mino-rooftop`) + Google Giriş + Firestore `users/{uid}/saves/main` canlı bağlantısı (Android ↔ Web ↔ Windows kaldığın yerden devam testi).

### Faz 3 — Gerçek Online Co-op (Firebase + WebRTC) ve LAN Host
- [ ] `FirebaseRoomTransport` içine RTDB oda sinyalleşmesi + WebRTC DataChannel senkronizasyonu.
- [ ] Mama/konserve toplama ve kontrol noktası senkron paketlerinin çift yönlü işlenmesi.
- [ ] Aynı Wi-Fi LAN Co-op için yerel WebSocket host aracı.

### Faz 4 — 3 Platform Paketleme & Yayın
- [ ] Web (Vercel canlı demo + PWA ikonu).
- [ ] Android (`android/` Capacitor veya Kotlin WebView + **Play Games Services v2** giriş/arkadaş daveti + Play Store kapalı test).
- [ ] Windows (`windows/` Tauri v2 `.exe` paketi).
