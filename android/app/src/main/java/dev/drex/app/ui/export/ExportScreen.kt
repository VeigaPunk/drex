package dev.drex.app.ui.export

import android.content.Context
import android.content.Intent
import android.text.format.Formatter
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.SmartToy
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import dev.drex.app.R
import dev.drex.app.Reveal
import dev.drex.app.container
import dev.drex.app.format.Dates
import dev.drex.app.format.Money
import dev.drex.app.model.Account
import dev.drex.app.model.Direction
import dev.drex.app.model.ExportFormat
import dev.drex.app.model.Kind
import dev.drex.app.model.PixFilter
import dev.drex.app.model.TokenInfo
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.Hairline
import dev.drex.app.ui.components.LedgerCard
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.rememberRepository
import dev.drex.app.ui.theme.Ledger
import dev.drex.app.ui.timeline.accountName
import kotlinx.coroutines.launch
import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/** Exports live here, behind the FileProvider; the folder is emptied at every app start. */
fun exportDir(context: Context) = File(context.cacheDir, "exports")

@Composable
fun ExportScreen(onReveal: () -> Unit, onEditFilters: () -> Unit) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    Scaffold(topBar = { PixTopBar(stringResource(R.string.tab_export)) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            PrimaryTabRow(selectedTabIndex = tab) {
                Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text(stringResource(R.string.export_tab_file)) })
                Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text(stringResource(R.string.export_tab_agent)) })
            }
            if (tab == 0) FileExport(onEditFilters) else AgentAccess(onReveal)
        }
    }
}

