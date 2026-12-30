package dev.drex.app.ui.accounts

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import dev.drex.app.R
import dev.drex.app.Reveal
import dev.drex.app.container
import dev.drex.app.format.Documents
import dev.drex.app.model.Bank
import dev.drex.app.model.Connector
import dev.drex.app.model.CreateAccountRequest
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.rememberRepository
import dev.drex.app.ui.theme.Ledger
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

fun connectorTitle(c: Connector): Int = when (c) {
    Connector.API -> R.string.connector_api
    Connector.BCB_PIX_WEBHOOK -> R.string.connector_bcb
    Connector.OPEN_FINANCE -> R.string.connector_of
    Connector.RECEIPT -> R.string.connector_receipt
}

fun connectorExplanation(c: Connector): Int = when (c) {
    Connector.API -> R.string.connector_api_body
    Connector.BCB_PIX_WEBHOOK -> R.string.connector_bcb_body
    Connector.OPEN_FINANCE -> R.string.connector_of_body
    Connector.RECEIPT -> R.string.connector_receipt_body
}

@Composable
fun ConnectAccountScreen(onBack: () -> Unit, onCreated: () -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefill = remember { context.container.reconnectAccount }
    var bank by remember {
        mutableStateOf(prefill?.let { Bank(it.ispb, it.bankName ?: it.ispb, null) })
    }
    var picking by rememberSaveable { mutableStateOf(false) }
    var branch by rememberSaveable { mutableStateOf(prefill?.branch.orEmpty()) }
    var number by rememberSaveable { mutableStateOf(prefill?.number.orEmpty()) }
    var label by rememberSaveable { mutableStateOf(prefill?.label.orEmpty()) }
    var holder by rememberSaveable { mutableStateOf(prefill?.holderDocument.orEmpty()) }
    var connector by rememberSaveable { mutableStateOf(prefill?.connector ?: Connector.RECEIPT) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Throwable?>(null) }

    LaunchedEffect(Unit) { context.container.reconnectAccount = null }

    LaunchedEffect(repo) {
        if (holder.isEmpty()) runCatching { repo.owner() }.onSuccess { holder = it.document }
    }
    val holderNormalized = Documents.normalize(holder)
    val holderValid = Documents.isValid(holderNormalized)

    Scaffold(topBar = { PixTopBar(stringResource(R.string.connect_title), onBack = onBack) }) { padding ->
        Column(
            Modifier
                .padding(padding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .imePadding()
                .padding(horizontal = 16.dp),
        ) {
            SectionLabel(stringResource(R.string.connect_bank))
            Surface(
                onClick = { picking = true },
                shape = MaterialTheme.shapes.small,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.AccountBalance, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(bank?.displayName ?: stringResource(R.string.connect_pick_bank), style = MaterialTheme.typography.bodyLarge)
                        bank?.let { Text("${it.ispb} · ${it.name}", style = Ledger.monoSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                }
            }

            SectionLabel(stringResource(R.string.connect_account_details))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = branch, onValueChange = { branch = it.trim() },
                    label = { Text(stringResource(R.string.connect_branch)) },
                    singleLine = true, modifier = Modifier.weight(0.4f),
                )
                OutlinedTextField(
                    value = number, onValueChange = { number = it.trim() },
                    label = { Text(stringResource(R.string.connect_number)) },
                    singleLine = true, modifier = Modifier.weight(0.6f),
                )
            }
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = label, onValueChange = { label = it },
                label = { Text(stringResource(R.string.connect_label)) },
                placeholder = { Text(stringResource(R.string.connect_label_hint)) },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = holder, onValueChange = { holder = it },
                label = { Text(stringResource(R.string.connect_holder)) },
                supportingText = {
                    Text(
                        if (holder.isNotEmpty() && !holderValid) stringResource(R.string.document_invalid)
                        else stringResource(R.string.connect_holder_help),
                    )
                },
                isError = holder.isNotEmpty() && !holderValid,
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                textStyle = Ledger.mono.copy(fontSize = MaterialTheme.typography.bodyLarge.fontSize),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
            )

            SectionLabel(stringResource(R.string.connect_connector))
            Text(
                stringResource(R.string.connect_connector_help),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(bottom = 8.dp),
            )
            Connector.entries.forEach { c ->
                ConnectorOption(c, selected = connector == c) { connector = c }
                Spacer(Modifier.height(8.dp))
            }

            error?.let { ErrorText(it, Modifier.padding(vertical = 8.dp)) }
            Button(
                enabled = bank != null && holderValid && !busy,
                onClick = {
                    val chosen = bank ?: return@Button
                    busy = true
                    error = null
                    scope.launch {
                        try {
                            val created = repo.createAccount(
                                CreateAccountRequest(
                                    ispb = chosen.ispb,
                                    branch = branch.ifBlank { null },
                                    number = number.ifBlank { null },
                                    label = label.trim().ifBlank { null },
                                    holderDocument = holderNormalized,
                                    connector = connector,
                                ),
                            )
                            context.container.reveal.value = Reveal.Ingest(
                                created.account.label ?: chosen.displayName, connector,
                                created.ingestToken, created.webhookUrl, repo.baseUrl,
                            )
                            context.container.historyVersion.value++
                            onCreated()
                        } catch (e: Exception) {
                            if (e is kotlinx.coroutines.CancellationException) throw e
                            error = e
                        } finally {
                            busy = false
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp),
            ) {
                if (busy) CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.height(18.dp).width(18.dp))
                else Text(stringResource(R.string.action_connect_account))
            }
        }
    }

    if (picking) {
        BankPicker(onPick = { bank = it; picking = false }, onDismiss = { picking = false })
    }
}

