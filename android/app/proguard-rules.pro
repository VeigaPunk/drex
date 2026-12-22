# kotlinx.serialization keeps generated serializers through its own consumer rules.
# OkHttp ships its own consumer rules.

# ML Kit creates its registrars by reflection, but firebase-components keeps only the classes and
# R8 then strips their constructors: text recognition fails in the release build alone.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
