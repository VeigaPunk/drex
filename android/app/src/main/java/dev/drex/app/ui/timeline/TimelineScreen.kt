package dev.drex.app.ui.timeline

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.FilterList
import androidx.compose.material.icons.outlined.PendingActions
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.InputChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import dev.drex.app.R
import dev.drex.app.container
import dev.drex.app.format.Dates
import dev.drex.app.format.Money
import dev.drex.app.model.Account
import dev.drex.app.model.Direction
import dev.drex.app.model.Kind
import dev.drex.app.model.PixEntry
import dev.drex.app.model.PixFilter
import dev.drex.app.model.Source
import dev.drex.app.model.Summary
import dev.drex.app.ui.components.ErrorState
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.Loading
import dev.drex.app.ui.components.OcrMarker
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SampleBadge
import dev.drex.app.ui.components.rememberRepository
import dev.drex.app.ui.theme.Ledger
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun TimelineScreen(onOpenEntry: (String) -> Unit, onOpenUnconfirmed: (String?, Direction?) -> Unit) {
    val context = LocalContext.current
    val vm: TimelineViewModel = viewModel { TimelineViewModel(context.container) }
    val state by vm.state.collectAsStateWithLifecycle()
    var showFilters by rememberSaveable { mutableStateOf(false) }
    var searching by rememberSaveable { mutableStateOf(state.filter.q != null) }
    val closeSearch: () -> Unit = {
        searching = false
        if (state.filter.q != null) vm.setFilter(state.filter.copy(q = null))
    }
    BackHandler(enabled = searching, onBack = closeSearch)

    LaunchedEffect(Unit) {
        context.container.openFilters.collect { open ->
            if (open) {
                context.container.openFilters.value = false
                showFilters = true
            }
        }
    }

    Scaffold(
        topBar = {
            if (searching) {
                SearchBar(
                    initial = state.filter.q.orEmpty(),
                    onQuery = { q -> vm.setFilter(state.filter.copy(q = q.ifBlank { null })) },
                    onClose = closeSearch,
                )
            } else {
                PixTopBar(title = stringResource(R.string.tab_history)) {
                    IconButton(onClick = { searching = true }) {
                        Icon(Icons.Outlined.Search, contentDescription = stringResource(R.string.action_search))
                    }
                    IconButton(onClick = { showFilters = true }) {
                        BadgedBox(badge = {
                            if (state.filter.sheetFilterCount > 0) Badge { Text(state.filter.sheetFilterCount.toString()) }
                        }) {
                            Icon(Icons.Outlined.FilterList, contentDescription = stringResource(R.string.action_filter))
                        }
                    }
                }
            }
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            when {
                state.loading -> Loading()
                state.error != null && state.entries.isEmpty() -> ErrorState(state.error!!, onRetry = vm::retry)
                else -> Column(Modifier.fillMaxSize()) {
                    if (state.error != null && state.entries.isNotEmpty()) {
                        Row(
                            Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerLow).padding(start = 16.dp, end = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            ErrorText(state.error!!, Modifier.weight(1f))
                            TextButton(onClick = vm::retry) { Text(stringResource(R.string.action_retry)) }
                            IconButton(onClick = vm::dismissError) {
                                Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.action_close), modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                    PullToRefreshBox(isRefreshing = state.refreshing, onRefresh = vm::refresh, modifier = Modifier.weight(1f)) {
                        TimelineList(state, vm, onOpenEntry, onOpenUnconfirmed, onEditFilters = { showFilters = true })
                    }
                }
            }
        }
    }

    if (showFilters) {
        FilterSheet(
            filter = state.filter,
            accounts = state.accounts.values.toList(),
            onApply = {
                vm.setFilter(it)
                showFilters = false
            },
            onDismiss = { showFilters = false },
        )
    }
}

@OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)
@Composable
private fun TimelineList(
    state: TimelineState,
    vm: TimelineViewModel,
    onOpenEntry: (String) -> Unit,
    onOpenUnconfirmed: (String?, Direction?) -> Unit,
    onEditFilters: () -> Unit,
) {
    val listState = rememberLazyListState()
    LaunchedEffect(listState, state.nextCursor) {
        snapshotFlow {
            val info = listState.layoutInfo
            (info.visibleItemsInfo.lastOrNull()?.index ?: 0) >= info.totalItemsCount - 6
        }.distinctUntilChanged().collect { nearEnd -> if (nearEnd) vm.loadMore() }
    }
    LazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
        item(key = "summary") {
            SummaryHeader(state.summary, state.filter)
        }
        if (!state.filter.isEmpty) {
            item(key = "chips") { ActiveFilters(state.filter, state.accounts, onChange = vm::setFilter, onEdit = onEditFilters) }
        }
        if (state.openUnconfirmed > 0) {
            item(key = "unconfirmed") {
                UnconfirmedBanner(state.openUnconfirmed, onClick = { onOpenUnconfirmed(state.filter.accountId, state.filter.direction) })
            }
        }
        if (state.entries.isEmpty()) {
            item(key = "empty") { EmptyHistory(filtered = !state.filter.isEmpty, onClear = { vm.setFilter(PixFilter()) }) }
        }
        state.groups.forEachIndexed { gi, group ->
            stickyHeader(key = "day-${group.day}") {
                val totals = state.dayTotals[group.day.toString()] ?: (group.inCents to group.outCents)
                DayHeader(Dates.dayHeader(group.day), totals.first, totals.second)
            }
            items(group.entries, key = { "${it.e2eId}|${it.accountId}" }) { entry ->
                val first = gi == 0 && entry === group.entries.first()
                val last = state.endReached && gi == state.groups.lastIndex && entry === group.entries.last()
                EntryRow(entry, state.accounts[entry.accountId], first, last, onClick = { onOpenEntry(entry.e2eId) })
            }
        }
        item(key = "footer") {
            Box(Modifier.fillMaxWidth().padding(vertical = 20.dp), contentAlignment = Alignment.Center) {
                when {
                    state.loadingMore -> CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(22.dp))
                    state.moreError != null -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        ErrorText(state.moreError)
                        TextButton(onClick = vm::loadMore) { Text(stringResource(R.string.action_retry)) }
                    }
                    state.endReached && state.entries.isNotEmpty() -> Text(
                        stringResource(R.string.end_of_history),
                        style = Ledger.monoSmall,
                        color = MaterialTheme.colorScheme.outline,
                    )
                }
            }
        }
    }
}

