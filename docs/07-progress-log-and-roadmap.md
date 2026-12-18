# 07 — İlerleme Kaydı ve Kontrollü Yol Haritası

> **Kapsam Disiplini Notu:** Bu proje *AirNote* gibi 80 bin satırlık tek blokta boğulmamak için **küçük, oynanabilir ve test edilebilir fazlara** bölünmüştür. Her dalga derleme, tip kontrolü ve otomatik testlerden geçerek ana dala birleştirilir.

## İlerleme Kaydı

### 18 Aralık 2026 — Faz 0 & Faz 1 Temeli (Tamamlandı)
- Bağımsız TypeScript + Vite + HTML5 Canvas 2D + Vitest projesi kuruldu.
- 6 renkli sıcak monokrom palet, parallax şehir çatıları, 3 kilo durumlu (Hafif/Normal/Ağır) kedi fiziği, kuru mama + konserve, kırılgan çatı camı, kilo yakma patlaması, klavye/dokunmatik/Gamepad desteği, Bölüm 01 ve Sonsuz Çatılar prototipi oluşturuldu.

### 18 Aralık 2026 — Dalga 1: Sanat, Fizik, Gerçek Ağ/Bulut & 3-Platform Kabukları (Tamamlandı & Birleştirildi)
- **Görsel Sanat & Sıcak Ses (`art-polish`):**
  - `src/engine/renderer.ts`: Bauhaus konsept sayfasına sadık kilo morfu (Hafif/Normal/Ağır), animasyon duruşları (`idle`, `run`, `jump`, `fall`, `slam`), 4 tüy stili (`tuxedo`, `calico-mono`, `tabby`, `van`), 3 katmanlı monokrom şehir silüeti, çatı detayları, ekran dışı Co-op kedi yön oku, `drawMarketAwning`, `drawCounterweightLift` ve `drawWindZone` görselleştirmesi.
  - `src/engine/audio.ts`: Düşük geçiren sıcak filtreli Web Audio foley motoru, ağırlıkla ölçeklenen `playStep(weight)` pati adımları ve açılıp kapatılabilen pentatonik gece rüzgârı ambiyansı (`toggleAmbient`).
- **Mekanikler & Gamepad Deneyimi (`mechanics-gamepad`):**
  - `src/engine/physics.ts` & `types.ts`: Rüzgâr bölgeleri (`WindZone` — ağırlığa göre direnç), yaylı çarşı tenteleri (`awning` + sert düşüşle süper sıçrama) ve ağırlıkla tetiklenen bağlantılı karşı-ağırlık asansörleri (`lift` + `linkedPlatformId`, 2 kedilik toplam ağırlık desteği).
  - `src/engine/input.ts` & `src/engine/menuNav.ts`: Çift motorlu Gamepad titreşimi (`triggerInputRumble`), dokunmatik `slam`, `sampleMenuNav()` ve tam D-Pad + A/B menü gezintisi için `MenuFocusController`.
- **Gerçek Bulut Kayıt, Online/LAN Co-op & Güvenlik (`net-cloud-save` + `firestore.rules`):**
  - `firestore.rules`: Kullanıcıya özel sıkı Firestore güvenlik kuralları ve monoton revizyon doğrulaması.
  - `src/save/firebaseSave.ts` & `saveManager.ts`: Sıfır bağımlılıklı Firestore REST v1 `SaveEnvelope` istemcisi, çevrimdışı bekleyen senkronizasyon bayrağı (`hasPendingCloudSync`) ve `importJson()` doğrulamalı birleştirme.
  - `src/net/protocol.ts`, `firebaseRoom.ts`, `lanTransport.ts`, `server/lan-relay.mjs`: 60 FPS `RemoteCatInterpolator`, genişletilmiş `CoopPacket` (`fragile_break`, `chapter_sync`, `ping`/`pong`), sıfır sürekli maliyetli Firebase RTDB sinyalleşme + WebRTC `RTCDataChannel` P2P ve sıfır bağımlılıklı RFC 6455 Node LAN relay sunucusu (port `48910`).
