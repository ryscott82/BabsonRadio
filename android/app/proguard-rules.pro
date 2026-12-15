# kotlinx.serialization keeps generated serializers; the plugin ships consumer rules, these are belt and braces.
-keepattributes *Annotation*, InnerClasses
-keep,includedescriptorclasses class com.babsonradio.app.**$$serializer { *; }
-keepclassmembers class com.babsonradio.app.** { *** Companion; }
-keepclasseswithmembers class com.babsonradio.app.** { kotlinx.serialization.KSerializer serializer(...); }
