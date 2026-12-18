# 06 — 3 Platform Paketleme Rehberi (Web, Android, Windows)

Tek kod tabanından (`npm run build` → `dist/`) üç platforma paketleme mimarisi:

## 1. Web / Tarayıcı (Hemen Hazır)
- **Çalıştırma:** `npm run dev` (yerel) veya `npm run build` (`dist/` statik dosyalar).
- **Yayınlama:** Vercel / Cloudflare Pages / GitHub Pages üzerine doğrudan `dist/` yüklenir.
- **PWA:** `public/manifest.webmanifest` eklendi; telefondan veya masaüstü tarayıcıdan "Ana Ekrana Ekle / Uygulama Olarak Kur" destekler.

## 2. Android (Play Store APK / AAB + Play Games v2)
İki temiz paketleme seçeneği (ikisi de mevcut Android SDK & Gradle ortamında çalışır):
- **Önerilen: Capacitor (`@capacitor/android`)** veya **minimal Kotlin `WebView` + `WebViewAssetLoader` kabuğu (`android/`)**:
  - `dist/` çıktısı `android/app/src/main/assets/public/` içine kopyalanır (tamamen çevrimdışı açılır).
  - `screenOrientation="sensorLandscape"` + tam ekran immersif çubuklar (`WindowInsetsControllerCompat`).
  - **Gamepad:** `WebView` varsayılan olarak Bluetooth/USB Gamepad'leri `navigator.getGamepads()` içine geçirir; `MainActivity`'de geri tuşu `onBackPressedDispatcher` ile duraklatma olayına yönlendirilir.
  - **Play Games Services v2:** `com.google.android.gms:play-services-games-v2` eklenip `JavascriptInterface` (`window.MinoPlayGamesBridge`) üzerinden `src/net/playGamesBridge.ts` ile konuşur.
  - **Gelir Modeli (opsiyonel):** Ödüllü reklam (AdMob) + tek seferlik "Reklamları Kaldır" (Play Billing) yalnızca native kabuktan köprülenir; oyun çekirdeği temiz kalır.

## 3. Windows (`.exe` / `.msi`)
- **Önerilen: Tauri v2 (`windows/`)**:
  - Windows 10/11'de yerleşik **Edge WebView2** kullanır → kurulum boyutu **~4–6 MB** (Electron'un ~120 MB'ına kıyasla çok hafif).
  - `dist/` klasörünü doğrudan paketler, XInput Gamepad'leri otomatik destekler ve aynı Wi-Fi LAN Co-op için yerel WebSocket host görevini Rust tarafından kolayca çalıştırabilir.
- **Hızlı Alternatif:** Tarayıcıdan Edge/Chrome **PWA Kurulumu** (sıfır ek derleme ile bugün Windows masaüstü penceresi olarak çalışır).

## Paketleme Sırası Tavsiyesi
1. Önce **Web** sürümünde Bölüm 1 + Bölüm 2 oynanış hissini cilala (anlık yenileme, sıfır paketleme süresi).
2. Oyun gerçekten keyifli hissettirdiğinde **Android kabuğu (`android/`)** ekleyip fiziksel telefonda + Bluetooth Gamepad ile test et.
3. Ardından **Windows (`Tauri`)** paketini ve **Firebase Cloud Save / Online Co-op** bağlantısını aç.