- **3-Platform Yerel Kabuklar (`platform-shells`):**
  - **Web PWA:** `public/icon.svg`, `public/manifest.webmanifest` ve çevrimdışı öncelikli `public/sw.js` Service Worker.
  - **Android (Kotlin + Play Games v2):** `android/` Gradle projesi (`com.babelsoftware.mino`), çevrimdışı `WebViewAssetLoader`, `PlayGamesBridge.kt`, `mino://join` & `https://mino.babelsoftware.app/join` derin bağlantıları, tam ekran yatay mod ve `scripts/sync-android-assets.mjs`.
  - **Windows (Tauri v2):** `src-tauri/` Rust kabuğu (`get_local_lan_ips` ve `toggle_fullscreen` komutları + Bauhaus uygulama ikonları).

### 18 Aralık 2026 — Dalga 2: 5 Bölümlük Hikaye Arkı & Tam 3-Platform Uygulama Entegrasyonu (Tamamlandı)
- **Hikaye Genişletme (`story-chapters`):** Onaylanan ***Suskun Şehir ve Son Fener*** arkı doğrultusunda Bölüm 02 (*Sisli Çarşı Üstü*), Bölüm 03 (*Cam Sera Kulesi*), Bölüm 04 (*Anten Sırtı*) ve Bölüm 05 (*Sıcak Pencere*) haritaları ve bölüm doğrulama testleri.
- **Tam Oyun & 3-Platform UX Entegrasyonu (`app-integration`):**
  - `src/engine/gameLoop.ts`: `windZones` render bağlantısı, hız/ağırlık tabanlı `playStep(cat.weight)` adım temposu, `chapterId`/`coatStyle`/`chapterLoader` desteği, `RemoteCatInterpolator` ile akıcı 60 FPS uzak kedi hareketi ve çift yönlü idempotent `CoopPacket` senkronizasyonu (`collect`, `checkpoint`, `fragile_break`, `chapter_sync`, `chapter_complete`).
  - `src/net/playGamesBridge.ts`: Android yerel paylaşım ekranının (`bridge.shareInvite`) Play Games App ID yer tutucu olsa bile çalışması sağlandı.
  - `index.html`, `src/style.css`, `src/main.ts`: SVG favicon + PWA Service Worker kaydı, HUD ambiyans ses düğmesi, dokunmatik `DÜŞ ↓` (SLAM) düğmesi, dinamik **Bölüm Seçimi** hapları, **Tüy Gardırobu** (4 monokrom tüy + kilit açma), `MenuFocusController` ile tam Gamepad menü gezintisi (`.gamepad-focus`), 3 modlu **Online WebRTC / Aynı Wi-Fi LAN / Yerel Test** paneli (Tauri LAN IPv4 önerisi + `Davet Paylaş`), **JSON İçe Aktar** + `BULUT BEKLİYOR` rozeti, Android `mino:back` / `mino:invite` olayları ve Windows Tauri `F11` tam ekran kısayolu.
  - `package.json`: `lan-relay`, `android:sync` ve `tauri:check` betikleri eklendi.

### 19 Aralık 2026 — Dalga 3: Canlı İstanbul, Gelişmiş Kedi Modeli, 9 Can & Genişletilmiş Hikâye (Tamamlandı & Birleştirildi)
- **Kedi Modeli, Gerçek Patiler, AFK & Prosedürel Ses (`cat-audio`):**
  - `src/engine/catRenderer.ts`: Bütünleşik Muchineko-tarzı yumuşak armut silüeti, koşarken hıza göre geriye yatan kulaklar, eklemli gerçek kedi patileri (parmak yarığı ve pati yastıkları), zengin AFK döngüsü (`sit`, `groom`, `stretch`, `sleep` + `z Z z`, `tailchase`, platform sınırına kilitli `pace`), 2P Co-op burun/tımar etkileşimi (`coop_boop`, `coop_groom`), ırk gücüne göre ölçeklenen pençe yayı görseli, miyavlama ses dalgası + konuşma balonu ve `+1 CAN` iyileşme halkası.
  - `src/engine/audio.ts`: Çift formant filtreli prosedürel `playMeow(weight, variant)`, `playPurr()`, ırk-ölçekli `playSwipe(power)`, `playDogBark()`, `playHurt()`, `playHealLife()` ve `playComfort()`.
