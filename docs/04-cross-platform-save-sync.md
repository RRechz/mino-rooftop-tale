# 04 — Çapraz Platform Bulut Kayıt ve Kaldığın Yerden Devam (Android ↔ Web ↔ Windows)

## Hedef Deneyim
Kullanıcı telefonu kapatıp tarayıcıyı açtığında veya oradan kapatıp Windows uygulamasına geçtiğinde **aynı bölümde, aynı kontrol noktasında, aynı kilo/mama/skor/kostüm ilerlemesiyle** kesintisiz devam edebilmelidir.

## Mevcut Temel (`src/save/`)
1. **`src/save/saveTypes.ts`:**
   - `SaveEnvelope`: `{ schemaVersion: 1, revision, updatedAt, lastPlatform ("web" | "android" | "windows"), state }`.
   - `detectPlatform()`: Android Bridge/Capacitor, Windows Tauri/Electron veya Web ortamını otomatik algılar.
2. **`src/save/saveManager.ts`:**
   - Her kontrol noktasında (`onCheckpointReached`), duraklatmada ve sekme/uygulama arka plana alındığında (`visibilitychange`, `pagehide`) yerel kaydı (`localStorage`) revizyon artırarak yazar.
   - `mergeSaveEnvelopes(local, remote)`: Çevrimdışı/çevrimiçi çakışmalarda daha yüksek `revision` (eşitse daha yeni `updatedAt`) olan kaydın aktif kontrol noktasını alırken `completedChapters`, `unlockedCoats` ve `endlessBestScore` alanlarını **monotonik birleştirir** — böylece hiçbir cihazda kazanılan başarımlar silinmez.
3. **`src/save/firebaseSave.ts`:**
   - `.env` içinde `VITE_FIREBASE_API_KEY` ve `VITE_FIREBASE_PROJECT_ID` tanımlandığında devreye girmek üzere `CloudSaveProvider` sözleşmesi hazırdır.

## Canlı Firebase Kurulum Planı (Faz 2)
### 1. Ortak Kimlik (Tek Hesap = 3 Platform)
- **Web & Windows:** Firebase Auth → **Google ile Giriş Yap**.
- **Android:** **Google Play Games Services v2** ile sessiz giriş → alınan `serverAuthCode` veya Google hesabı bağlantısıyla aynı Firebase `uid` oturumuna bağlanma.
- Misafir oynayan kullanıcı önce `localStorage` ile başlar; giriş yaptığında `SaveManager.syncWithCloud(uid)` yerel ilerlemeyi bulutla kayıpsız birleştirir.

### 2. Firestore Belge Şeması
- Yol: `users/{uid}/saves/main`
- İçerik: doğrudan `SaveEnvelope` JSON yapısı.
- **Güvenlik Kuralı (taslak):** Yalnızca `request.auth != null && request.auth.uid == uid` kullanıcısı okuyup yazabilir; `schemaVersion == 1`, `revision >= resource.data.revision` (geriye dönük üzerine yazma koruması) ve maksimum belge boyutu (`<= 16 KB`) doğrulanır.

### 3. Doğrulama Durumu
- Android → Web → Windows birleştirme ve kaldığın yerden devam senaryoları `src/tests/saveManager.test.ts` içinde birim testlerle doğrulandı.
- Gerçek Firebase projesi ve Auth bağlantısı Faz 2'de eklenecektir.
