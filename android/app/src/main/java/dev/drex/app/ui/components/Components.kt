package dev.drex.app.ui.components

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PersistableBundle
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.TextButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.drex.app.R
import dev.drex.app.container
import dev.drex.app.data.ApiException
import dev.drex.app.data.PixRepository
import dev.drex.app.format.E2eParts
import dev.drex.app.format.Money
import dev.drex.app.model.Direction
import dev.drex.app.ui.theme.Ledger

@Composable
fun rememberRepository(): PixRepository? {
    val repo by LocalContext.current.container.repository.collectAsState()
    return repo
}

/** Persistent marker that the data on screen is the in-app sample, not a server. */
@Composable
fun SampleBadge(modifier: Modifier = Modifier) {
    Text(
        text = stringResource(R.string.sample_badge),
        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp),
        color = Ledger.colors.onSample,
        modifier = modifier
            .background(Ledger.colors.sample, RoundedCornerShape(4.dp))
            .padding(horizontal = 6.dp, vertical = 2.dp),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PixTopBar(
    title: String,
    subtitle: String? = null,
    onBack: (() -> Unit)? = null,
    monoTitle: Boolean = false,
    actions: @Composable () -> Unit = {},
) {
    val sample = rememberRepository()?.isSample == true
    TopAppBar(
        title = {
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        title,
                        style = if (monoTitle) Ledger.mono.copy(fontSize = 18.sp, fontWeight = FontWeight.Medium)
                        else MaterialTheme.typography.titleLarge,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (sample) {
                        Spacer(Modifier.width(8.dp))
                        SampleBadge()
                    }
                }
                subtitle?.let {
                    Text(
                        it,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        },
        navigationIcon = {
            if (onBack != null) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(R.string.action_back))
                }
            }
        },
        actions = { actions() },
        colors = TopAppBarDefaults.topAppBarColors(
            containerColor = MaterialTheme.colorScheme.surface,
            scrolledContainerColor = MaterialTheme.colorScheme.surfaceContainer,
        ),
    )
}

/** `+R$ 150,00` in the money-in color, `−R$ 150,00` in the ink color. */
@Composable
fun AmountText(cents: Long, direction: Direction, modifier: Modifier = Modifier, style: TextStyle = Ledger.amount) {
    Text(
        Money.signed(cents, direction),
        style = style,
        color = if (direction == Direction.IN) Ledger.colors.moneyIn else Ledger.colors.moneyOut,
        modifier = modifier,
        maxLines = 1,
    )
}

/** An e2e id with its four segments tinted: prefix · agent · UTC stamp · free part. */
@Composable
fun e2eAnnotated(id: String, spaced: Boolean = false): AnnotatedString {
    val c = Ledger.colors
    val parts = E2eParts.decode(id) ?: return AnnotatedString(id)
    val gap = if (spaced) "\u2009" else ""
    return buildAnnotatedString {
        withStyle(SpanStyle(color = c.segmentPrefix, fontWeight = FontWeight.Medium)) { append(parts.prefix) }
        append(gap)
        withStyle(SpanStyle(color = c.segmentAgent)) { append(parts.agent) }
        append(gap)
        withStyle(SpanStyle(color = c.segmentTime)) { append(parts.stamp) }
        append(gap)
        withStyle(SpanStyle(color = c.segmentFree)) { append(parts.sequence) }
    }
}

@Composable
fun E2eText(id: String, modifier: Modifier = Modifier, style: TextStyle = Ledger.mono, spaced: Boolean = false) {
    Text(e2eAnnotated(id, spaced), style = style, modifier = modifier)
}

/** A bordered monospace block with a copy button: tokens, URLs, prompts. */
@Composable
fun CopyBlock(
    value: String,
    modifier: Modifier = Modifier,
    label: String? = null,
    sensitive: Boolean = false,
    wrap: Boolean = true,
) {
    val context = LocalContext.current
    Column(modifier) {
        label?.let {
            Text(
                it,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(bottom = 4.dp),
            )
        }
        Row(
            Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surfaceContainerLow, MaterialTheme.shapes.small)
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, MaterialTheme.shapes.small)
                .padding(start = 12.dp, top = 4.dp, bottom = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SelectionContainer(Modifier.weight(1f).padding(vertical = 6.dp)) {
                if (wrap) {
                    Text(value, style = Ledger.mono)
                } else {
                    Text(value, style = Ledger.mono, maxLines = 1, modifier = Modifier.horizontalScroll(rememberScrollState()))
                }
            }
            IconButton(onClick = { copyToClipboard(context, label ?: "DREX", value, sensitive) }) {
                Icon(Icons.Outlined.ContentCopy, contentDescription = stringResource(R.string.action_copy))
            }
        }
    }
}

@Composable
fun SectionLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        // Not uppercased: labels carry names like "Pix" that must keep their case.
        text,
        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Medium),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = modifier.padding(top = 20.dp, bottom = 8.dp),
    )
}

