package dev.drex.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.shape.RoundedCornerShape
import dev.drex.app.R

val PlexSans = FontFamily(
    Font(R.font.ibmplexsans_regular, FontWeight.Normal),
    Font(R.font.ibmplexsans_medium, FontWeight.Medium),
    Font(R.font.ibmplexsans_semibold, FontWeight.SemiBold),
)

val PlexMono = FontFamily(
    Font(R.font.ibmplexmono_regular, FontWeight.Normal),
    Font(R.font.ibmplexmono_medium, FontWeight.Medium),
)

/** Colors Material does not name: money direction, refunds, the sample badge, the e2e segments. */
@Immutable
data class LedgerColors(
    val moneyIn: Color,
    val moneyOut: Color,
    val refund: Color,
    val sample: Color,
    val onSample: Color,
    val graph: Color,
    val segmentPrefix: Color,
    val segmentAgent: Color,
    val segmentTime: Color,
    val segmentFree: Color,
    val warning: Color,
    val warningContainer: Color,
)

private val LightLedger = LedgerColors(
    moneyIn = Color(0xFF0B7A4B),
    moneyOut = Color(0xFF1B1D22),
    refund = Color(0xFF8A5300),
    sample = Color(0xFFFFE3A8),
    onSample = Color(0xFF4A3000),
    graph = Color(0xFFCBCDC8),
    segmentPrefix = Color(0xFF8A5300),
    segmentAgent = Color(0xFF0B6E66),
    segmentTime = Color(0xFF4F5BB5),
    segmentFree = Color(0xFF5D6370),
    warning = Color(0xFF7A4B00),
    warningContainer = Color(0xFFFFF1D6),
)

private val DarkLedger = LedgerColors(
    moneyIn = Color(0xFF5ED6A0),
    moneyOut = Color(0xFFE6E8EB),
    refund = Color(0xFFF2B95C),
    sample = Color(0xFF4A3608),
    onSample = Color(0xFFFFDFA0),
    graph = Color(0xFF2E333A),
    segmentPrefix = Color(0xFFF2B95C),
    segmentAgent = Color(0xFF5FD4C4),
    segmentTime = Color(0xFFA9B4FF),
    segmentFree = Color(0xFF9AA1AC),
    warning = Color(0xFFFFD08A),
    warningContainer = Color(0xFF3A2C10),
)

private val LightScheme = lightColorScheme(
    primary = Color(0xFF0B6E66),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFCDEDE8),
    onPrimaryContainer = Color(0xFF00201D),
    secondary = Color(0xFF4A5563),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE3E6EA),
    onSecondaryContainer = Color(0xFF1B222B),
    tertiary = Color(0xFF8A5300),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFFFE3A8),
    onTertiaryContainer = Color(0xFF2C1800),
    background = Color(0xFFF7F7F4),
    onBackground = Color(0xFF16181D),
    surface = Color(0xFFF7F7F4),
    onSurface = Color(0xFF16181D),
    surfaceVariant = Color(0xFFE7E8E4),
    onSurfaceVariant = Color(0xFF5B616C),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFF1F1EE),
    surfaceContainer = Color(0xFFECECE8),
    surfaceContainerHigh = Color(0xFFE6E6E2),
    surfaceContainerHighest = Color(0xFFE0E0DC),
    outline = Color(0xFFC4C6C1),
    outlineVariant = Color(0xFFE0E1DC),
    error = Color(0xFFB3261E),
    onError = Color.White,
    errorContainer = Color(0xFFF9DEDC),
    onErrorContainer = Color(0xFF410E0B),
    inverseSurface = Color(0xFF2B2E33),
    inverseOnSurface = Color(0xFFF0F0EC),
    inversePrimary = Color(0xFF5FD4C4),
)

