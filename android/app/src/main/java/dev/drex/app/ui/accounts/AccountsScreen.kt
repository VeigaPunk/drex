package dev.drex.app.ui.accounts

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DeleteForever
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.drex.app.R
import dev.drex.app.Reveal
import dev.drex.app.container
import dev.drex.app.format.Dates
import dev.drex.app.model.Account
import dev.drex.app.ui.components.ErrorState
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.LedgerCard
import dev.drex.app.ui.components.Loading
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.rememberRepository
import dev.drex.app.ui.theme.Ledger
import dev.drex.app.ui.timeline.accountName
import kotlinx.coroutines.launch

@Composable
fun AccountsScreen(onConnect: () -> Unit, onReveal: () -> Unit, onOpenUnconfirmed: () -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var accounts by remember { mutableStateOf<List<Account>?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    var confirmRotate by remember { mutableStateOf<Account?>(null) }
    var confirmDisconnect by remember { mutableStateOf<Account?>(null) }
    var confirmPurge by remember { mutableStateOf<Account?>(null) }
    var actionError by remember { mutableStateOf<Throwable?>(null) }

    LaunchedEffect(repo, attempt) {
        error = null
        try {
            accounts = repo.accounts()
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            error = e
        }
    }

    Scaffold(
        topBar = { PixTopBar(stringResource(R.string.tab_accounts)) },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onConnect,
                icon = { Icon(Icons.Outlined.Add, contentDescription = null) },
                text = { Text(stringResource(R.string.action_connect_account)) },
            )
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            val list = accounts
            when {
                list == null && error != null -> ErrorState(error!!, onRetry = { attempt++ })
                list == null -> Loading()
                list.isEmpty() -> Text(
                    stringResource(R.string.accounts_empty),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(32.dp),
                )
                else -> LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp)) {
                    actionError?.let { e -> item { ErrorText(e, Modifier.padding(vertical = 8.dp)) } }
                    val connected = list.filter { it.isConnected }
                    val disconnected = list.filterNot { it.isConnected }
                    items(connected, key = { it.id }) { a ->
                        AccountCard(
                            a, onRotate = { confirmRotate = a }, onDisconnect = { confirmDisconnect = a },
                            onPurge = { confirmPurge = a }, onOpenUnconfirmed = onOpenUnconfirmed,
                        )
                        Spacer(Modifier.height(10.dp))
                    }
                    if (disconnected.isNotEmpty()) {
                        item { SectionLabel(stringResource(R.string.accounts_disconnected)) }
                        items(disconnected, key = { it.id }) { a ->
                            AccountCard(
                                a, onRotate = null, onDisconnect = null, onPurge = { confirmPurge = a },
                                onReconnect = {
                                    context.container.reconnectAccount = a
                                    onConnect()
                                },
                                onOpenUnconfirmed = onOpenUnconfirmed,
                            )
                            Spacer(Modifier.height(10.dp))
                        }
                    }
                }
            }
        }
    }

    confirmRotate?.let { a ->
        AlertDialog(
            onDismissRequest = { confirmRotate = null },
            title = { Text(stringResource(R.string.rotate_title)) },
            text = { Text(stringResource(R.string.rotate_body, accountName(a))) },
            confirmButton = {
                TextButton(onClick = {
                    confirmRotate = null
                    scope.launch {
                        try {
                            val creds = repo.rotateToken(a.id)
                            context.container.reveal.value = Reveal.Ingest(accountName(a), a.connector, creds.ingestToken, creds.webhookUrl, repo.baseUrl, rotated = true)
                            onReveal()
                        } catch (e: Exception) {
                            if (e is kotlinx.coroutines.CancellationException) throw e
                            actionError = e
                        }
                    }
                }) { Text(stringResource(R.string.action_rotate)) }
            },
            dismissButton = { TextButton(onClick = { confirmRotate = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
    fun disconnect(a: Account, purge: Boolean) {
        scope.launch {
            try {
                repo.disconnectAccount(a.id, purge)
                if (purge) context.container.historyVersion.value++
                attempt++
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                actionError = e
            }
        }
    }
    confirmDisconnect?.let { a ->
        AlertDialog(
            onDismissRequest = { confirmDisconnect = null },
            title = { Text(stringResource(R.string.disconnect_title, accountName(a))) },
            text = {
                Column {
                    Text(stringResource(R.string.disconnect_body))
                    Spacer(Modifier.height(16.dp))
                    OutlinedButton(
                        onClick = {
                            confirmDisconnect = null
                            disconnect(a, purge = false)
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text(stringResource(R.string.disconnect_keep)) }
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = {
                            confirmDisconnect = null
                            confirmPurge = a
                        },
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text(stringResource(R.string.disconnect_purge), textAlign = TextAlign.Center) }
                }
            },
            confirmButton = {},
            dismissButton = { TextButton(onClick = { confirmDisconnect = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
    confirmPurge?.let { a ->
        AlertDialog(
            onDismissRequest = { confirmPurge = null },
            title = { Text(stringResource(R.string.purge_title, accountName(a))) },
            text = {
                Text(
                    stringResource(
                        R.string.purge_body,
                        pluralStringResource(R.plurals.pix_count, a.pixCount.toInt(), a.pixCount.toInt()),
                        pluralStringResource(R.plurals.unconfirmed_count, a.unconfirmedCount.toInt(), a.unconfirmedCount.toInt()),
                    ),
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmPurge = null
                    disconnect(a, purge = true)
                }) { Text(stringResource(R.string.action_erase), color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { confirmPurge = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}

@Composable
private fun AccountCard(
    a: Account,
    onRotate: (() -> Unit)?,
    onDisconnect: (() -> Unit)?,
    onPurge: () -> Unit,
    onOpenUnconfirmed: () -> Unit,
    onReconnect: (() -> Unit)? = null,
) {
    val muted = !a.isConnected
    var menu by remember { mutableStateOf(false) }
    LedgerCard {
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f).padding(vertical = 6.dp)) {
                Text(
                    accountName(a),
                    style = MaterialTheme.typography.titleMedium,
                    color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    a.bankName ?: stringResource(R.string.bank_unknown, a.ispb),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                val where = listOfNotNull(a.branch, a.number).joinToString(" / ")
                if (where.isNotEmpty()) Text(where, style = Ledger.monoSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Box {
                IconButton(onClick = { menu = true }) {
                    Icon(Icons.Outlined.MoreVert, contentDescription = stringResource(R.string.action_more))
                }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    onRotate?.let { rotate ->
                        DropdownMenuItem(
                            text = { Text(stringResource(R.string.action_rotate_token)) },
                            leadingIcon = { Icon(Icons.Outlined.Sync, contentDescription = null) },
                            onClick = { menu = false; rotate() },
                        )
                    }
                    onDisconnect?.let { disconnect ->
                        DropdownMenuItem(
                            text = { Text(stringResource(R.string.action_disconnect)) },
                            leadingIcon = { Icon(Icons.Outlined.LinkOff, contentDescription = null) },
                            onClick = { menu = false; disconnect() },
                        )
                    }
                    DropdownMenuItem(
                        text = { Text(stringResource(R.string.action_purge), color = MaterialTheme.colorScheme.error) },
                        leadingIcon = { Icon(Icons.Outlined.DeleteForever, contentDescription = null, tint = MaterialTheme.colorScheme.error) },
                        onClick = { menu = false; onPurge() },
                    )
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            ConnectorTag(a)
            onReconnect?.let { reconnect ->
                Spacer(Modifier.width(10.dp))
                TextButton(onClick = reconnect, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
                    Text(stringResource(R.string.action_reconnect))
                }
            }
            Spacer(Modifier.width(10.dp))
            Text(
                pluralStringResource(R.plurals.pix_count, a.pixCount.toInt(), a.pixCount.toInt()),
                style = Ledger.amountSmall,
                color = MaterialTheme.colorScheme.onSurface,
            )
            if (a.unconfirmedCount > 0) {
                Text(" · ", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.outline)
                Box(
                    Modifier.heightIn(min = 48.dp).clickable(role = Role.Button, onClick = onOpenUnconfirmed),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    Text(
                        pluralStringResource(R.plurals.unconfirmed_count, a.unconfirmedCount.toInt(), a.unconfirmedCount.toInt()),
                        style = Ledger.amountSmall,
                        color = Ledger.colors.warning,
                    )
                }
            }
        }
        Text(
            when {
                a.disconnectedAt != null -> stringResource(R.string.account_disconnected_at, Dates.dateTime(a.disconnectedAt))
                a.lastIngestAt != null -> stringResource(R.string.account_last_ingest, Dates.dateTime(a.lastIngestAt))
                else -> stringResource(R.string.account_never_ingested)
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 2.dp, bottom = 8.dp),
        )
    }
}

@Composable
private fun ConnectorTag(a: Account) {
    Text(
        stringResource(connectorTitle(a.connector)),
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSecondaryContainer,
        modifier = Modifier
            .background(MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.shapes.extraSmall)
            .padding(horizontal = 6.dp, vertical = 2.dp),
    )
}
