# 02 — Hikaye Modu ve Bölüm Kurgusu (*Stray* İlhamlı)

## Atmosfer ve Anlatım İlkesi
- *Stray* gibi **az metin, yüksek atmosfer** yaklaşımı kullanılır: Uzun diyalog kutuları yerine oyuncu çatıdaki ipuçlarından, sönen pencerelerden, eski tabelalardan ve altta beliren tek cümlelik sessiz fısıltılardan (`#story-caption`) hikayeyi hisseder.
- **Hikaye Çekirdeği:** Şehirdeki tüm ışıklar bir gece sustuğunda ev kedisi **Mino** yüksek çatıların arasında kaybolur. Uzakta hâlâ sıcak yanan tek bir çatı penceresi vardır. Hayatta kalmak için konserve ve mama bulmalı, ama eve giden yüksek boşlukları aşmak için ağırlığını dengede tutmalıdır.
- **Online & Yerel Co-op Hikaye:** İkinci oyuncu **Sora** adlı sokak kedisi olarak hikayeye katılır; aynı bölümler, aynı kontrol noktaları ve iki kedilik ağırlık bulmacaları birlikte oynanır.

## 5 Bölümlük Hikaye Taslağı (`src/story/chapters.ts`)

| Bölüm | Ad | Durum | Ana Mekanik & Hikaye Odağı |
| --- | --- | --- | --- |
| **Bölüm 01** | **Sessiz Çatılar** (`ch1-silent-rooftops`) | **Oynanabilir (v0.1)** | Temel koş/zıpla, ilk konserve, kırılgan çatı camı + gizli tavan arası, kilo yakma patlaması, 2 fener kontrol noktası ve ilk sıcak pencere. |
| **Bölüm 02** | **Sisli Çarşı Üstü** (`ch2-rain-market`) | Planlandı | Kaygan tenteler, rüzgâr koridorları (ağırken rüzgâra dayanma), eski mama otomatları. |
| **Bölüm 03** | **Cam Sera Kulesi** (`ch3-glass-greenhouse`) | Planlandı | Ağırlıkla çalışan mekanik karşı-ağırlık asansörleri; Co-op'ta 1 ağır + 1 hafif kedi bulmacaları. |
| **Bölüm 04** | **Anten Sırtı** (`ch4-antenna-ridge`) | Planlandı | Yüksek antenler arası uzun atlayışlar, sinyali takip eden ufak çatı fenerleri. |
| **Bölüm 05** | **Sıcak Pencere** (`ch5-warm-window`) | Planlandı | Final tırmanışı, geçmiş bölümlerin tüm mekaniklerinin birleşimi ve eve dönüş finali. |

## Bölüm 1 Harita Yapısı (`createChapter1()`)
1. Başlangıç terası (`r1`) → ilk kibble yayı → `MINO` tabelalı çatı (`r2`).
2. Yüksek boru köprüsü (`b1`, hafifken kolay ulaşılır).
3. İlk Kedi Konservesi (`can1`) + **Kontrol Noktası 1: Su Kulesi Terası (`cp-1`)**.
4. **Kırılgan Çatı Camı (`frag1`):** Ağır kedi (`>=68%`) veya sert düşüşle kırılarak alt gizli tavan arasına (`r4-secret`, bonus `can2`) düşülür; yan borudan (`b-escape`) ana rotaya dönülür.
5. Yükselen çatı serisi (`r5` → `b2`) — kilo yakma patlamasının (`Shift` / `B`) parladığı kısım.
6. **Kontrol Noktası 2: Anten Köprüsü (`cp-2`)** → son konserve & atlayış → **Ev Penceresi (`r8-goal`)**.

## Sonraki Adımlar
- Bölüm 1'e iki kedilik Co-op anahtar/asansör platformu eklenmesi (tek oyunculuda alternatif ağırlık taşı ile çözülebilir).
- Bölüm 2 (`createChapter2`) haritası, rüzgâr bölgeleri ve bölüm seçim ekranı.
