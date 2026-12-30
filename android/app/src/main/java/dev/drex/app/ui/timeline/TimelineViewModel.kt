package dev.drex.app.ui.timeline

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dev.drex.app.AppContainer
import dev.drex.app.data.PixRepository
import dev.drex.app.format.DayGroup
import dev.drex.app.format.groupByCivilDay
import dev.drex.app.model.Account
import dev.drex.app.model.GroupBy
import dev.drex.app.model.PixEntry
import dev.drex.app.model.PixFilter
import dev.drex.app.model.Summary
import dev.drex.app.model.UnconfirmedState
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class TimelineState(
    val filter: PixFilter = PixFilter(),
    val summary: Summary? = null,
    /** Day totals from `/v1/summary?group_by=day`, so a day split across pages still shows its full totals. */
    val dayTotals: Map<String, Pair<Long, Long>> = emptyMap(),
    val entries: List<PixEntry> = emptyList(),
    val groups: List<DayGroup> = emptyList(),
    val accounts: Map<String, Account> = emptyMap(),
    val openUnconfirmed: Long = 0,
    val nextCursor: String? = null,
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val loadingMore: Boolean = false,
    val error: Throwable? = null,
    val moreError: Throwable? = null,
) {
    val endReached: Boolean get() = !loading && nextCursor == null
}

class TimelineViewModel(private val container: AppContainer) : ViewModel() {
    private val _state = MutableStateFlow(TimelineState())
    val state: StateFlow<TimelineState> = _state.asStateFlow()
    private var loadJob: Job? = null
    private var loadMoreJob: Job? = null

    private companion object {
        /** A screen and a half of rows: the cursor is followed as the list scrolls. */
        const val PAGE = 20
    }

    init {
        viewModelScope.launch {
            combine(container.repository, container.filter, container.historyVersion) { repo, filter, _ -> repo to filter }
                .collect { (repo, filter) -> if (repo != null) load(repo, filter, refreshing = false) }
        }
    }

    fun refresh() {
        val repo = container.repository.value ?: return
        load(repo, container.filter.value, refreshing = true)
    }

    fun retry() = refresh()

    fun dismissError() {
        _state.update { it.copy(error = null) }
    }

    private fun load(repo: PixRepository, filter: PixFilter, refreshing: Boolean) {
        loadJob?.cancel()
        loadMoreJob?.cancel()
        _state.update {
            if (refreshing) it.copy(refreshing = true, loadingMore = false, error = null)
            else TimelineState(filter = filter, accounts = it.accounts, openUnconfirmed = it.openUnconfirmed, loading = true)
        }
        loadJob = viewModelScope.launch {
            try {
                // A scope of their own: a failed call must surface here, not cancel the view model's scope and crash the app.
                val (accountList, s, p) = coroutineScope {
                    val summary = async { repo.summary(filter, GroupBy.DAY) }
                    val page = async { repo.pix(filter, cursor = null, limit = PAGE) }
                    val accounts = async { repo.accounts() }
                    Triple(accounts.await(), summary.await(), page.await())
                }
                _state.value = TimelineState(
                    filter = filter,
                    summary = s,
                    dayTotals = s.groups.associate { it.key to (it.inCents to it.outCents) },
                    entries = p.items,
                    groups = groupByCivilDay(p.items),
                    accounts = accountList.associateBy { it.id },
                    openUnconfirmed = countOpen(repo, filter, accountList),
                    nextCursor = p.nextCursor,
                    loading = false,
                )
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, refreshing = false, error = e) }
            }
        }
    }

    /** Open unconfirmed movements for the banner, matching what the unconfirmed list will show for this filter. */
    private suspend fun countOpen(repo: PixRepository, filter: PixFilter, accounts: List<Account>): Long =
        if (filter.accountId == null && filter.direction == null) {
            accounts.sumOf { it.unconfirmedCount }
        } else {
            runCatching {
                var cursor: String? = null
                var count = 0L
                do {
                    val page = repo.unconfirmed(UnconfirmedState.OPEN, filter.accountId, cursor, 500)
                    count += page.items.count { filter.direction == null || it.direction == filter.direction }
                    cursor = page.nextCursor
                } while (cursor != null)
                count
            }.getOrDefault(0)
        }

    fun loadMore() {
        val s = _state.value
        val cursor = s.nextCursor ?: return
        if (s.loadingMore || s.loading || s.refreshing) return
        val repo = container.repository.value ?: return
        _state.update { it.copy(loadingMore = true, moreError = null) }
        loadMoreJob = viewModelScope.launch {
            try {
                val page = repo.pix(s.filter, cursor, PAGE)
                _state.update {
                    // The filter or cursor moved on while this page was loading; its rows no longer belong here.
                    if (it.filter != s.filter || it.nextCursor != cursor) return@update it
                    val entries = it.entries + page.items
                    it.copy(entries = entries, groups = groupByCivilDay(entries), nextCursor = page.nextCursor, loadingMore = false)
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update {
                    if (it.filter != s.filter || it.nextCursor != cursor) return@update it
                    it.copy(loadingMore = false, moreError = e)
                }
            }
        }
    }

    fun setFilter(filter: PixFilter) {
        container.filter.value = filter
    }
}