@Composable
private fun ConnectorOption(c: Connector, selected: Boolean, onSelect: () -> Unit) {
    Surface(
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(if (selected) 1.5.dp else 1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f) else MaterialTheme.colorScheme.surfaceContainerLowest,
        modifier = Modifier
            .fillMaxWidth()
            .selectable(selected = selected, onClick = onSelect, role = Role.RadioButton),
    ) {
        Row(Modifier.padding(start = 4.dp, end = 14.dp, top = 10.dp, bottom = 12.dp), verticalAlignment = Alignment.Top) {
            RadioButton(selected = selected, onClick = null, modifier = Modifier.padding(12.dp))
            Column(Modifier.padding(top = 10.dp)) {
                Text(stringResource(connectorTitle(c)), style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(2.dp))
                Text(
                    stringResource(connectorExplanation(c)),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

/** Full-screen searchable list of BCB participants from `GET /v1/banks`. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BankPicker(onPick: (Bank) -> Unit, onDismiss: () -> Unit) {
    val repo = rememberRepository() ?: return
    var query by remember { mutableStateOf("") }
    var banks by remember { mutableStateOf<List<Bank>?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    // The picker is a search: the keyboard comes up with it.
    val searchFocus = remember { FocusRequester() }
    LaunchedEffect(Unit) { searchFocus.requestFocus() }
    LaunchedEffect(query) {
        delay(if (query.isEmpty()) 0 else 250)
        error = null
        try {
            banks = repo.banks(query)
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            error = e
        }
    }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Column {
                TopAppBar(
                    title = { Text(stringResource(R.string.connect_pick_bank)) },
                    navigationIcon = {
                        IconButton(onClick = onDismiss) { Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.action_close)) }
                    },
                )
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                    placeholder = { Text(stringResource(R.string.bank_search_hint)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).focusRequester(searchFocus),
                )
                error?.let { ErrorText(it, Modifier.padding(16.dp)) }
                LazyColumn(Modifier.fillMaxSize().imePadding()) {
                    // An ISPB missing from the bundled list is allowed, but it must be exactly 8 digits.
                    val typed = query.trim()
                    if (typed.length == 8 && typed.all(Char::isDigit) && banks.orEmpty().none { it.ispb == typed }) {
                        item(key = "manual") {
                            Text(
                                stringResource(R.string.bank_manual, typed),
                                style = MaterialTheme.typography.bodyLarge,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onPick(Bank(typed, typed, null)) }
                                    .padding(horizontal = 16.dp, vertical = 14.dp),
                            )
                        }
                    }
                    items(banks.orEmpty(), key = { it.ispb }) { b ->
                        Column(
                            Modifier
                                .fillMaxWidth()
                                .clickable { onPick(b) }
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                        ) {
                            Text(b.displayName, style = MaterialTheme.typography.bodyLarge)
                            Text("${b.ispb} · ${b.name}", style = Ledger.monoSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }
}
