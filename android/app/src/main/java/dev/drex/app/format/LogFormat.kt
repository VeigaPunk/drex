package dev.drex.app.format

import dev.drex.app.model.AccountRef
import dev.drex.app.model.Direction
import dev.drex.app.model.Kind
import dev.drex.app.model.PixEntry

/** The contract's `GET /v1/log` text, rebuilt on the device so an entry can be shared without a round trip. */
object LogFormat {
    /**
     * ```
     * pix E18236120202612071812s0a1b2c3d4e (out)
     * Account: Nubank pessoal · NU PAGAMENTOS - IP 0001/1234567-8
     * To:      MARIA DA SILVA <***.123.456-**> · ITAÚ UNIBANCO S.A.
     * Date:    2026-12-07 15:12:03 -03:00
     *
     *     R$ 150,00  almoço
     * ```
     */
    fun medium(entry: PixEntry, account: AccountRef?): String = buildString {
        append(if (entry.kind == Kind.REFUND) "refund" else "pix")
        append(' ').append(entry.e2eId).append(" (").append(entry.direction.wire).append(")\n")
        append("Account: ").append(accountLine(entry, account)).append('\n')
        entry.refundOf?.let { append("Refund-of: ").append(it).append('\n') }
        append(if (entry.direction == Direction.IN) "From:    " else "To:      ").append(counterpartyLine(entry)).append('\n')
        append("Date:    ").append(Dates.log(entry.occurredAt)).append('\n')
        append('\n')
        append("    ").append(Money.brl(entry.amountCents))
        entry.description?.takeIf { it.isNotBlank() }?.let { append("  ").append(clean(it)) }
        append('\n')
    }

    /** `1b2c3d4e 2026-12-07 15:12 - R$ 150,00 MARIA DA SILVA [Nubank pessoal]` */
    fun oneline(entry: PixEntry, account: AccountRef?): String = buildString {
        append(entry.shortId).append(' ')
        append(Dates.oneline(entry.occurredAt)).append(' ')
        append(if (entry.direction == Direction.IN) '+' else '-').append(' ')
        append(Money.brl(entry.amountCents))
        val cp = entry.counterparty
        append(' ').append(clean(cp?.name ?: cp?.document ?: "-"))
        accountName(account)?.let { append(" [").append(it).append(']') }
    }

    /** The bracket: label, else bank name, else ISPB. */
    private fun accountName(account: AccountRef?): String? = (account?.label ?: account?.bankName ?: account?.ispb)?.let(::clean)

    /** `<label> · <bank name> <branch>/<number>`; no label: no `<label> · `; unknown bank: its ISPB; neither branch nor number: no tail. */
    private fun accountLine(entry: PixEntry, account: AccountRef?): String {
        if (account == null) return entry.accountId
        val bank = account.bankName ?: account.ispb ?: account.id
        val head = if (account.label != null) "${account.label} · $bank" else bank
        val tail = if (account.branch == null && account.number == null) "" else " ${account.branch.orEmpty()}/${account.number.orEmpty()}"
        return clean(head + tail)
    }

    /** `NAME <document> · BANK`; a missing name prints as `-`, as the server's log does. */
    private fun counterpartyLine(entry: PixEntry): String {
        val cp = entry.counterparty
        val name = cp?.name ?: "-"
        val who = if (cp?.document != null) "$name <${cp.document}>" else name
        val bank = cp?.bankName
        return clean(if (bank != null) "$who · $bank" else who)
    }

    /** Fields come from third parties and the text may land in a terminal: control characters become `?`. */
    private fun clean(s: String): String = if (s.none { it.isISOControl() }) s else s.map { if (it.isISOControl()) '?' else it }.joinToString("")
}
