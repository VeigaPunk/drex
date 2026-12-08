package dev.drex.app.model

import java.time.LocalDate

/** The contract's shared read filters. Dates are civil days in America/Sao_Paulo, both ends inclusive. */
data class PixFilter(
    val direction: Direction? = null,
    val kind: Kind? = null,
    val accountId: String? = null,
    val from: LocalDate? = null,
    val to: LocalDate? = null,
    val minCents: Long? = null,
    val maxCents: Long? = null,
    val counterpartyDocument: String? = null,
    val q: String? = null,
) {
    /** Query parameters in contract names; absent filters are not sent. */
    fun toQuery(): List<Pair<String, String>> = buildList {
        direction?.let { add("direction" to it.wire) }
        kind?.let { add("kind" to it.wire) }
        accountId?.let { add("account_id" to it) }
        from?.let { add("from" to it.toString()) }
        to?.let { add("to" to it.toString()) }
        minCents?.let { add("min_cents" to it.toString()) }
        maxCents?.let { add("max_cents" to it.toString()) }
        counterpartyDocument?.let { add("counterparty_document" to it) }
        q?.takeIf { it.isNotBlank() }?.let { add("q" to it.trim()) }
    }

    /** Filters set in the filter sheet (search is shown separately). */
    val sheetFilterCount: Int
        get() = listOf(direction, kind, accountId, from ?: to, minCents, maxCents).count { it != null }

    val isEmpty: Boolean get() = toQuery().isEmpty()
}

enum class ExportFormat(val wire: String, val extension: String, val mime: String) {
    JSONL("jsonl", "jsonl", "application/x-ndjson"),
    CSV("csv", "csv", "text/csv"),
    JSON("json", "json", "application/json"),
    SQLITE("sqlite", "sqlite", "application/vnd.sqlite3"),
}

enum class GroupBy(val wire: String) {
    MONTH("month"), DAY("day"), ACCOUNT("account"), COUNTERPARTY("counterparty"), DIRECTION("direction"),
}