@Composable
private fun FileExport(onEditFilters: () -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val filter by context.container.filter.collectAsState()
    var format by rememberSaveable { mutableStateOf(ExportFormat.JSONL) }
    var includeRaw by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var last by remember { mutableStateOf<File?>(null) }
    var accounts by remember { mutableStateOf<List<Account>>(emptyList()) }

    LaunchedEffect(repo) { accounts = runCatching { repo.accounts() }.getOrDefault(emptyList()) }

    Column(
        Modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp),
    ) {
        SectionLabel(stringResource(R.string.export_format))
        LedgerCard {
            ExportFormat.entries.forEachIndexed { i, f ->
                if (i > 0) Hairline()
                Row(
                    Modifier
                        .fillMaxWidth()
                        .selectable(selected = format == f, onClick = { format = f; if (f == ExportFormat.CSV) includeRaw = false }, role = Role.RadioButton)
                        .padding(vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(selected = format == f, onClick = null)
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(".${f.extension}", style = Ledger.mono.copy(fontSize = MaterialTheme.typography.bodyLarge.fontSize))
                        Text(
                            stringResource(
                                when (f) {
                                    ExportFormat.JSONL -> R.string.format_jsonl
                                    ExportFormat.CSV -> R.string.format_csv
                                    ExportFormat.JSON -> R.string.format_json
                                    ExportFormat.SQLITE -> R.string.format_sqlite
                                },
                            ),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        LedgerCard {
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.export_include_raw), style = MaterialTheme.typography.bodyMedium)
                    Text(
                        stringResource(if (format == ExportFormat.CSV) R.string.export_include_raw_csv else R.string.export_include_raw_help),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Switch(checked = includeRaw, onCheckedChange = { includeRaw = it }, enabled = format != ExportFormat.CSV)
            }
        }

        SectionLabel(stringResource(R.string.export_filters))
        LedgerCard {
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    describeFilter(filter, accounts),
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = onEditFilters) { Text(stringResource(R.string.action_edit)) }
            }
        }

        error?.let { ErrorText(it, Modifier.padding(top = 12.dp)) }
        Button(
            enabled = !busy,
            onClick = {
                busy = true
                error = null
                scope.launch {
                    try {
                        val stamp = LocalDateTime.now(dev.drex.app.format.SAO_PAULO).format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss"))
                        val file = File(exportDir(context), "drex-$stamp.${format.extension}")
                        repo.export(filter, format, includeRaw && format != ExportFormat.CSV, file)
                        last = file
                        shareFile(context, file, format.mime)
                    } catch (e: Exception) {
                        if (e is kotlinx.coroutines.CancellationException) throw e
                        error = e
                    } finally {
                        busy = false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
        ) {
            if (busy) {
                CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
            } else {
                Icon(Icons.Outlined.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.action_export_share))
            }
        }
        last?.takeIf { it.exists() }?.let { f ->
            Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(f.name, style = Ledger.monoSmall)
                    Text(Formatter.formatShortFileSize(context, f.length()), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { shareFile(context, f, ExportFormat.entries.first { f.name.endsWith(it.extension) }.mime) }) {
                    Icon(Icons.Outlined.Share, contentDescription = stringResource(R.string.action_share))
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}

/** Hands one file to the share sheet with a read grant for that URI only. */
fun shareFile(context: Context, file: File, mime: String) {
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
    val send = Intent(Intent.ACTION_SEND).apply {
        type = mime
        putExtra(Intent.EXTRA_STREAM, uri)
        clipData = android.content.ClipData.newRawUri(file.name, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(send, file.name).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
}

@Composable
private fun describeFilter(f: PixFilter, accounts: List<Account>): String {
    if (f.isEmpty) return stringResource(R.string.export_whole_history)
    val parts = buildList {
        f.q?.let { add("“$it”") }
        f.direction?.let { add(stringResource(if (it == Direction.IN) R.string.direction_in else R.string.direction_out)) }
        f.kind?.let { add(stringResource(if (it == Kind.PIX) R.string.kind_pix else R.string.kind_refund)) }
        f.accountId?.let { id ->
            val account = accounts.firstOrNull { it.id == id }
            add(if (account != null) accountName(account) else stringResource(R.string.export_one_account))
        }
        if (f.from != null || f.to != null) add(listOfNotNull(f.from?.let(Dates::day), f.to?.let(Dates::day)).joinToString(" – "))
        f.minCents?.let { add("≥ " + Money.brl(it)) }
        f.maxCents?.let { add("≤ " + Money.brl(it)) }
    }
    return parts.joinToString(" · ")
}

@Composable
private fun AgentAccess(onReveal: () -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var label by rememberSaveable { mutableStateOf("") }
    var tokens by remember { mutableStateOf<List<TokenInfo>?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var busy by remember { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    var revoking by remember { mutableStateOf<TokenInfo?>(null) }
    val defaultLabel = stringResource(R.string.agent_label_default)

    LaunchedEffect(repo, attempt) {
        try {
            tokens = repo.tokens()
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            error = e
        }
    }

    Column(
        Modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp),
    ) {
        Row(Modifier.padding(top = 16.dp), verticalAlignment = Alignment.Top) {
            Icon(Icons.Outlined.SmartToy, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(12.dp))
            Column {
                Text(stringResource(R.string.agent_title), style = MaterialTheme.typography.titleMedium)
                Text(
                    stringResource(R.string.agent_body),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            value = label,
            onValueChange = { label = it },
            label = { Text(stringResource(R.string.agent_label)) },
            placeholder = { Text(defaultLabel) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Button(
            enabled = !busy,
            onClick = {
                busy = true
                error = null
                scope.launch {
                    try {
                        val name = label.trim().ifEmpty { defaultLabel }
                        val created = repo.createReadToken(name)
                        context.container.reveal.value = Reveal.Agent(name, created.token, repo.baseUrl)
                        label = ""
                        attempt++
                        onReveal()
                    } catch (e: Exception) {
                        if (e is kotlinx.coroutines.CancellationException) throw e
                        error = e
                    } finally {
                        busy = false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        ) { Text(stringResource(R.string.agent_create)) }
        error?.let { ErrorText(it, Modifier.padding(top = 8.dp)) }

        SectionLabel(stringResource(R.string.tokens_title))
        val list = tokens
        when {
            list == null -> Text("…", color = MaterialTheme.colorScheme.outline)
            list.isEmpty() -> Text(
                stringResource(R.string.tokens_empty),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            else -> LedgerCard {
                list.forEachIndexed { i, t ->
                    if (i > 0) Hairline()
                    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(t.label ?: t.id, style = MaterialTheme.typography.bodyMedium)
                                Text(t.scope, style = Ledger.monoSmall, color = MaterialTheme.colorScheme.primary)
                            }
                            Text(
                                stringResource(R.string.token_created, Dates.dateTime(t.createdAt)) + " · " +
                                    (t.lastUsedAt?.let { stringResource(R.string.token_last_used, Dates.dateTime(it)) } ?: stringResource(R.string.token_never_used)),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        IconButton(onClick = { revoking = t }) {
                            Icon(Icons.Outlined.Delete, contentDescription = stringResource(R.string.action_revoke))
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }

    revoking?.let { t ->
        AlertDialog(
            onDismissRequest = { revoking = null },
            title = { Text(stringResource(R.string.revoke_title, t.label ?: t.id)) },
            text = { Text(stringResource(R.string.revoke_body)) },
            confirmButton = {
                TextButton(onClick = {
                    revoking = null
                    scope.launch {
                        try {
                            repo.revokeToken(t.id)
                            attempt++
                        } catch (e: Exception) {
                            if (e is kotlinx.coroutines.CancellationException) throw e
                            error = e
                        }
                    }
                }) { Text(stringResource(R.string.action_revoke), color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { revoking = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}
