package dev.drex.app.ui.detail

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.TextButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.runtime.rememberCoroutineScope
import dev.drex.app.model.PixEntry
import dev.drex.app.model.UnconfirmedEntry
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.container
import kotlinx.coroutines.launch
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.SyncAlt
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.drex.app.R
import dev.drex.app.data.ApiException
import dev.drex.app.format.Dates
import dev.drex.app.format.Documents
import dev.drex.app.format.E2eParts
import dev.drex.app.format.LogFormat
import dev.drex.app.format.Money
import dev.drex.app.model.Bank
import dev.drex.app.model.Direction
import dev.drex.app.model.Kind
import dev.drex.app.model.PixDetail
import dev.drex.app.model.DrexJson
import dev.drex.app.model.Source
import dev.drex.app.ui.components.AmountText
import dev.drex.app.ui.components.E2eText
import dev.drex.app.ui.components.ErrorState
import dev.drex.app.ui.components.FieldRow
import dev.drex.app.ui.components.Hairline
import dev.drex.app.ui.components.LedgerCard
import dev.drex.app.ui.components.Loading
import dev.drex.app.ui.components.OcrMarker
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.copyToClipboard
import dev.drex.app.ui.components.rememberRepository
import dev.drex.app.ui.components.shareText
import dev.drex.app.ui.theme.Ledger
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive

private sealed interface DetailLoad {
    data object Loading : DetailLoad
    data class Ready(val details: List<PixDetail>) : DetailLoad
    data class Ambiguous(val candidates: List<String>) : DetailLoad
    data class Failed(val error: Throwable) : DetailLoad
}

