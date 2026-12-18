# 02 — Hikaye Modu ve Bölüm Kurgusu: *Suskun Şehir ve Son Fener* (*Stray* İlhamlı)

## Atmosfer ve Anlatım İlkesi
- **Onaylanan Hikaye Arkı:** ***Suskun Şehir ve Son Fener*** *(The Quiet City & The Last Lantern)* — *Stray* ilhamlı, **az metin / yüksek atmosfer** yaklaşımıyla anlatılan 5 bölümlük sıcak monokrom bir çatı yolculuğu.
- Uzun diyalog kutuları yerine çatı tabelaları, sönen pencereler, rüzgârla savrulan toz zerrecikleri, fener kontrol noktaları ve altta beliren tek cümlelik sessiz çevresel fısıltılar (`#story-caption`) hikayeyi taşır.
- **Hikaye Çekirdeği:** Şehirdeki tüm ışıklar bir gece ansızın sustuğunda ev kedisi **Mino** yüksek çatıların arasında uyanır. Uzaktaki sisin tepesinde hâlâ sıcak yanan tek bir tavan arası penceresi vardır. Hayatta kalmak ve engelleri aşmak için mama ve kedi konservesi yemeli, ama eve uzanan yüksek boşlukları atlamak için ağırlığını sürekli dengede tutmalıdır (*"Yemek istiyorum. Ama o zaman zıplayamıyorum."*).
- **Online, LAN & Yerel Co-op Hikaye:** İkinci oyuncu sokak kedisi **Sora** olarak yolculuğa katılır. Aynı bölümler, çift yönlü senkronize kontrol noktaları, paylaşımlı mama/cam kırılmaları ve iki kedilik karşı-ağırlık bulmacaları birlikte oynanır.

## 5 Bölümlük Hikaye Arkı (`src/story/chapters.ts` + `chapter2.ts`–`chapter5.ts`)

| Bölüm | Kimlik & Ad | Ana Mekanik & Oynanış Odağı | Anlatım Vurgusu |
| --- | --- | --- | --- |
| **Bölüm 01** | `ch1-silent-rooftops` · **Sessiz Çatılar** | Temel koş/zıpla, ilk kibble & kedi konservesi, kırılgan çatı camı + gizli tavan arası, kilo yakma patlaması (`Shift`/`B`), 2 fener kontrol noktası. | Mino suskun çatılarda uyanır; uzaktaki sıcak pencereyi ve başka bir kedinin (Sora) silüetini ilk kez fark eder. |
| **Bölüm 02** | `ch2-rain-market` · **Sisli Çarşı Üstü** | Karşı rüzgâr koridorları (`WindZone` — ağır `%68+` kedi rüzgâra direnir), yükselme akımları (hafif kedi süzülür), yaylı çarşı tenteleri (`awning`), gizli cam altı depo. | Terk edilmiş çarşı çatılarında Sora'nın bıraktığı yarım konserve ilk güven işaretini verir. |
| **Bölüm 03** | `ch3-glass-greenhouse` · **Cam Sera Kulesi** | Karşı-ağırlık asansörleri (`lift` + `linkedPlatformId` — tek oyunculuda ağırlık+koşu zamanlaması, Co-op'ta 1 ağır + 1 hafif kedi iş birliği), kırılgan sera camları. | Eski bir fener eskizi, evin yolunun kulenin tepesindeki anten sırtından geçtiğini gösterir. |
| **Bölüm 04** | `ch4-antenna-ridge` · **Anten Sırtı** | Fırtına zirvesi: yüksek anten köprüleri (`bridge`), şiddetli yan rüzgâr ve dikey akımlar (`WindZone`), yaylı tenteler ve kırılgan kısayollar. | Fırtınada uzaktaki sıcak pencere titreşip kaybolurken Sora'nın feneri yolu yeniden aydınlatır. |
| **Bölüm 05** | `ch5-warm-window` · **Sıcak Pencere** | Şafak sükûnetinde final tırmanışı: asansör, tente ve hafif rüzgârın uyumlu birleşimi; son uçurumun hemen önünde karşı konulmaz konserve ziyafeti ikilemi. | *"Yemek istiyorum. Ama eve ulaşmak için zıplamam gerek."* Mino son atlayışı yapar, sıcak pencerenin eşiğinde durup Sora'yı içeri davet eder. |

## Bölüm 1 Harita Yapısı (`createChapter1()`)
1. Başlangıç terası (`r1`) → ilk kibble yayı → `MINO` tabelalı çatı (`r2`).
2. Yüksek boru köprüsü (`b1`, hafifken kolay ulaşılır).
3. İlk Kedi Konservesi (`can1`) + **Kontrol Noktası 1: Su Kulesi Terası (`cp-1`)**.
4. **Kırılgan Çatı Camı (`frag1`):** Ağır kedi (`>=68%`) veya sert düşüşle (`S`/`↓`/`DÜŞ`) kırılarak alt gizli tavan arasına (`r4-secret`, bonus `can2`) düşülür; yan borudan (`b-escape`) ana rotaya dönülür.
5. Yükselen çatı serisi (`r5` → `b2`) — kilo yakma patlamasının (`Shift` / `B` / `YAK`) parladığı kısım.
6. **Kontrol Noktası 2: Anten Köprüsü (`cp-2`)** → son konserve & atlayış → **Ev Penceresi (`r8-goal`)**.

## Tüy Gardırobu & İlerleme Ödülleri (`SaveManager` + `GameRenderer`)
Dört sıcak monokrom Bauhaus tüy stili çapraz platform kayıtla açılır ve ana menüden anında önizlenebilir:
- **`tuxedo` (Smokin / Mino):** Başlangıçtan itibaren açık.
- **`calico-mono` (Alacalı / Sora):** Bölüm 01 tamamlanınca açılır.
- **`tabby` (Tekir):** Bölüm 02 tamamlanınca (veya Sonsuz Çatılar `350+` skorla) açılır.
- **`van` (Van):** Bölüm 03 tamamlanınca (veya Sonsuz Çatılar `700+` skorla) açılır.

## Bölüm Seçimi & Sonsuz Çatılar
- Ana menüdeki **Bölüm Seçimi** hapları `STORY_ARC` listesinden dinamik üretilir; tamamlanan bölümler `✓` ile işaretlenir, yeni bölümler `MinoGameEngine`'e enjekte edilen `chapterLoader` üzerinden yüklenir.
- **Sonsuz Çatılar (`generateEndlessSegment`):** Hikaye ritmini ve kilo risk-ödül dengesini koruyan prosedürel çatı akışı sunar; yüksek skorlar tüm platformlar arasında senkronize edilir.