private val DarkScheme = darkColorScheme(
    primary = Color(0xFF5FD4C4),
    onPrimary = Color(0xFF00201D),
    primaryContainer = Color(0xFF12443F),
    onPrimaryContainer = Color(0xFFBDEFE7),
    secondary = Color(0xFFB7C0CC),
    onSecondary = Color(0xFF1F262F),
    secondaryContainer = Color(0xFF2A3038),
    onSecondaryContainer = Color(0xFFD9DEE5),
    tertiary = Color(0xFFF2B95C),
    onTertiary = Color(0xFF2C1800),
    tertiaryContainer = Color(0xFF4A3608),
    onTertiaryContainer = Color(0xFFFFDFA0),
    background = Color(0xFF0E1013),
    onBackground = Color(0xFFE6E8EB),
    surface = Color(0xFF0E1013),
    onSurface = Color(0xFFE6E8EB),
    surfaceVariant = Color(0xFF262A30),
    onSurfaceVariant = Color(0xFF9AA1AC),
    surfaceContainerLowest = Color(0xFF0A0C0E),
    surfaceContainerLow = Color(0xFF14171B),
    surfaceContainer = Color(0xFF181B20),
    surfaceContainerHigh = Color(0xFF1E2227),
    surfaceContainerHighest = Color(0xFF252A30),
    outline = Color(0xFF3A4048),
    outlineVariant = Color(0xFF262A30),
    error = Color(0xFFF2B8B5),
    onError = Color(0xFF601410),
    errorContainer = Color(0xFF8C1D18),
    onErrorContainer = Color(0xFFF9DEDC),
    inverseSurface = Color(0xFFE6E8EB),
    inverseOnSurface = Color(0xFF16181D),
    inversePrimary = Color(0xFF0B6E66),
)

private val base = Typography()
private fun TextStyle.sans() = copy(fontFamily = PlexSans)

private val AppTypography = Typography(
    displayLarge = base.displayLarge.sans(),
    displayMedium = base.displayMedium.sans(),
    displaySmall = base.displaySmall.sans(),
    headlineLarge = base.headlineLarge.sans(),
    headlineMedium = base.headlineMedium.sans().copy(fontWeight = FontWeight.Medium),
    headlineSmall = base.headlineSmall.sans().copy(fontWeight = FontWeight.Medium),
    titleLarge = base.titleLarge.sans().copy(fontWeight = FontWeight.Medium),
    titleMedium = base.titleMedium.sans().copy(fontWeight = FontWeight.Medium),
    titleSmall = base.titleSmall.sans(),
    bodyLarge = base.bodyLarge.sans(),
    bodyMedium = base.bodyMedium.sans(),
    bodySmall = base.bodySmall.sans(),
    labelLarge = base.labelLarge.sans(),
    labelMedium = base.labelMedium.sans(),
    labelSmall = base.labelSmall.sans(),
)

/** Monospace for ids, tokens and raw payloads; tabular sans for amounts. */
object Ledger {
    val colors: LedgerColors @Composable get() = LocalLedgerColors.current

    val mono = TextStyle(fontFamily = PlexMono, fontSize = 13.sp, lineHeight = 18.sp, letterSpacing = 0.sp)
    val monoSmall = TextStyle(fontFamily = PlexMono, fontSize = 12.sp, lineHeight = 16.sp, letterSpacing = 0.sp)
    val amount = TextStyle(
        fontFamily = PlexSans, fontWeight = FontWeight.Medium, fontSize = 15.sp, lineHeight = 20.sp,
        fontFeatureSettings = "tnum",
    )
    val amountSmall = TextStyle(fontFamily = PlexSans, fontSize = 12.sp, lineHeight = 16.sp, fontFeatureSettings = "tnum")
    val amountLarge = TextStyle(
        fontFamily = PlexSans, fontWeight = FontWeight.SemiBold, fontSize = 32.sp, lineHeight = 38.sp,
        fontFeatureSettings = "tnum", letterSpacing = (-0.5).sp,
    )
}

private val LocalLedgerColors = staticCompositionLocalOf { LightLedger }

private val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(6.dp),
    medium = RoundedCornerShape(10.dp),
    large = RoundedCornerShape(14.dp),
    extraLarge = RoundedCornerShape(20.dp),
)

@Composable
fun DrexTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalLedgerColors provides if (dark) DarkLedger else LightLedger) {
        MaterialTheme(
            colorScheme = if (dark) DarkScheme else LightScheme,
            typography = AppTypography,
            shapes = AppShapes,
            content = content,
        )
    }
}