- **İstanbul Manzaraları & Doğal Katmanlı Sis (`istanbul-fog`):**
  - `src/engine/backdropRenderer.ts`: Tüm dairesel/eliptik sis parçaları kaldırıldı; yerine çok frekanslı sinüs konturlu, yumuşak dikey geçişli doğal kıyı sisi şeritleri (`drawStratifiedFogRibbon`) ve kıvrımlı baca dumanları getirildi. Parallax ufukta **Galata Kulesi**, **Tarihi Yarımada camileri**, **Boğaziçi Köprüsü**, **Kız Kulesi**, **Şehir Hatları vapuru** ve süzülen **martılar** yer alıyor.
- **9 Can, Zayıflayarak İyileşme, Pençe Gücü & Canlı Şehir AI (`living-world`):**
  - `src/engine/physics.ts`, `input.ts`, `worldSim.ts`, `worldRenderer.ts`: 9 can + şişmanken (`>= %50`) kilo yaktıkça can yenileme (`fatBurnHealProgress`), `Tekir (3.0)` vs `Alacalı (2.0)` vs `Smokin (1.4)` vs `Van (1.0)` pati/pençe gücü, kırılabilir engeller, bina içi kesit odaları, Arnavut kaldırımlı sokaklar, sinirli/dertli sigara içen/mutlu kovalayan/meraklı insan NPC'leri, durup dinlenebilen çok satırlı kalabalık diyalogları, mahalle kedileri ve çatılara kaçılabilen sokak köpekleri.
- **Genişletilmiş 5 Bölüm (`epic-chapters`):**
  - `src/story/chapters.ts`, `chapter2.ts`..`chapter5.ts`: Her bölüm `6560–8020px` uzunluğa ve 3–4 kontrol noktasına çıkarıldı; çatılar, bina içi odalar (fırın, çay ocağı, sera atriyumu, radyo/saatçi atölyeleri) ve köpek kovalamacalı sokaklar + opsiyonel çatı kaçış rotaları eklendi.
- **Doğrulama:** `tsc --noEmit` (0 hata), Vitest **91/91** test geçti (9 dosya), Web `vite build`, Android `android:sync` + APK, Windows Tauri `cargo check` ve canlı tarayıcı görsel QA (0 konsol hatası) geçti.

---

## Sıradaki Yayın & Canlı Doğrulama Adımları

### Faz 3 — Birebir Oynanış Testi & İnce Ayar
- [ ] `npm run dev` ile Bölüm 01–05'i klavye ve Gamepad ile bizzat oynayıp zıplama, rüzgâr, tente ve asansör temposunu ince ayarla.
- [ ] Aynı Wi-Fi üzerinde `npm run lan-relay` ile Windows ↔ Android 2 oyunculu LAN Co-op oturumunu canlı test et.

### Faz 4 — Canlı Firebase & 3-Platform Mağaza Paketleme
- [ ] Firebase projesini (`mino-rooftop`) `.env` içine bağlayıp Firestore `firestore.rules` ve RTDB oda kurallarını yayınla; Android ↔ Web ↔ Windows bulut kayıt devamlılığını doğrula.
- [ ] **Web:** Vercel / Cloudflare Pages PWA yayını (`npm run build`).
- [ ] **Android:** `android/app/src/main/res/values/strings.xml` içine gerçek Play Games Services v2 `APP_ID` gir, `npm run android:sync` ile paketleyip Play Console kapalı testine yükle.
- [ ] **Windows:** `npm run tauri:check` ve `tauri build` ile imzalı `.exe` / `.msi` kurulum paketini üret.
