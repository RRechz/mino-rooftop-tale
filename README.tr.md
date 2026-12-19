<div align="center">

# MINO — Rooftop Tale

### *"Yemek istiyorum. Ama o zaman zıplayamıyorum."*

**İstanbul'un sisli çatılarında, apartman koridorlarında, çay ocaklarında ve Arnavut kaldırımlı sokaklarında geçen, kilo fiziğine dayalı sıcak monokrom 2D kedi platform oyunu.**

[![Lisans: GPL v3](https://img.shields.io/badge/Lisans-GPLv3-111111?style=for-the-badge)](./LICENSE)
[![Platformlar](https://img.shields.io/badge/Platformlar-Web%20%7C%20Android%20%7C%20Windows-333333?style=for-the-badge)](#platformlar-ve-indirme)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-777777?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tauri v2](https://img.shields.io/badge/Windows-Tauri%20v2-333333?style=for-the-badge&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Android](https://img.shields.io/badge/Android-Kotlin%20WebView-333333?style=for-the-badge&logo=android&logoColor=white)](./android)

[English (README.md)](./README.md) · **Türkçe** · [DEMO Sürümünü İndir](https://github.com/RRechz/mino-rooftop-tale/releases/tag/DEMO)

<br />

<img src="./docs/screenshots/istanbul-dawn.png" alt="MINO — Rooftop Tale İstanbul Şafak Manzarası" width="840" />

</div>

---

## Oyun İçi Görüntüler

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/galata-rooftop.png" alt="Bölüm 01 — Galata Çatıları" />
      <p align="center"><b>Bölüm 01 · Sessiz Çatılar</b><br /><sub>Galata Kulesi, hilal manzarası, katmanlı Boğaz sisi ve 9 can göstergesi</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/karakoy-interior.png" alt="Bölüm 01 — Karaköy Apartman Koridoru" />
      <p align="center"><b>Yaşayan Bina İçleri</b><br /><sub>Karaköy apartman koridorlarına gir, komşuların fısıltılarından kesintinin sırrını öğren</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/rain-market.png" alt="Bölüm 02 — Sisli Çarşı Tente Zıplaması" />
      <p align="center"><b>Kilo Odaklı Platform Fiziği</b><br /><sub>Çarşı tentelerinden sıçra, ağırlaştığında cam çatıları kır, hafifken duvardan tırman</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/menu.png" alt="Ana Menü, Bölüm Seçimi ve Tüy Gardırobu" />
      <p align="center"><b>Bauhaus Monokrom Arayüz</b><br /><sub>5 el yapımı bölüm, 4 oynanabilir kedi cinsi, Co-op modları ve Şehir Günlüğü</sub></p>
    </td>
  </tr>
</table>

---

## MINO'yu Özel Kılan Özellikler

Katı bir **6 renkli sıcak Bauhaus monokrom palet** (`#F6F4EE`, `#E6E1D7`, `#BEBBAD`, `#777777`, `#333333`, `#111111`) ile tasarlanan **MINO — Rooftop Tale**, bir kedinin iştahını temel fizik bulmacasına dönüştürür:

- **Dinamik Kilo Fiziği (`%0 – %100`)**:
  - **Hafif (`%0–34`)**: Yüksek zıplama, çevik koşu, yüksek bina duvarlarından **tırmanış sıçrayışı (wall-slide & wall-kick)** ve güçlü tente sıçramaları.
  - **Normal (`%35–69`)**: Dengeli çatı çevikliği ve `×2` mama skor çarpanı.
  - **Ağır (`%70–100`)**: `×3` skor çarpanı, Boğaz fırtınasında rüzgâra karşı tutunma, karşı-ağırlık asansörlerini indirme ve **kırılgan cam çatıları parçalama** gücü — karşılığında komik derecede kısa bir zıplama!
  - **Kilo Yak (Zoomies Dash)**: İleri atılımla anında kilo yakıp hafifleyebilirsin.
- **9 Can & Zayıflayarak Can Yenileme**: Kediler **9 can** ile başlar. Şişmanken kilo yakarak zayıflamak, belirli bir eşiğe ulaştığında **+1 can** yeniler!
- **Cinse Göre Pati / Pençe Gücü**:
  - **Tekir**, güçlü sokak kedisi pençesiyle (`3.0` güç) sandıkları, kepenkleri parçalar ve peşine düşen köpekleri sersemletir.
  - **Alacalı (Sora)**, **Smokin (Mino)** ve **Van (Cins)** kedilerinin her biri farklı pati gücüne ve tüy desenine sahiptir.
- **Yaşayan İstanbul Dünyası**:
  - **Çatılar, bina içleri** (apartman koridorları, fırın, çay ocağı, cam sera, telsiz atölyesi) ve **Arnavut kaldırımlı sokaklar** arasında özgürce dolaş.
  - **Farklı ruh hallerindeki insanlarla** karşılaş: başından duman çıkan sinirli komşular, korkuluğa yaslanıp sigara içen dertli insanlar (yanlarında mırlayıp kendini sevdirdiğinde moralleri düzelir!), seni sevmek için peşinden koşan neşeli kedi severler ve aralarındaki sohbetlerle hikâyenin arka planını anlatan mahalle sakinleri.
  - **Sokak köpekleri** sokak seviyesinde seni kovalar — zamanlamalı pati darbesiyle püskürt ya da tentelerden çatılara kaç!
  - **Anatomik Kedi Modeli & AFK Animasyonları**: Koşarken geriye yatan kulaklar, gerçekçi patiler, durduğunda doğal 4 pati üzerinde ayakta bekleme ve uzun hareketsizlikte esneme, gezinme, temizlenme, kuyruk kovalama, uyuklama ile 2 oyunculu Co-op kedi etkileşimleri.
- **Kombo Zinciri, Yüzen Bildirimler & Şehir Günlüğü**: Peş peşe mama ve hamlelerle `×4`'e kadar kombo yap, bölüm sonunda `★–★★★` pati derecesi kazan ve keşfettiğin tüm mahalle sohbetleri ile hikâye anılarını **Şehir Günlüğü**'nde biriktir.
- **Tek Oyunculu, 2 Oyunculu Yerel Co-op, LAN & Online WebRTC**: Tek başına, aynı cihazda arkadaşınla (Mino + Sora), aynı Wi-Fi ağında LAN relay ile veya internet üzerinden Firebase WebRTC ile birlikte oyna.
- **Mobilde Akıcı 60 FPS**: Sıfır `backdrop-filter` GPU tıkanması, uyarlanabilir mobil DPR, donanım hızlandırmalı Android WebView ve stüdyo temizliğinde çevrimdışı oyun efekt sesleri.

---

## 5 Bölümlük Hikâye — *Suskun Şehir ve Son Fener*

| Bölüm | Mekân | Öne Çıkanlar |
| :--- | :--- | :--- |
| **01 · Sessiz Çatılar** | Galata ve Karaköy | Büyük Boğaz elektrik kesintisinde uyan, apartman koridoru ve sıcak fırından geç, köpekli sokaklardan tentelerle kaç. |
| **02 · Sisli Çarşı Üstü** | Yağmurlu Çarşı ve Çay Ocağı | Islak çarşı tentelerinde zıpla, çay ocağındaki dedikodulara kulak kabart ve fırtınada Sora'nın kurdelesini izle. |
| **03 · Cam Sera Kulesi** | Sırça Bahçe ve Merdivenler | Çatlak sera camlarını kır, karşı-ağırlık makaralarını kullan ve Fenerci Usta'nın gizli eskizlerini bul. |
| **04 · Anten Sırtı** | Boğaz Fırtınası ve Köprü Altı | Şiddetli rüzgârlara kilonla diren, köprü altındaki köpek sürüsünden çatı yoluna çık ve Sora'ya yetiş. |
| **05 · Sıcak Pencere** | Haliç Şafağı | Şafak ışığında Fenerci Usta'nın atölyesini tırman, son ziyafet sınavını geç ve sıcak pencereye kavuş. |
| **Sonsuz Çatılar** | Prosedürel İstanbul | Tenteler, cam çatılar, kırılabilir sandıklar, mahalle kedileri ve bekçi köpekleriyle sonsuz yüksek skor modu. |

---

## Platformlar ve İndirme

**Android** ve **Windows** için hazır **DEMO** paketleri [GitHub Releases (`DEMO`)](https://github.com/RRechz/mino-rooftop-tale/releases/tag/DEMO) sayfasında yayınlanmıştır:

| Platform | Dosya | Açıklama |
| :--- | :--- | :--- |
| **Android** | `app-debug.apk` | Tam ekran yatay Kotlin WebView uygulaması, ergonomik dokunmatik kontroller, Play Games v2 köprüsü ve gamepad desteği |
| **Windows** | `mino-rooftop-tale.exe` *(+ kurulum)* | Yerel Tauri v2 masaüstü uygulaması; tam klavye, 2P Co-op ve gamepad desteği |
| **Web (PWA)** | `npm run build` ile derlenir | Çevrimdışı çalışabilen HTML5 Canvas 2D + Web Audio PWA |

---

## Kontroller

| Eylem | 1. Oyuncu (Klavye) | 2. Oyuncu (Co-op) | Gamepad | Mobil Dokunmatik |
| :--- | :--- | :--- | :--- | :--- |
| **Hareket** | `A` / `D` veya `←` / `→` | `←` / `→` | Sol Analog / D-Pad | Kaydırmalı D-Pad (`◀ ▶`) |
| **Zıpla / Duvar Tırmanışı** | `Boşluk` / `W` / `↑` | `↑` | `A` / `×` | `ZIPLA` |
| **Pati / Pençe At** | `F` / `J` / `X` | `H` / `Enter` | `X` / `□` | `PATİ` |
| **Miyavla** | `M` / `Q` | `N` / `O` | `Y` / `△` | `MİYAV` |
| **Kilo Yak (Atılım)** | `Shift` | `Sağ Shift` | `B` / `○` / `RB` | `YAK` |
| **Sert Düş (Slam)** | `S` / `↓` (havada) | `↓` (havada) | `LT` / Aşağı | `DÜŞ ↓` |
| **Duraklat / Tam Ekran** | `Esc` / `F11` | — | `Start` | `⏸` butonu |

---

## Teknoloji ve Proje Yapısı

```text
MinoGame/
├── src/
│   ├── engine/          # Fizik, 60fps Canvas 2D motoru, İstanbul arka planı, kedi modeli, dünya YZ, ses
│   ├── story/           # 5 el yapımı hikâye bölümü + prosedürel Sonsuz Mod üreticisi
│   ├── net/             # Yerel test, LAN WebSocket, Firebase WebRTC P2P ve Play Games köprüsü
│   ├── save/            # Çapraz platform kayıt yöneticisi (localStorage + Firebase Cloud)
│   └── tests/           # 92 Vitest birim testi (fizik, bölüm ulaşılabilirliği, render, LAN relay)
├── public/audio/        # Stüdyo temizliğinde çevrimdışı oyun efekt sesleri ve kaynakça
├── android/             # Kotlin + Gradle Android WebView projesi
├── src-tauri/           # Rust Tauri v2 Windows masaüstü projesi
├── server/              # Aynı Wi-Fi için hafif LAN WebSocket sunucusu (`npm run lan-relay`)
└── docs/screenshots/    # Oyun içi ekran görüntüleri
```

---

## Yerel Geliştirme ve Derleme

### Gereksinimler
- **Node.js 20+**
- **Rust ve Cargo** (Windows Tauri derlemesi için)
- **JDK 17+ ve Android SDK** (Android APK derlemesi için)

### Komutlar

```bash
# Bağımlılıkları kur
npm install

# Web geliştirme sunucusunu başlat (http://localhost:5173)
npm run dev

# Tip kontrolü ve 92 birim testini çalıştır
npm run typecheck
npm test

# Web üretim derlemesi
npm run build

# Web derlemesini Android'e aktar ve Debug APK derle
npm run android:sync
cd android && ./gradlew :app:assembleDebug

# Windows masaüstü (.exe) uygulamasını derle (Tauri v2)
npx @tauri-apps/cli@2 build

# İsteğe bağlı aynı Wi-Fi LAN Co-op sunucusunu başlat
npm run lan-relay
```

---

## Lisans

Bu proje **GNU Genel Kamu Lisansı v3.0 (GPL-3.0)** kapsamında özgür ve açık kaynaklı bir yazılımdır.
Lisans metninin tamamı için [LICENSE](./LICENSE) dosyasına, ses kaynakçası için [public/audio/CREDITS.md](./public/audio/CREDITS.md) dosyasına göz atabilirsiniz.
