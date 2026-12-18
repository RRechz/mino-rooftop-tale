# 03 — Gamepad ve 3 Platform Kontrol Sistemi

## Mimari (`src/engine/input.ts`)
Tüm girdiler tek bir `PlayerInputState` sözleşmesinde (`moveX`, `jumpHeld`, `jumpPressed`, `burnPressed`, `slamHeld`, `pausePressed`) toplanır. Oyun fiziği girdinin klavyeden mi, dokunmatikten mi, yoksa Gamepad'den mi geldiğini bilmez.

## W3C Gamepad API Eşlemesi (Web + Android + Windows)
Modern tarayıcılar (Chrome/Edge/Firefox), **Android WebView (Bluetooth Xbox/PS/8BitDo/Backbone kolları)** ve **Windows WebView2/Tauri/Electron (XInput & DirectInput)** standart W3C Gamepad düzenini doğrudan destekler:

| Aksiyon | Gamepad (Xbox / PS / Standart) | Klavye (P1) | Klavye (P2 Yerel Co-op) | Dokunmatik |
| --- | --- | --- | --- | --- |
| Hareket | Sol Analog (`axes[0]`, deadzone `0.22`) veya D-Pad Sol/Sağ (`buttons[14/15]`) | `A/D` (tek kişide `←/→`) | `← / →` | Sol alt `←` / `→` |
| Zıpla | `A / ×` (`buttons[0]`) veya D-Pad Yukarı (`buttons[12]`) | `Boşluk` / `W` | `↑` / `Enter` | Sağ alt `ZIPLA` |
| Kilo Yak / Atıl | `B / ○` (`buttons[1]`), `X / □` (`buttons[2]`) veya `RB/R1` (`buttons[5]`) | `Sol Shift` / `E` | `Sağ Shift` / `/` | Sağ alt `YAK` |
| Sert Düşüş (Slam) | D-Pad Aşağı (`buttons[13]`), Sol Analog Aşağı (`>0.65`) veya `RT/R2` (`buttons[7]`) | `S` / `↓` | `↓` | *(sonraki fazda aşağı kaydır / düğme)* |
| Duraklat | `Start / Options` (`buttons[9]`) | `Esc` / `P` | — | Üst sağ `||` |

## Çift Gamepad & Tak-Çıkar Desteği
- `gamepadconnected` / `gamepaddisconnected` olaylarıyla anlık kol sayısı algılanır ve üst HUD'da `GAMEPAD` veya `GAMEPAD ×2` rozeti gösterilir.
- 1. kol `p1` (Mino), 2. kol `p2` (Sora) kontrolünü otomatik üstlenir.

## Android & Windows Yerel Paketleme Sırasında Dikkat Edilecekler
- **Android WebView / Capacitor:** `MainActivity` içinde `dispatchGenericMotionEvent` ve `dispatchKeyEvent` olaylarının WebView'a kesintisiz geçmesi ve Android geri tuşunun oyunu kapatmak yerine duraklatması sağlanmalı (bkz. `06-platform-packaging-web-android-windows.md`).
- **Windows Tauri/WebView2:** WebView2, Windows XInput kollarını kutudan çıktığı gibi `navigator.getGamepads()` içine aktarır; ek C++/Rust sürücüsü gerekmez.
- **Sonraki faz:** Menüde Gamepad D-Pad + A/B ile gezinme (`FocusManager`) ve isteğe bağlı titreşim (`gamepad.vibrationActuator.playEffect("dual-rumble", ...)`).