/** A label/value row; values may be monospace (ids, documents) or tabular. */
@Composable
fun FieldRow(label: String, value: String?, mono: Boolean = false, valueContent: (@Composable () -> Unit)? = null) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 7.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.width(112.dp).padding(top = 1.dp),
        )
        Box(Modifier.weight(1f)) {
            if (valueContent != null) {
                valueContent()
            } else {
                SelectionContainer {
                    Text(
                        value ?: "—",
                        style = if (mono && value != null) Ledger.mono else MaterialTheme.typography.bodyMedium,
                        color = if (value == null) MaterialTheme.colorScheme.outline else MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
        }
    }
}

/** A grouped card surface with hairline dividers between rows. */
@Composable
fun LedgerCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) { content() }
    }
}

@Composable
fun Hairline(modifier: Modifier = Modifier) {
    HorizontalDivider(modifier, thickness = 1.dp, color = MaterialTheme.colorScheme.outlineVariant)
}

/** "read from image": the entry's text came from on-device OCR and its id deserves a second look. */
@Composable
fun OcrMarker(modifier: Modifier = Modifier, compact: Boolean = false) {
    Row(
        modifier
            .background(Ledger.colors.warningContainer, RoundedCornerShape(4.dp))
            .padding(horizontal = 5.dp, vertical = 1.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            Icons.Outlined.DocumentScanner,
            contentDescription = null,
            tint = Ledger.colors.warning,
            modifier = Modifier.size(if (compact) 11.dp else 13.dp),
        )
        Spacer(Modifier.width(3.dp))
        Text(
            stringResource(R.string.marker_ocr),
            style = MaterialTheme.typography.labelSmall.copy(fontSize = if (compact) 10.sp else 11.sp),
            color = Ledger.colors.warning,
        )
    }
}

@Composable
fun Loading(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
    }
}

/**
 * A failed load with its way out: retry, and when the stored session itself is the problem (token refused,
 * server unreachable) a way back to the sign-in screen.
 */
@Composable
fun ErrorState(error: Throwable, onRetry: (() -> Unit)?, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val api = error as? ApiException
    val refused = api?.status == 401
    val unreachable = api?.code == ApiException.NETWORK
    Column(
        modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(12.dp))
        Text(errorMessage(error), style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
        if (unreachable) {
            context.container.repository.collectAsState().value?.baseUrl?.let {
                Spacer(Modifier.height(6.dp))
                Text(it, style = Ledger.monoSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
            }
        }
        if (refused) {
            Spacer(Modifier.height(16.dp))
            Button(onClick = { context.container.signOut() }) { Text(stringResource(R.string.action_sign_in_again)) }
        } else if (onRetry != null) {
            Spacer(Modifier.height(16.dp))
            OutlinedButton(onClick = onRetry) { Text(stringResource(R.string.action_retry)) }
        }
        if (unreachable) {
            TextButton(onClick = { context.container.signOut() }) { Text(stringResource(R.string.action_change_server)) }
        }
    }
}

@Composable
fun ErrorText(error: Throwable, modifier: Modifier = Modifier) {
    Text(
        errorMessage(error),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.error,
        modifier = modifier,
    )
}

/** Server messages are shown as sent; transport failures and unknown errors get a local sentence. */
@Composable
fun errorMessage(error: Throwable): String = when {
    error is ApiException && error.code == ApiException.NETWORK -> stringResource(R.string.error_network)
    error is ApiException && error.code == "unauthorized" -> stringResource(R.string.error_unauthorized)
    error is ApiException && error.code == "forbidden" -> stringResource(R.string.error_forbidden)
    error is ApiException && error.code == "invalid_response" -> stringResource(R.string.error_invalid_response)
    error is ApiException && error.code == "internal" -> stringResource(R.string.error_internal)
    error is ApiException && error.code == "payload_too_large" -> stringResource(R.string.error_payload_too_large)
    error is ApiException && error.code == ApiException.ADMIN_TOKEN_REQUIRED -> stringResource(R.string.error_admin_token_required)
    error is ApiException -> error.message
    else -> error.message ?: stringResource(R.string.error_generic)
}

fun copyToClipboard(context: Context, label: String, text: String, sensitive: Boolean) {
    val clip = ClipData.newPlainText(label, text)
    if (sensitive) {
        clip.description.extras = PersistableBundle().apply {
            putBoolean(if (Build.VERSION.SDK_INT >= 33) ClipDescription.EXTRA_IS_SENSITIVE else "android.content.extra.IS_SENSITIVE", true)
        }
    }
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
    // Android 13+ shows its own confirmation.
    if (Build.VERSION.SDK_INT < 33) Toast.makeText(context, R.string.copied, Toast.LENGTH_SHORT).show()
}

fun shareText(context: Context, text: String, subject: String? = null) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, text)
        subject?.let { putExtra(Intent.EXTRA_SUBJECT, it) }
    }
    context.startActivity(Intent.createChooser(send, null))
}