@Composable
fun DetailScreen(id: String, onBack: () -> Unit, onOpenEntry: (String) -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    var load by remember(id) { mutableStateOf<DetailLoad>(DetailLoad.Loading) }
    var attempt by remember { mutableStateOf(0) }
    var agentBank by remember(id) { mutableStateOf<Bank?>(null) }
    var removing by remember { mutableStateOf<PixEntry?>(null) }
    var actionError by remember { mutableStateOf<Throwable?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(id, attempt) {
        load = DetailLoad.Loading
        load = try {
            DetailLoad.Ready(repo.pixDetail(id))
        } catch (e: ApiException) {
            val candidates = (e.details?.get("candidates") as? JsonArray)?.map { it.jsonPrimitive.content }
            if (e.code == "ambiguous_id" && candidates != null) DetailLoad.Ambiguous(candidates) else DetailLoad.Failed(e)
        } catch (e: Exception) {
            DetailLoad.Failed(e)
        }
    }
    val ready = load as? DetailLoad.Ready
    val e2e = ready?.details?.first()?.entry?.e2eId
    LaunchedEffect(e2e) {
        val parts = e2e?.let(E2eParts::decode) ?: return@LaunchedEffect
        // Only an all-digit agent can be a PSP's ISPB; an Open Finance initiator's CNPJ root is shown as is.
        if (parts.agentIsIspb) agentBank = runCatching { repo.banks(parts.agent).firstOrNull { it.ispb == parts.agent } }.getOrNull()
    }

    Scaffold(
        topBar = {
            PixTopBar(
                title = ready?.details?.first()?.entry?.shortId ?: id.takeLast(8),
                monoTitle = true,
                onBack = onBack,
            ) {
                if (ready != null) {
                    IconButton(onClick = { copyToClipboard(context, "e2e_id", ready.details.first().entry.e2eId, false) }) {
                        Icon(Icons.Outlined.ContentCopy, contentDescription = stringResource(R.string.action_copy_id))
                    }
                    IconButton(onClick = {
                        val text = ready.details.joinToString("\n") { LogFormat.medium(it.entry, it.account) }
                        shareText(context, text, ready.details.first().entry.e2eId)
                    }) {
                        Icon(Icons.Outlined.Share, contentDescription = stringResource(R.string.action_share_text))
                    }
                }
            }
        },
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            when (val l = load) {
                DetailLoad.Loading -> Loading()
                is DetailLoad.Failed -> ErrorState(l.error, onRetry = { attempt++ })
                is DetailLoad.Ambiguous -> Ambiguous(l.candidates, onOpenEntry)
                is DetailLoad.Ready -> DetailBody(
                    l.details, agentBank, onOpenEntry,
                    actionError = actionError,
                    onUnlink = { unc ->
                        scope.launch {
                            try {
                                repo.unlinkUnconfirmed(unc.id)
                                actionError = null
                                context.container.historyVersion.value++
                                attempt++
                            } catch (e: Exception) {
                                if (e is kotlinx.coroutines.CancellationException) throw e
                                actionError = e
                            }
                        }
                    },
                    onRemove = { removing = it },
                )
            }
        }
    }

    removing?.let { entry ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text(stringResource(R.string.remove_title)) },
            text = { Text(stringResource(R.string.remove_body)) },
            confirmButton = {
                TextButton(onClick = {
                    removing = null
                    scope.launch {
                        try {
                            repo.removeEntry(entry.e2eId, entry.accountId)
                            context.container.historyVersion.value++
                            onBack()
                        } catch (e: Exception) {
                            if (e is kotlinx.coroutines.CancellationException) throw e
                            actionError = e
                        }
                    }
                }) { Text(stringResource(R.string.action_remove), color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { removing = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}

@Composable
private fun Ambiguous(candidates: List<String>, onOpenEntry: (String) -> Unit) {
    Column(Modifier.padding(16.dp)) {
        Text(stringResource(R.string.detail_ambiguous), style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(12.dp))
        LedgerCard {
            candidates.forEachIndexed { i, c ->
                if (i > 0) Hairline()
                Row(
                    Modifier.fillMaxWidth().clickable { onOpenEntry(c) }.padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    E2eText(c, Modifier.weight(1f))
                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null)
                }
            }
        }
    }
}

@Composable
private fun DetailBody(
    details: List<PixDetail>,
    agentBank: Bank?,
    onOpenEntry: (String) -> Unit,
    actionError: Throwable?,
    onUnlink: (UnconfirmedEntry) -> Unit,
    onRemove: (PixEntry) -> Unit,
) {
    val first = details.first().entry
    val ownTransfer = details.size == 2
    Column(
        Modifier
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(bottom = 32.dp),
    ) {
        Hero(details, ownTransfer)

        SectionLabel(stringResource(R.string.detail_pix_id))
        IdCard(first.e2eId, agentBank)

        first.refundOf?.let { original ->
            SectionLabel(stringResource(R.string.detail_refund_of))
            LedgerCard {
                Row(
                    Modifier.fillMaxWidth().clickable { onOpenEntry(original) }.padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        E2eText(original)
                        Text(
                            stringResource(R.string.detail_open_original),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null)
                }
            }
        }

        details.forEach { detail ->
            val side = if (!ownTransfer) {
                stringResource(R.string.detail_fields)
            } else {
                stringResource(
                    if (detail.entry.direction == Direction.OUT) R.string.detail_side_out else R.string.detail_side_in,
                    detail.account?.label ?: detail.account?.bankName ?: detail.entry.accountId,
                )
            }
            SectionLabel(side)
            Fields(detail)
            detail.linkedUnconfirmed?.let { LinkedUnconfirmed(it, onUnlink) }
            detail.raw?.let { RawPayload(it) }
        }
        actionError?.let { ErrorText(it, Modifier.padding(top = 12.dp)) }
        Spacer(Modifier.height(16.dp))
        details.forEach { detail ->
            TextButton(
                onClick = { onRemove(detail.entry) },
                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
            ) {
                Icon(Icons.Outlined.DeleteOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    if (ownTransfer) stringResource(R.string.action_remove_side, detail.account?.label ?: detail.entry.accountId)
                    else stringResource(R.string.action_remove_entry),
                )
            }
        }
    }
}

/** What Open Finance reported for this same Pix, read through the confirmation link. */
@Composable
private fun LinkedUnconfirmed(u: UnconfirmedEntry, onUnlink: (UnconfirmedEntry) -> Unit) {
    Spacer(Modifier.height(8.dp))
    LedgerCard {
        Row(Modifier.padding(top = 10.dp, bottom = 2.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Outlined.Link, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(8.dp))
            Text(
                stringResource(R.string.linked_title),
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            )
        }
        FieldRow(stringResource(R.string.field_document), u.counterparty?.document, mono = true)
        FieldRow(stringResource(R.string.field_bank), listOfNotNull(u.counterparty?.ispb, u.counterparty?.bankName).joinToString(" · ").ifEmpty { null })
        FieldRow(stringResource(R.string.field_description), u.description)
        FieldRow(stringResource(R.string.field_occurred_at), Dates.dateTimeSeconds(u.occurredAt))
        FieldRow(stringResource(R.string.linked_bank_id), u.externalId, mono = true)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = { onUnlink(u) }) {
                Icon(Icons.Outlined.LinkOff, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text(stringResource(R.string.action_unlink))
            }
        }
    }
}

@Composable
private fun Hero(details: List<PixDetail>, ownTransfer: Boolean) {
    val e = details.first().entry
    val title = when {
        ownTransfer -> R.string.hero_own_transfer
        e.kind == Kind.REFUND && e.direction == Direction.IN -> R.string.hero_refund_in
        e.kind == Kind.REFUND -> R.string.hero_refund_out
        e.direction == Direction.IN -> R.string.hero_in
        else -> R.string.hero_out
    }
    Column(Modifier.padding(top = 8.dp, bottom = 4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (ownTransfer) {
                Icon(Icons.Outlined.SyncAlt, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
            }
            Text(stringResource(title), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (details.any { it.entry.source == Source.RECEIPT_OCR }) {
                Spacer(Modifier.width(8.dp))
                OcrMarker()
            }
        }
        Spacer(Modifier.height(4.dp))
        if (ownTransfer) {
            Text(Money.brl(e.amountCents), style = Ledger.amountLarge)
            val out = details.first { it.entry.direction == Direction.OUT }
            val inn = details.first { it.entry.direction == Direction.IN }
            Text(
                "${out.account?.label ?: out.entry.accountId}  →  ${inn.account?.label ?: inn.entry.accountId}",
                style = MaterialTheme.typography.titleMedium,
            )
        } else {
            AmountText(e.amountCents, e.direction, style = Ledger.amountLarge)
            Text(
                e.counterparty?.name ?: e.counterparty?.key ?: e.counterparty?.document ?: stringResource(R.string.counterparty_unknown),
                style = MaterialTheme.typography.titleMedium,
            )
        }
        Text(
            Dates.dateTimeSeconds(e.occurredAt) + if (ownTransfer) "" else "  ·  " + (details.first().account?.label ?: e.accountId),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        e.description?.let {
            Spacer(Modifier.height(6.dp))
            Text("“$it”", style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun IdCard(e2e: String, agentBank: Bank?) {
    val context = LocalContext.current
    val parts = E2eParts.decode(e2e)
    LedgerCard {
        Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            SelectionContainer(Modifier.weight(1f)) {
                E2eText(e2e, style = Ledger.mono.copy(fontSize = 14.sp, lineHeight = 20.sp), spaced = true)
            }
            IconButton(onClick = { copyToClipboard(context, "e2e_id", e2e, false) }) {
                Icon(Icons.Outlined.ContentCopy, contentDescription = stringResource(R.string.action_copy_id))
            }
        }
        if (parts == null) return@LedgerCard
        Hairline()
        val c = Ledger.colors
        FieldRow(stringResource(R.string.id_prefix), null) {
            Text(
                parts.prefix + "  " + stringResource(if (parts.isReturn) R.string.id_prefix_d else R.string.id_prefix_e),
                style = MaterialTheme.typography.bodyMedium,
                color = c.segmentPrefix,
            )
        }
        FieldRow(stringResource(R.string.id_agent), null) {
            Column {
                Text(parts.agent, style = Ledger.mono, color = c.segmentAgent)
                Text(
                    when {
                        agentBank != null -> agentBank.name
                        parts.agentIsIspb -> stringResource(R.string.id_agent_ispb_unknown)
                        else -> stringResource(R.string.id_agent_initiator)
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        FieldRow(stringResource(R.string.id_timestamp), null) {
            Column {
                Text(parts.stamp, style = Ledger.mono, color = c.segmentTime)
                Text(
                    parts.timestamp?.let { "${Dates.dateTime(it)} · ${Dates.utc(it).substring(11, 16)} UTC" }
                        ?: stringResource(R.string.id_timestamp_invalid),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        FieldRow(stringResource(R.string.id_sequence), null) {
            Text(parts.sequence, style = Ledger.mono, color = c.segmentFree)
        }
    }
}

@Composable
private fun Fields(detail: PixDetail) {
    val e = detail.entry
    val a = detail.account
    val cp = e.counterparty
    LedgerCard {
        FieldRow(stringResource(R.string.field_account), listOfNotNull(a?.label, a?.bankName).joinToString(" · ").ifEmpty { e.accountId })
        a?.let { acc ->
            val where = listOfNotNull(acc.branch, acc.number).joinToString(" / ")
            if (where.isNotEmpty()) FieldRow(stringResource(R.string.field_branch_number), where, mono = true)
        }
        FieldRow(stringResource(R.string.field_direction), stringResource(if (e.direction == Direction.IN) R.string.direction_in else R.string.direction_out))
        FieldRow(stringResource(R.string.field_kind), stringResource(if (e.kind == Kind.PIX) R.string.kind_pix else R.string.kind_refund))
        FieldRow(stringResource(R.string.field_amount), null) {
            Column {
                AmountText(e.amountCents, e.direction)
                Text(pluralStringResource(R.plurals.field_amount_cents, e.amountCents.toInt(), e.amountCents), style = Ledger.monoSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        FieldRow(stringResource(R.string.field_occurred_at), null) {
            Column {
                Text(Dates.dateTimeSeconds(e.occurredAt), style = MaterialTheme.typography.bodyMedium)
                Text(Dates.utc(e.occurredAt), style = Ledger.monoSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Hairline()
        FieldRow(stringResource(R.string.field_counterparty), cp?.name)
        // Shown exactly as received: banks mask documents in their own ways (`*`, `•`, `X`).
        FieldRow(stringResource(R.string.field_document), cp?.document, mono = true)
        FieldRow(stringResource(R.string.field_bank), listOfNotNull(cp?.ispb, cp?.bankName).joinToString(" · ").ifEmpty { null })
        FieldRow(stringResource(R.string.field_key), cp?.key, mono = true)
        Hairline()
        FieldRow(stringResource(R.string.field_txid), e.txid, mono = true)
        FieldRow(stringResource(R.string.field_description), e.description)
        FieldRow(stringResource(R.string.field_refund_of), e.refundOf, mono = true)
        FieldRow(stringResource(R.string.field_source), null) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(e.source.wire, style = Ledger.mono)
                if (e.source == Source.RECEIPT_OCR) {
                    Spacer(Modifier.width(8.dp))
                    OcrMarker(compact = true)
                }
            }
        }
        FieldRow(stringResource(R.string.field_ingested_at), e.ingestedAt?.let(Dates::dateTimeSeconds))
    }
}

@Composable
private fun RawPayload(raw: JsonElement) {
    var open by rememberSaveable { mutableStateOf(false) }
    val context = LocalContext.current
    val pretty = remember(raw) { prettyJson(raw) }
    Spacer(Modifier.height(8.dp))
    LedgerCard {
        Row(
            Modifier.fillMaxWidth().clickable { open = !open }.padding(vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                stringResource(R.string.detail_raw),
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                modifier = Modifier.weight(1f),
            )
            Icon(if (open) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore, contentDescription = null)
        }
        AnimatedVisibility(open) {
            Column {
                Hairline()
                SelectionContainer(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 10.dp)) {
                    Text(pretty, style = Ledger.monoSmall)
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    IconButton(onClick = { copyToClipboard(context, "raw", pretty, false) }) {
                        Icon(Icons.Outlined.ContentCopy, contentDescription = stringResource(R.string.action_copy))
                    }
                }
            }
        }
    }
}

/** Two-space indented JSON; a string payload (receipt text) is shown as its text. */
private fun prettyJson(raw: JsonElement): String {
    if (raw is JsonPrimitive && raw.isString) return raw.content
    val compact = DrexJson.encodeToString(JsonElement.serializer(), raw)
    val out = StringBuilder()
    var indent = 0
    var inString = false
    var escaped = false
    for (ch in compact) {
        if (inString) {
            out.append(ch)
            when {
                escaped -> escaped = false
                ch == '\\' -> escaped = true
                ch == '"' -> inString = false
            }
            continue
        }
        when (ch) {
            '"' -> { inString = true; out.append(ch) }
            '{', '[' -> { indent++; out.append(ch).append('\n').append("  ".repeat(indent)) }
            '}', ']' -> { indent--; out.append('\n').append("  ".repeat(indent)).append(ch) }
            ',' -> out.append(ch).append('\n').append("  ".repeat(indent))
            ':' -> out.append(": ")
            else -> out.append(ch)
        }
    }
    return out.toString()
}
