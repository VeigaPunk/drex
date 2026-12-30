package dev.drex.app.ui.unconfirmed

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.drex.app.R
import dev.drex.app.container
import dev.drex.app.format.Dates
import dev.drex.app.format.Documents
import dev.drex.app.model.Account
import dev.drex.app.model.Direction
import dev.drex.app.model.PixEntry
import dev.drex.app.model.PixFilter
import dev.drex.app.model.UnconfirmedEntry
import dev.drex.app.model.UnconfirmedState
import dev.drex.app.ui.components.AmountText
import dev.drex.app.ui.components.E2eText
import dev.drex.app.ui.components.ErrorState
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.Hairline
import dev.drex.app.ui.components.LedgerCard
import dev.drex.app.ui.components.Loading
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.rememberRepository
import dev.drex.app.ui.theme.Ledger
import dev.drex.app.ui.timeline.accountName
import dev.drex.app.ui.timeline.counterpartyLabel
import kotlinx.coroutines.launch
import kotlin.math.abs

@Composable
fun UnconfirmedScreen(
    onBack: () -> Unit,
    onOpenEntry: (String) -> Unit,
    initialAccountId: String? = null,
    initialDirection: Direction? = null,
) {
    val repo = rememberRepository() ?: return
    var state by rememberSaveable { mutableStateOf(UnconfirmedState.OPEN) }
    var items by remember { mutableStateOf<List<UnconfirmedEntry>?>(null) }
    var accounts by remember { mutableStateOf<Map<String, Account>>(emptyMap()) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    var linking by remember { mutableStateOf<UnconfirmedEntry?>(null) }
    var unlinkError by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    LaunchedEffect(repo, state, attempt, initialAccountId, initialDirection) {
        error = null
        items = null
        try {
            accounts = repo.accounts().associateBy { it.id }
            // The list is a to-do list, never long; read it whole.
            val all = ArrayList<UnconfirmedEntry>()
            var cursor: String? = null
            do {
                val page = repo.unconfirmed(state, initialAccountId, cursor, 200)
                all += page.items.filter { initialDirection == null || it.direction == initialDirection }
                cursor = page.nextCursor
            } while (cursor != null)
            items = all
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            error = e
        }
    }

    Scaffold(topBar = { PixTopBar(stringResource(R.string.unconfirmed_title), onBack = onBack) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
                listOf(UnconfirmedState.OPEN to R.string.unconfirmed_open, UnconfirmedState.CONFIRMED to R.string.unconfirmed_confirmed)
                    .forEachIndexed { i, (s, label) ->
                        SegmentedButton(
                            selected = state == s,
                            onClick = { state = s },
                            shape = SegmentedButtonDefaults.itemShape(i, 2),
                        ) { Text(stringResource(label)) }
                    }
            }
            Box(Modifier.fillMaxSize()) {
                val list = items
                when {
                    error != null -> ErrorState(error!!, onRetry = { attempt++ })
                    list == null -> Loading()
                    else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        unlinkError?.let { e -> item { ErrorText(e) } }
                        item {
                            Text(
                                stringResource(R.string.unconfirmed_intro),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (list.isEmpty()) {
                            item {
                                Text(
                                    stringResource(
                                        if (state == UnconfirmedState.OPEN) R.string.unconfirmed_empty_open else R.string.unconfirmed_empty_confirmed,
                                    ),
                                    style = MaterialTheme.typography.bodyMedium,
                                    modifier = Modifier.padding(vertical = 24.dp),
                                )
                            }
                        }
                        items(list, key = { it.id }) { u ->
                            UnconfirmedCard(
                                u, accounts[u.accountId], onLink = { linking = u }, onOpenEntry = onOpenEntry,
                                onUnlink = {
                                    scope.launch {
                                        try {
                                            repo.unlinkUnconfirmed(u.id)
                                            unlinkError = null
                                            context.container.historyVersion.value++
                                            attempt++
                                        } catch (e: Exception) {
                                            if (e is kotlinx.coroutines.CancellationException) throw e
                                            unlinkError = e
                                        }
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }

    linking?.let { u ->
        LinkSheet(u, onDone = { linked ->
            linking = null
            if (linked) attempt++
        })
    }
}

@Composable
private fun UnconfirmedCard(
    u: UnconfirmedEntry,
    account: Account?,
    onLink: () -> Unit,
    onOpenEntry: (String) -> Unit,
    onUnlink: () -> Unit,
) {
    var help by rememberSaveable(u.id) { mutableStateOf(false) }
    val cp = u.counterparty
    LedgerCard {
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    stringResource(if (u.direction == Direction.IN) R.string.hero_in else R.string.hero_out) + " · " + Dates.dateTimeSeconds(u.occurredAt),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    listOfNotNull(cp?.name, cp?.document).joinToString(" · ").ifEmpty { stringResource(R.string.counterparty_unknown) },
                    style = MaterialTheme.typography.bodyMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.width(12.dp))
            AmountText(u.amountCents, u.direction)
        }
        Text(
            listOfNotNull(cp?.bankName ?: cp?.ispb, account?.let(::accountName), u.description).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            stringResource(R.string.unconfirmed_external_id, u.externalId),
            style = Ledger.monoSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 2.dp, bottom = 6.dp),
        )
        if (u.isOpen) {
            Hairline()
            Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = { help = !help }) {
                    Icon(Icons.Outlined.HelpOutline, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(stringResource(R.string.unconfirmed_how))
                }
                TextButton(onClick = onLink) {
                    Icon(Icons.Outlined.Link, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(stringResource(R.string.unconfirmed_link))
                }
            }
            AnimatedVisibility(help) {
                Text(
                    stringResource(R.string.unconfirmed_how_body),
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(bottom = 10.dp),
                )
            }
        } else {
            Hairline()
            Row(
                Modifier.fillMaxWidth().clickable { onOpenEntry(u.confirmedBy!!) }.padding(vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = Ledger.colors.moneyIn, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        stringResource(R.string.unconfirmed_confirmed_by, u.confirmedAt?.let(Dates::dateTime) ?: ""),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    E2eText(u.confirmedBy!!, style = Ledger.monoSmall)
                }
                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = onUnlink) {
                    Icon(Icons.Outlined.LinkOff, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(stringResource(R.string.action_unlink))
                }
            }
        }
    }
}

/** Candidate history entries: same account, direction and amount, closest in time first. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LinkSheet(u: UnconfirmedEntry, onDone: (linked: Boolean) -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var candidates by remember { mutableStateOf<List<PixEntry>?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var busy by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableIntStateOf(0) }

    LaunchedEffect(u.id, attempt) {
        error = null
        try {
            val filter = PixFilter(accountId = u.accountId, direction = u.direction, minCents = u.amountCents, maxCents = u.amountCents)
            candidates = repo.pix(filter, null, 100).items.sortedBy { abs(it.occurredAt.epochSecond - u.occurredAt.epochSecond) }
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            error = e
        }
    }

    ModalBottomSheet(onDismissRequest = { onDone(false) }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(Modifier.padding(horizontal = 16.dp).navigationBarsPadding()) {
            Text(stringResource(R.string.link_title), style = MaterialTheme.typography.titleLarge)
            Text(
                stringResource(R.string.link_body),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
            )
            error?.let { ErrorText(it, Modifier.padding(bottom = 12.dp)) }
            val list = candidates
            when {
                list == null && error == null -> Box(Modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
                }
                list == null -> TextButton(onClick = { attempt++ }) { Text(stringResource(R.string.action_retry)) }
                list.isEmpty() -> Text(
                    stringResource(R.string.link_none),
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(vertical = 16.dp),
                )
                else -> LazyColumn(Modifier.fillMaxWidth().heightIn(max = 420.dp)) {
                    items(list, key = { it.e2eId }) { e ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clickable(enabled = busy == null) {
                                    busy = e.e2eId
                                    error = null
                                    scope.launch {
                                        try {
                                            repo.confirmUnconfirmed(u.id, e.e2eId)
                                            context.container.historyVersion.value++
                                            onDone(true)
                                        } catch (x: Exception) {
                                            if (x is kotlinx.coroutines.CancellationException) throw x
                                            error = x
                                        } finally {
                                            busy = null
                                        }
                                    }
                                }
                                .padding(vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(e.shortId, style = Ledger.mono, color = Ledger.colors.segmentFree)
                                    Spacer(Modifier.width(8.dp))
                                    Text(counterpartyLabel(e), style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                Text(Dates.dateTimeSeconds(e.occurredAt), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (busy == e.e2eId) CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                            else AmountText(e.amountCents, e.direction)
                        }
                        Hairline()
                    }
                }
            }
            OutlinedButton(onClick = { onDone(false) }, modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)) {
                Text(stringResource(R.string.action_cancel))
            }
        }
    }
}
