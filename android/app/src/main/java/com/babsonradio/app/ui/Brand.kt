package com.babsonradio.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import com.babsonradio.app.R
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** Brand tokens from shared-screen-spec section 1 (guidelines win on conflict). One place to change them; later read from design/tokens.json. */
object Tok {
    val bgLight = Color(0xFFF5F0E8); val bgDark = Color(0xFF14110D)
    val surfaceLight = Color(0xFFFDFAF4); val surfaceDark = Color(0xFF1D1D1A)
    val textLight = Color(0xFF1A1710); val textDark = Color(0xFFEFE9D6)
    val subLight = Color(0xFF6A6258); val subDark = Color(0xFFB1AA94)
    val greenLight = Color(0xFF0B6B47)          // light-mode highlight (Dec 13)
    val greenDark = Color(0xFF6FCF93)           // Radio green on dark (guidelines)
    val lcdGreen = Color(0xFF70EE86)            // lit glass only: EQ, LEDs
    val orange = Color(0xFFEE5A24)              // sparing: one element per page
    val red = Color(0xFFC8302A)                 // ON AIR and errors only
    val yellow = Color(0xFFE8C838)
    // Library category tiles (Dec 13)
    val news = Color(0xFFDA4882); val talk = Color(0xFFDD6849); val music = Color(0xFFC4BD3D)
    val interview = Color(0xFF4A97D4); val podcast = Color(0xFFAC68D1)
    // Hardware palette (oak, leather, steel)
    val oakDark = Color(0xFF3A2A1C); val oakMid = Color(0xFF5A4028); val oakLight = Color(0xFF8A6A44)
    val leather = Color(0xFF1B1A19); val leatherEdge = Color(0xFF0C0B0A)
    val steelHi = Color(0xFFE6E8EA); val steelLo = Color(0xFF9AA0A6); val steelEdge = Color(0xFF5B6066)
}

@Composable fun libraryColor(id: String): Color = when (id) {
    "news" -> Tok.news; "talk" -> Tok.talk; "music" -> Tok.music; "interview" -> Tok.interview; "podcast" -> Tok.podcast
    else -> MaterialTheme.colorScheme.primary
}

/** Dark text on the yellow Music tile, white on the rest (spec: flat yellow needs dark text). */
fun libraryOnColor(id: String): Color = if (id == "music") Color(0xFF1A1710) else Color.White

// Barlow (body) and Barlow Condensed (headings), copied from the iOS app's Fonts folder into res/font.
val BodyFont: FontFamily = FontFamily(
    Font(R.font.barlow_regular, FontWeight.Normal), Font(R.font.barlow_medium, FontWeight.Medium),
    Font(R.font.barlow_semibold, FontWeight.SemiBold), Font(R.font.barlow_bold, FontWeight.Bold),
)
val HeadFont: FontFamily = FontFamily(
    Font(R.font.barlowcondensed_semibold, FontWeight.Normal), Font(R.font.barlowcondensed_semibold, FontWeight.SemiBold),
    Font(R.font.barlowcondensed_bold, FontWeight.Bold),
)

val BrTypography = Typography(
    headlineLarge = TextStyle(fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 32.sp),
    headlineMedium = TextStyle(fontFamily = HeadFont, fontWeight = FontWeight.Bold, fontSize = 26.sp),
    titleLarge = TextStyle(fontFamily = HeadFont, fontWeight = FontWeight.SemiBold, fontSize = 22.sp),
    titleMedium = TextStyle(fontFamily = HeadFont, fontWeight = FontWeight.SemiBold, fontSize = 18.sp),
    bodyLarge = TextStyle(fontFamily = BodyFont, fontSize = 16.sp),
    bodyMedium = TextStyle(fontFamily = BodyFont, fontSize = 14.sp),
    bodySmall = TextStyle(fontFamily = BodyFont, fontSize = 12.sp),
    labelLarge = TextStyle(fontFamily = BodyFont, fontWeight = FontWeight.SemiBold, fontSize = 16.sp),
)

val LocalDark = staticCompositionLocalOf { true }

@Composable
fun BabsonTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val scheme = if (dark) darkColorScheme(
        primary = Tok.greenDark, onPrimary = Color(0xFF06210F), background = Tok.bgDark, onBackground = Tok.textDark,
        surface = Tok.surfaceDark, onSurface = Tok.textDark, onSurfaceVariant = Tok.subDark, error = Tok.red,
        secondary = Tok.orange, surfaceVariant = Color(0xFF2A2924), outline = Color(0xFF4A473E),
    ) else lightColorScheme(
        primary = Tok.greenLight, onPrimary = Color.White, background = Tok.bgLight, onBackground = Tok.textLight,
        surface = Tok.surfaceLight, onSurface = Tok.textLight, onSurfaceVariant = Tok.subLight, error = Tok.red,
        secondary = Tok.orange, surfaceVariant = Color(0xFFEAE3D6), outline = Color(0xFFC9BFAE),
    )
    CompositionLocalProvider(LocalDark provides dark) {
        MaterialTheme(colorScheme = scheme, typography = BrTypography, content = content)
    }
}
