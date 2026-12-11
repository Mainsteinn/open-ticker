# The page calls these methods by name through the JavaScript bridge.
-keepclassmembers class dev.mainstein.openticker.AppBridge {
    @android.webkit.JavascriptInterface <methods>;
}
# Strip logging from release builds.
-assumenosideeffects class android.util.Log {
    public static *** v(...);
    public static *** d(...);
    public static *** i(...);
    public static *** w(...);
    public static *** e(...);
}
-repackageclasses ''
-allowaccessmodification
