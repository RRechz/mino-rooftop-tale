# 01 — Oyun Tasarımı, Görsel Dil ve Fizik Mekanikleri

## Konsept Referansı ve Özgün Kimlik
- **Ana kanca:** *"Yemek istiyorum. Ama o zaman zıplayamıyorum."*
- **Özgün kimlik:** Referans konsept sayfasındaki 6 renkli sıcak monokrom estetik, üst HUD yerleşimi (`WEIGHT` çubuğu + `%`, sağda mama sayacı ve duraklat simgesi), 3 kilo durumu ve 2 ana yiyecek (kuru mama + kedi konservesi) korunurken karakter adları (**Mino** ve Co-op eşi **Sora**), çatı tabelaları ve hikaye evreni tamamen özgün kurulmuştur.

## 6 Renkli Sıcak Monokrom Palet (`src/engine/palette.ts`)
| Token | Hex | Kullanım |
| --- | --- | --- |
| `cream` | `#F6F4EE` | Gökyüzü, kedi ana gövdesi, HUD yüzeyi |
| `mist` | `#E6E1D7` | Uzak şehir silüetleri, pencereler, çubuk zemini |
| `taupe` | `#BEBBAD` | Orta katman binalar, ikincil kenarlıklar |
| `slate` | `#777777` | Kırılgan çatı camları, yardımcı metinler, hareket çizgileri |
| `graphite` | `#333333` | Ana çatı gövdeleri, mama taneleri |
| `ink` | `#111111` | Konturlar, kedi lekeleri, korkuluklar, dolgu çubuğu |

## Kilo-Tabanlı Fizik Sistemi (`src/engine/physics.ts`)
| Kilo Aralığı | Durum | Zıplama & Hız | Skor Çarpanı | Özel Yetenek |
| --- | --- | --- | --- | --- |
| `0% – 34%` | **HAFİF** (`light`) | En yüksek zıplama (`655 px/s`), en çevik koşu | `×1` | Yüksek boru köprülere rahat erişim, kırılgan camdan düşmeden geçme |
| `35% – 69%` | **NORMAL** (`normal`) | Dengeli zıplama ve iniş | `×2` | `S/↓` sert düşüşle (`>=45%`) kırılgan cam kırabilme |
| `70% – 100%` | **AĞIR** (`heavy`) | Kısa zıplama (`415 px/s`), yüksek yerçekimi, sert tok iniş | `×3` | **Otomatik kırılgan çatı camı kırma** (gizli odalar + bonus konserveler), güçlü ekran titremesi |

## Taktiksel Kontrol (Oyuncunun Tıkanmaması İçin)
- **Pasif & hareketli kilo yakma:** Koştukça kilo yavaşça erir.
- **Kilo Yakma Patlaması (Zoomies Dash — `Shift` / `B` / `○` / `YAK`):** Anında `%11` kilo yakıp öne atılır; fazla ağırlaşan oyuncu bir sonraki geniş boşluğa gelmeden kendini hafifletebilir.
- **Değişken zıplama + Coyote Time + Jump Buffer:** Kısa basış alçak, uzun basış tam zıplama; çatı kenarından milisaniye geç basıldığında bile akıcı tepki verir.

## Yiyecekler
- **Kuru Mama (`kibble`):** `+5%` kilo, `+10 × çarpan` puan.
- **Kedi Konservesi (`can`):** `+18%` kilo, `+50 × çarpan` puan, üstünde parıltı çizgileri ve kedi rozeti.

## Ses Sistemi (`src/engine/audio.ts`)
- Sıfır harici ses dosyası bağımlılığı; Web Audio API ile ağırlığa göre tizleşen/kalınlaşan zıplama, tok iniş, mama çıtırtısı, konserve akoru, cam kırılması ve fener kontrol noktası sesi üretilir.

## Sonraki İyileştirmeler
- Özel elle çizilmiş yüksek çözünürlüklü PNG/SVG sprite sheet opsiyonu (mevcut prosedürel Canvas kediye alternatif veya geliştirme).
- Rüzgâr bölgeleri (Ağır kedi savrulmaz, hafif kedi sürüklenir).
- Açılabilir kedi kürkleri (`tuxedo`, `tabby`, `calico`, `van`).
