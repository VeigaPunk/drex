package dev.drex.app.ui.onboarding

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Dns
import androidx.compose.material.icons.outlined.PersonAdd
import androidx.compose.material.icons.outlined.Science
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.drex.app.BuildConfig
import dev.drex.app.R
import dev.drex.app.Reveal
import dev.drex.app.container
import dev.drex.app.data.ApiException
import dev.drex.app.data.NetworkRepository
import dev.drex.app.data.Session
import dev.drex.app.data.verifyOwnerToken
import dev.drex.app.format.Documents
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.reveal.SecureWindow
import dev.drex.app.ui.theme.Ledger
import kotlinx.coroutines.launch

private enum class Step { CHOOSE, CONNECT, CREATE }

@Composable
fun OnboardingScreen(onSignedIn: () -> Unit, onOwnerCreated: () -> Unit) {
    var step by rememberSaveable { mutableStateOf(Step.CHOOSE) }
    BackHandler(enabled = step != Step.CHOOSE) { step = Step.CHOOSE }
    val context = LocalContext.current
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .verticalScroll(rememberScrollState())
                .imePadding()
                .padding(horizontal = 24.dp, vertical = 16.dp),
        ) {
            if (step != Step.CHOOSE) {
                IconButton(onClick = { step = Step.CHOOSE }, modifier = Modifier.padding(start = 0.dp)) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(R.string.action_back))
                }
            } else {
                Spacer(Modifier.height(40.dp))
            }
            Wordmark()
            Spacer(Modifier.height(28.dp))
            when (step) {
                Step.CHOOSE -> Choose(
                    onConnect = { step = Step.CONNECT },
                    onCreate = { step = Step.CREATE },
                    onSample = {
                        context.container.signIn(Session.Sample)
                        onSignedIn()
                    },
                )
                Step.CONNECT -> ConnectForm(onSignedIn)
                Step.CREATE -> CreateForm(onOwnerCreated)
            }
        }
    }
}

@Composable
private fun Wordmark() {
    val c = Ledger.colors
    Text(
        stringResource(R.string.app_name),
        style = Ledger.mono.copy(fontSize = 34.sp, lineHeight = 40.sp, fontWeight = FontWeight.Medium),
        color = MaterialTheme.colorScheme.onBackground,
    )
    Text(
        stringResource(R.string.onboarding_tagline),
        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Normal),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer(Modifier.height(20.dp))
    // A few lines of log, the product's own picture of itself.
    val lines = listOf(
        Triple("1b2c3d4e", "\u2212R$ 150,00", stringResource(R.string.onboarding_sample_lunch)),
        Triple("7f3a9c21", "+R$ 7.800,00", stringResource(R.string.onboarding_sample_salary)),
        Triple("c04e18b6", "\u2212R$ 920,00", stringResource(R.string.onboarding_sample_condo)),
    )
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
            lines.forEach { (id, amount, note) ->
                Text(
                    buildAnnotatedString {
                        withStyle(androidx.compose.ui.text.SpanStyle(color = MaterialTheme.colorScheme.outline)) { append("* ") }
                        withStyle(androidx.compose.ui.text.SpanStyle(color = c.segmentAgent)) { append(id) }
                        append("  ")
                        withStyle(androidx.compose.ui.text.SpanStyle(color = if (amount.startsWith("+")) c.moneyIn else c.moneyOut)) {
                            append(amount.padEnd(13))
                        }
                        withStyle(androidx.compose.ui.text.SpanStyle(color = c.segmentFree)) { append(note) }
                    },
                    style = Ledger.mono,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun Choose(onConnect: () -> Unit, onCreate: () -> Unit, onSample: () -> Unit) {
    Option(Icons.Outlined.Dns, stringResource(R.string.onboarding_connect), stringResource(R.string.onboarding_connect_body), onConnect)
    Spacer(Modifier.height(10.dp))
    Option(Icons.Outlined.PersonAdd, stringResource(R.string.onboarding_create), stringResource(R.string.onboarding_create_body), onCreate)
    Spacer(Modifier.height(10.dp))
    Option(Icons.Outlined.Science, stringResource(R.string.onboarding_sample), stringResource(R.string.onboarding_sample_body), onSample)
    Spacer(Modifier.height(24.dp))
    Text(
        stringResource(R.string.about_notice),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun Option(icon: ImageVector, title: String, body: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(body, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = MaterialTheme.colorScheme.outline)
        }
    }
}

@Composable
private fun ServerField(value: String, onChange: (String) -> Unit, invalid: Boolean) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(stringResource(R.string.onboarding_server)) },
        placeholder = { Text(if (BuildConfig.DEBUG) "http://10.0.2.2:8080" else "https://pix.example.com") },
        supportingText = {
            Text(
                stringResource(
                    when {
                        invalid -> if (BuildConfig.DEBUG) R.string.onboarding_server_invalid else R.string.onboarding_server_https_only
                        BuildConfig.DEBUG -> R.string.onboarding_server_help_debug
                        else -> R.string.onboarding_server_help
                    },
                ),
            )
        },
        isError = invalid,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
        modifier = Modifier.fillMaxWidth(),
        textStyle = Ledger.mono.copy(fontSize = MaterialTheme.typography.bodyLarge.fontSize),
    )
}

