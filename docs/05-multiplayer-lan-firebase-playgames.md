# 05 — Online Co-op (Firebase), Yerel LAN ve Play Games Davet Sistemi

## Hedef Deneyim
- **Hikaye modu ve Sonsuz mod 2 oyunculu Co-op oynanabilir** (Mino = P1, Sora = P2).
- Üç bağlantı kipi aynı `MultiplayerTransport` arayüzünü kullanır:
  1. **Yerel Aynı Cihaz Co-op (Çalışır durumda):** 2 klavye düzeni veya 2 Gamepad ile hemen oynanır.
  2. **Aynı Wi-Fi LAN Co-op (`src/net/lanTransport.ts`):** Ev/okul Wi-Fi ağında sıfır sunucu maliyetiyle düşük gecikmeli WebSocket/WebRTC bağlantısı.
  3. **Online Firebase Co-op (`src/net/firebaseRoom.ts`):** İnternet üzerinden oda kodu veya Google Play Games arkadaş davetiyle bağlanma.

## Mevcut Temel (`src/net/`)
- **`src/net/protocol.ts`:**
  - `CoopPacket`: `snapshot` (20 Hz pozisyon/hız/kilo/yön/animasyon), `collect` (mama/konserve toplama senkronizasyonu), `checkpoint` (ortak fener kaydı), `chapter_complete`.
  - `encodeCoopPacket` / `decodeCoopPacket` güvenli ayrıştırma + kilo sınır doğrulama (`0..100`) + 6 karakter okunaklı oda kodu üretici (`generateRoomCode`).
- **`src/net/transport.ts`:**
  - `MultiplayerTransport` arayüzü ve çevrimdışı testler için `LocalSimulatedTransport`.
- **`src/net/lanTransport.ts`:**
  - `LanWebSocketTransport`: `ws://<host>:48910?room=CODE&role=host|guest` üzerinden anlık snapshot aktarımı.
- **`src/net/firebaseRoom.ts`:**
  - Firebase Realtime Database + WebRTC DataChannel oda sinyalleşme adaptör iskeleti.
- **`src/net/playGamesBridge.ts`:**
  - Android Play Games Services v2 için `window.MinoPlayGamesBridge` köprü sözleşmesi, davet linki üretimi (`?room=XXXXXX`) ve uygulama açılışında davet kodunu otomatik okuma (`readInviteCodeFromUrl`).

## Gerçekçi Ağ & Maliyet Mimarisi (Faz 3)
### Neden Firebase RTDB Sinyalleşme + WebRTC P2P?
- 20 Hz oyuncu pozisyonlarını doğrudan Firestore'a yazmak pahalı ve yavaştır.
- Doğru ve neredeyse **₺0 maliyetli** yöntem:
  1. Oda kodu, SDP offer/answer ve ICE adayları **Firebase Realtime Database** (`rooms/{roomCode}`) üzerinden 2 saniyede el sıkışır.
  2. El sıkışma tamamlanınca gerçek oyun paketleri (20 Hz `snapshot`, `collect`, `checkpoint`) doğrudan **WebRTC DataChannel** (P2P, düşük gecikme) üzerinden akar — Firebase'e sürekli yazma maliyeti çıkmaz!
  3. LAN'da ise Windows/Android host uygulaması yerel `48910` portunda hafif bir WebSocket sunucusu (veya UDP keşif işareti) açar; aynı Wi-Fi'daki diğer cihazlar doğrudan bağlanır.

### Play Games Services v2 ile Arkadaş Daveti (Android)
- Google Play Games Services'ın eski gerçek-zamanlı çok oyunculu (RTMP) API'si yıllar önce kaldırıldı; **güncel resmi yol** şudur:
  1. Android yerel kabuğunda `PlayGames.getPlayersClient()` + `Friends` API ile oyuncunun Play Games kimliği ve arkadaş listesi alınır.
  2. Oda kurulduğunda `roomCode` + App Link (`https://mino.babelsoftware.app/join?room=XXXXXX`) oluşturulur ve Android Paylaşım / Play Games arkadaş daveti akışıyla gönderilir.
  3. Arkadaş linke dokunduğunda Android App Link uygulamayı doğrudan o oda koduyla açar ve Web/Windows oyuncusu da aynı oda koduyla çapraz platform katılabilir!

## Sonraki Adımlar (Faz 3)
1. Firebase RTDB + WebRTC DataChannel bağlantısını `firebaseRoom.ts` içinde canlı bağlamak.
2. `collect` ve `checkpoint` olaylarını her iki istemci arasında çift yönlü senkronize etmek (host yetkili / idempotent toplama).
3. Windows/Android için hafif gömülü LAN WebSocket host servisini eklemek.
