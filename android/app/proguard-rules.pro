# Keep MINO WebView JavaScript bridge methods intact under R8 minification
-keepclassmembers class com.babelsoftware.mino.PlayGamesBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface, *Annotation*

# Keep Google Play Games Services v2 classes referenced via reflection
-keep class com.google.android.gms.games.** { *; }
-dontwarn com.google.android.gms.games.**