@Composable
private fun SummaryHeader(summary: Summary?, filter: PixFilter) {
    val total = summary?.total ?: return
    val period = when {
        filter.from != null && filter.to != null -> "${Dates.day(filter.from)} – ${Dates.day(filter.to)}"
        filter.from != null -> stringResource(R.string.period_since, Dates.day(filter.from))
        filter.to != null -> stringResource(R.string.period_until, Dates.day(filter.to))
        else -> stringResource(R.string.period_all_time)
    }
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(top = 4.dp, bottom = 12.dp)) {
        Text(
            "$period · " + pluralStringResource(R.plurals.pix_count, total.count.toInt(), total.count.toInt()),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(10.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            SummaryFigure(stringResource(R.string.summary_in), "+" + Money.brl(total.inCents), Ledger.colors.moneyIn, Modifier.weight(1f))
            SummaryFigure(stringResource(R.string.summary_out), "\u2212" + Money.brl(total.outCents), Ledger.colors.moneyOut, Modifier.weight(1f))
        }
        Spacer(Modifier.height(8.dp))
        SummaryFigure(
            stringResource(R.string.summary_net),
            Money.net(total.netCents),
            if (total.netCents >= 0) Ledger.colors.moneyIn else Ledger.colors.moneyOut,
            Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun SummaryFigure(label: String, value: String, color: Color, modifier: Modifier) {
    Column(modifier) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = Ledger.amount.copy(fontSize = MaterialTheme.typography.titleSmall.fontSize), color = color)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ActiveFilters(filter: PixFilter, accounts: Map<String, Account>, onChange: (PixFilter) -> Unit, onEdit: () -> Unit) {
    FlowRow(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp).padding(bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        @Composable
        fun chip(text: String, clear: PixFilter) {
            InputChip(
                selected = true,
                onClick = onEdit,
                label = { Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                trailingIcon = {
                    // The chip keeps its height; the tap area still reaches 48 dp around the icon.
                    IconButton(onClick = { onChange(clear) }, modifier = Modifier.size(32.dp)) {
                        Icon(
                            Icons.Outlined.Close,
                            contentDescription = stringResource(R.string.action_remove_filter),
                            modifier = Modifier.size(InputChipDefaults.IconSize),
                        )
                    }
                },
            )
        }
        filter.q?.let { chip("“$it”", filter.copy(q = null)) }
        filter.direction?.let {
            chip(stringResource(if (it == Direction.IN) R.string.direction_in else R.string.direction_out), filter.copy(direction = null))
        }
        filter.kind?.let { chip(stringResource(if (it == Kind.PIX) R.string.kind_pix else R.string.kind_refund), filter.copy(kind = null)) }
        filter.accountId?.let { id -> chip(accounts[id]?.let(::accountName) ?: id, filter.copy(accountId = null)) }
        if (filter.from != null || filter.to != null) {
            val text = listOfNotNull(filter.from?.let(Dates::day), filter.to?.let(Dates::day)).joinToString(" – ")
            chip(text, filter.copy(from = null, to = null))
        }
        if (filter.minCents != null || filter.maxCents != null) {
            val text = when {
                filter.minCents != null && filter.maxCents != null -> "${Money.brl(filter.minCents)} – ${Money.brl(filter.maxCents)}"
                filter.minCents != null -> "≥ ${Money.brl(filter.minCents)}"
                else -> "≤ ${Money.brl(filter.maxCents!!)}"
            }
            chip(text, filter.copy(minCents = null, maxCents = null))
        }
    }
}

@Composable
private fun UnconfirmedBanner(count: Long, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp)
            .padding(bottom = 8.dp)
            .background(MaterialTheme.colorScheme.surfaceContainerLow, MaterialTheme.shapes.small)
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            Icons.Outlined.PendingActions,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(18.dp),
        )
        Spacer(Modifier.width(10.dp))
        Text(
            pluralStringResource(R.plurals.unconfirmed_banner, count.toInt(), count.toInt()),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.weight(1f),
        )
        Icon(
            Icons.AutoMirrored.Outlined.KeyboardArrowRight,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.outline,
            modifier = Modifier.size(18.dp),
        )
    }
}

@Composable
private fun DayHeader(label: String, inCents: Long, outCents: Long) {
    Row(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface)
            .padding(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            label,
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.weight(1f),
        )
        if (inCents > 0) {
            Text("+" + Money.brl(inCents), style = Ledger.amountSmall, color = Ledger.colors.moneyIn)
        }
        if (inCents > 0 && outCents > 0) Spacer(Modifier.width(10.dp))
        if (outCents > 0) {
            Text("\u2212" + Money.brl(outCents), style = Ledger.amountSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

fun accountName(account: Account): String = account.label ?: account.bankName ?: account.ispb

/** One entry as a log line: graph rail, short id, counterparty, amount; account, time and note beneath. */
@Composable
fun EntryRow(entry: PixEntry, account: Account?, first: Boolean, last: Boolean, onClick: () -> Unit) {
    val graph = Ledger.colors.graph
    val dot = if (entry.direction == Direction.IN) Ledger.colors.moneyIn else MaterialTheme.colorScheme.onSurfaceVariant
    val surface = MaterialTheme.colorScheme.surface
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(end = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier
                .width(36.dp)
                .height(58.dp)
                .drawBehind {
                    val x = 20.dp.toPx()
                    val cy = size.height / 2
                    drawLine(graph, Offset(x, if (first) cy else 0f), Offset(x, if (last) cy else size.height), strokeWidth = 1.5.dp.toPx())
                    drawCircle(surface, radius = 5.dp.toPx(), center = Offset(x, cy))
                    if (entry.direction == Direction.IN) {
                        drawCircle(dot, radius = 4.dp.toPx(), center = Offset(x, cy))
                    } else {
                        drawCircle(dot, radius = 4.dp.toPx(), center = Offset(x, cy), style = androidx.compose.ui.graphics.drawscope.Stroke(1.5.dp.toPx()))
                    }
                },
        )
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(entry.shortId, style = Ledger.mono, color = Ledger.colors.segmentFree)
                Spacer(Modifier.width(8.dp))
                Text(
                    counterpartyLabel(entry),
                    style = MaterialTheme.typography.bodyMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (entry.kind == Kind.REFUND) {
                    Spacer(Modifier.width(6.dp))
                    Text(
                        stringResource(R.string.kind_refund),
                        style = MaterialTheme.typography.labelSmall,
                        color = Ledger.colors.refund,
                    )
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                val meta = listOfNotNull(account?.let(::accountName), Dates.time(entry.occurredAt), entry.description).joinToString(" · ")
                Text(
                    meta,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (entry.source == Source.RECEIPT_OCR) {
                    Spacer(Modifier.width(6.dp))
                    OcrMarker(compact = true)
                }
            }
        }
        Spacer(Modifier.width(12.dp))
        dev.drex.app.ui.components.AmountText(entry.amountCents, entry.direction)
    }
}

@Composable
fun counterpartyLabel(entry: PixEntry): String =
    entry.counterparty?.name ?: entry.counterparty?.key ?: entry.counterparty?.document ?: stringResource(R.string.counterparty_unknown)

@Composable
private fun EmptyHistory(filtered: Boolean, onClear: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 32.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            stringResource(if (filtered) R.string.empty_filtered else R.string.empty_history),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (filtered) TextButton(onClick = onClear) { Text(stringResource(R.string.action_clear_filters)) }
    }
}

@OptIn(ExperimentalMaterial3Api::class, kotlinx.coroutines.FlowPreview::class)
@Composable
private fun SearchBar(initial: String, onQuery: (String) -> Unit, onClose: () -> Unit) {
    var text by rememberSaveable { mutableStateOf(initial) }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    LaunchedEffect(Unit) {
        snapshotFlow { text }.drop(1).debounce(350).distinctUntilChanged().collect { onQuery(it.trim()) }
    }
    val sample = rememberRepository()?.isSample == true
    TopAppBar(
        navigationIcon = {
            IconButton(onClick = onClose) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = stringResource(R.string.action_close_search))
            }
        },
        title = {
            TextField(
                value = text,
                onValueChange = { text = it },
                placeholder = { Text(stringResource(R.string.search_hint), maxLines = 1, overflow = TextOverflow.Ellipsis) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { onQuery(text.trim()) }),
                colors = TextFieldDefaults.colors(
                    focusedContainerColor = Color.Transparent,
                    unfocusedContainerColor = Color.Transparent,
                    focusedIndicatorColor = Color.Transparent,
                    unfocusedIndicatorColor = Color.Transparent,
                ),
                modifier = Modifier.fillMaxWidth().focusRequester(focus),
            )
        },
        actions = {
            if (sample) SampleBadge(Modifier.padding(end = 4.dp))
            if (text.isNotEmpty()) {
                IconButton(onClick = { text = "" }) {
                    Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.action_clear))
                }
            }
        },
    )
}