@Composable
private fun SecretField(value: String, onChange: (String) -> Unit, label: String, help: String?, isError: Boolean = false) {
    var visible by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        isError = isError,
        label = { Text(label) },
        supportingText = help?.let { { Text(it) } },
        singleLine = true,
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false),
        trailingIcon = {
            IconButton(onClick = { visible = !visible }) {
                Icon(
                    if (visible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                    contentDescription = stringResource(if (visible) R.string.action_hide else R.string.action_show),
                )
            }
        },
        modifier = Modifier.fillMaxWidth(),
        textStyle = Ledger.mono.copy(fontSize = MaterialTheme.typography.bodyLarge.fontSize),
    )
}

@Composable
private fun ConnectForm(onSignedIn: () -> Unit) {
    SecureWindow()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var server by rememberSaveable { mutableStateOf("") }
    var token by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    /** A problem with the token itself, shown on its field: wrong prefix, or refused by the server. */
    var tokenError by remember { mutableStateOf<Int?>(null) }
    val base = NetworkRepository.normalizeBaseUrl(server, allowCleartext = BuildConfig.DEBUG)

    Text(stringResource(R.string.onboarding_connect), style = MaterialTheme.typography.titleLarge)
    Spacer(Modifier.height(12.dp))
    ServerField(server, { server = it }, invalid = server.isNotBlank() && base == null)
    Spacer(Modifier.height(4.dp))
    SecretField(
        token, { token = it.trim(); tokenError = null },
        stringResource(R.string.onboarding_owner_token),
        stringResource(tokenError ?: R.string.onboarding_owner_token_help),
        isError = tokenError != null,
    )
    error?.let { ErrorText(it, Modifier.padding(top = 8.dp)) }
    Button(
        enabled = base != null && token.isNotEmpty() && !busy,
        onClick = {
            if (!token.startsWith("drx_owner_")) {
                tokenError = R.string.onboarding_owner_token_wrong
                return@Button
            }
            busy = true
            error = null
            scope.launch {
                try {
                    verifyOwnerToken(base!!, token)
                    context.container.signIn(Session.Remote(base, token))
                    onSignedIn()
                } catch (e: Exception) {
                    if (e is kotlinx.coroutines.CancellationException) throw e
                    if (e is ApiException && e.status == 401) tokenError = R.string.onboarding_owner_token_refused
                    else error = e
                } finally {
                    busy = false
                }
            }
        },
        modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
    ) {
        if (busy) CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
        else Text(stringResource(R.string.action_connect))
    }
}

@Composable
private fun CreateForm(onOwnerCreated: () -> Unit) {
    SecureWindow()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var server by rememberSaveable { mutableStateOf("") }
    var document by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var admin by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    val base = NetworkRepository.normalizeBaseUrl(server, allowCleartext = BuildConfig.DEBUG)
    val doc = Documents.normalize(document)
    val docValid = Documents.isValid(doc)

    Text(stringResource(R.string.onboarding_create), style = MaterialTheme.typography.titleLarge)
    Spacer(Modifier.height(12.dp))
    ServerField(server, { server = it }, invalid = server.isNotBlank() && base == null)
    Spacer(Modifier.height(4.dp))
    OutlinedTextField(
        value = document,
        onValueChange = { document = it },
        label = { Text(stringResource(R.string.onboarding_document)) },
        supportingText = {
            Text(
                if (document.isNotBlank() && !docValid) stringResource(R.string.document_invalid)
                else stringResource(R.string.onboarding_document_help),
            )
        },
        isError = document.isNotBlank() && !docValid,
        singleLine = true,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
        textStyle = Ledger.mono.copy(fontSize = MaterialTheme.typography.bodyLarge.fontSize),
        modifier = Modifier.fillMaxWidth(),
    )
    Spacer(Modifier.height(4.dp))
    OutlinedTextField(
        value = name,
        onValueChange = { name = it },
        label = { Text(stringResource(R.string.onboarding_name)) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
        modifier = Modifier.fillMaxWidth(),
    )
    Spacer(Modifier.height(4.dp))
    // Optional, sent as the bearer of the create request only, never stored; this form is a secure window.
    SecretField(admin, { admin = it.trim() }, stringResource(R.string.onboarding_admin_token), stringResource(R.string.onboarding_admin_token_help))
    error?.let { ErrorText(it, Modifier.padding(top = 8.dp)) }
    Button(
        enabled = base != null && docValid && name.isNotBlank() && !busy,
        onClick = {
            busy = true
            error = null
            scope.launch {
                try {
                    val created = NetworkRepository.createOwner(base!!, doc, name.trim(), admin.ifBlank { null })
                    context.container.signIn(Session.Remote(base, created.token))
                    context.container.reveal.value = Reveal.Owner(created.token, base)
                    onOwnerCreated()
                } catch (e: Exception) {
                    if (e is kotlinx.coroutines.CancellationException) throw e
                    error = e
                } finally {
                    busy = false
                }
            }
        },
        modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
    ) {
        if (busy) CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
        else Text(stringResource(R.string.action_create_owner))
    }
}
