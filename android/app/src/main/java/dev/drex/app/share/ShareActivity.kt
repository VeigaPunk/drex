package dev.drex.app.share

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.SwapVert
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.drex.app.MainActivity
import dev.drex.app.R
import dev.drex.app.data.ApiException
import dev.drex.app.format.Dates
import dev.drex.app.format.Documents
import dev.drex.app.model.Account
import dev.drex.app.model.Direction
import dev.drex.app.model.IngestItemResult
import dev.drex.app.model.IngestStatus
import dev.drex.app.model.Kind
import dev.drex.app.model.PixEntry
import dev.drex.app.ui.components.AmountText
import dev.drex.app.ui.components.E2eText
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.FieldRow
import dev.drex.app.ui.components.Hairline
import dev.drex.app.ui.components.LedgerCard
import dev.drex.app.ui.components.SampleBadge
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.errorMessage
import dev.drex.app.ui.theme.Ledger
import dev.drex.app.ui.theme.DrexTheme
import dev.drex.app.ui.timeline.accountName

/** Target of "share receipt" in any bank app: text, PDF or image receipts, reviewed before they are stored. */
class ShareActivity : ComponentActivity() {
    private val vm: ShareViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // Read now: the sender's URI grant lasts only as long as this activity.
        vm.start(intent)
        setContent {
            DrexTheme {
                val state by vm.state.collectAsStateWithLifecycle()
                ShareFlow(
                    state = state,
                    vm = vm,
                    onClose = ::finish,
                    onOpenApp = {
                        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
                        finish()
                    },
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ShareFlow(state: ShareState, vm: ShareViewModel, onClose: () -> Unit, onOpenApp: () -> Unit) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            stringResource(
                                when (state.phase) {
                                    SharePhase.Review, SharePhase.Saving -> R.string.share_review_title
                                    SharePhase.Done -> R.string.share_done_title
                                    else -> R.string.share_title
                                },
                            ),
                        )
                        if (state.isSample) {
                            Spacer(Modifier.width(8.dp))
                            SampleBadge()
                        }
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onClose) { Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.action_close)) }
                },
            )
        },
        bottomBar = { BottomActions(state, vm, onClose, onOpenApp) },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            when (val p = state.phase) {
                SharePhase.Reading -> Busy(stringResource(R.string.share_reading))
                SharePhase.Checking -> Busy(stringResource(R.string.share_checking))
                SharePhase.Saving -> Busy(stringResource(R.string.share_saving))
                SharePhase.NotSignedIn -> Message(stringResource(R.string.share_not_signed_in))
                SharePhase.Nothing -> Message(stringResource(R.string.share_nothing))
                is SharePhase.ReadFailed -> Message(
                    if (p.error is SharedTooLarge) stringResource(R.string.share_too_large) else stringResource(R.string.share_read_failed),
                )
                SharePhase.Choose -> Choose(state, vm)
                SharePhase.Review -> Review(state, saved = false, onDirection = vm::chooseDirection)
                SharePhase.Done -> Review(state, saved = true, onDirection = null)
            }
        }
    }
}

@Composable
private fun BottomActions(state: ShareState, vm: ShareViewModel, onClose: () -> Unit, onOpenApp: () -> Unit) {
    val pad = Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp)
    when (state.phase) {
        SharePhase.Choose -> Button(
            enabled = state.accountId != null,
            onClick = vm::check,
            modifier = pad,
        ) { Text(stringResource(R.string.share_read_action)) }
        SharePhase.Review -> Row(pad, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = vm::backToChoose, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.action_back)) }
            val count = state.items.count { it.savable && it.saved == null }
            Button(onClick = vm::save, enabled = count > 0, modifier = Modifier.weight(1f)) {
                Text(stringResource(R.string.share_save_action))
            }
        }
        SharePhase.Done -> Row(pad, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onOpenApp, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.share_open_history)) }
            Button(onClick = onClose, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.reveal_done)) }
        }
        SharePhase.NotSignedIn -> Button(onClick = onOpenApp, modifier = pad) { Text(stringResource(R.string.share_open_app)) }
        else -> Unit
    }
}

@Composable
private fun Busy(text: String) {
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
        Spacer(Modifier.height(12.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun Message(text: String) {
    Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun Choose(state: ShareState, vm: ShareViewModel) {
    Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp)) {
        SectionLabel(stringResource(R.string.share_received))
        LedgerCard {
            state.items.forEachIndexed { i, item ->
                if (i > 0) Hairline()
                SharedSummary(item)
            }
        }

        SectionLabel(stringResource(R.string.share_account))
        val accounts = state.accounts
        when {
            state.accountsError != null -> ErrorText(state.accountsError)
            accounts == null -> CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(22.dp))
            accounts.isEmpty() -> Text(stringResource(R.string.share_no_accounts), style = MaterialTheme.typography.bodyMedium)
            else -> LedgerCard {
                accounts.forEachIndexed { i, a ->
                    if (i > 0) Hairline()
                    AccountChoice(a, selected = state.accountId == a.id) { vm.selectAccount(a.id) }
                }
            }
        }

        SectionLabel(stringResource(R.string.share_direction))
        val options = listOf<Direction?>(null, Direction.OUT, Direction.IN)
        SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
            options.forEachIndexed { i, d ->
                SegmentedButton(
                    selected = state.direction == d,
                    onClick = { vm.selectDirection(d) },
                    shape = SegmentedButtonDefaults.itemShape(i, options.size),
                ) {
                    Text(
                        stringResource(
                            when (d) {
                                null -> R.string.share_direction_auto
                                Direction.OUT -> R.string.direction_out
                                Direction.IN -> R.string.direction_in
                            },
                        ),
                    )
                }
            }
        }
        Text(
            stringResource(R.string.share_review_note),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 12.dp, bottom = 24.dp),
        )
    }
}

@Composable
private fun SharedSummary(item: ShareItem) {
    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        when (val s = item.shared) {
            is Shared.Text -> {
                Icon(Icons.Outlined.Description, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.width(12.dp))
                Text(s.text.trim(), style = Ledger.monoSmall, maxLines = 6, overflow = TextOverflow.Ellipsis)
            }
            is Shared.Pdf -> {
                Icon(Icons.Outlined.PictureAsPdf, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(s.name ?: "PDF", style = MaterialTheme.typography.bodyMedium)
                    Text(
                        stringResource(R.string.share_pdf_note),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            is Shared.Image -> {
                item.preview?.let { Thumbnail(it, Modifier.width(56.dp).height(84.dp)) }
                    ?: Icon(Icons.Outlined.Image, contentDescription = null)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(s.name ?: stringResource(R.string.share_image), style = MaterialTheme.typography.bodyMedium)
                    Text(
                        stringResource(R.string.share_image_ocr_note),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun AccountChoice(a: Account, selected: Boolean, onSelect: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .selectable(selected = selected, onClick = onSelect, role = Role.RadioButton)
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = null)
        Spacer(Modifier.width(12.dp))
        Column {
            Text(accountName(a), style = MaterialTheme.typography.bodyMedium)
            Text(
                listOfNotNull(a.bankName, listOfNotNull(a.branch, a.number).joinToString(" / ").ifEmpty { null }).joinToString(" · "),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun Review(state: ShareState, saved: Boolean, onDirection: ((Int, Direction) -> Unit)?) {
    val account = state.accounts?.firstOrNull { it.id == state.accountId }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 16.dp)) {
        state.items.forEachIndexed { i, item ->
            Spacer(Modifier.height(12.dp))
            // After a failed save, what did get saved is shown as saved and stays as it is.
            val done = item.saved != null
            ReviewCard(item, account, saved || done, onDirection?.takeIf { !done }?.let { f -> { d: Direction -> f(i, d) } })
        }
    }
}

@Composable
private fun ReviewCard(item: ShareItem, account: Account?, saved: Boolean, onDirection: ((Direction) -> Unit)?) {
    val result = if (saved) item.saved ?: item.check else item.check
    val error = if (saved) item.saveError ?: item.checkError else item.checkError
    var zoom by remember { mutableStateOf(false) }
    LedgerCard {
        val api = error as? ApiException
        if (api != null && api.needsDirection) {
            DirectionQuestion(onDirection)
            return@LedgerCard
        }
        if (error != null) {
            // A refusal the server explains with a reason this app does not know yet is shown in the server's words;
            // the generic heading is for a receipt it could not read at all.
            val explained = api != null && api.code == ApiException.UNPARSEABLE_RECEIPT && api.reason != null
            Row(Modifier.padding(vertical = 12.dp), verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.ErrorOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                Spacer(Modifier.width(10.dp))
                Column {
                    Text(if (explained) api.message else stringResource(R.string.share_unreadable), style = MaterialTheme.typography.titleSmall)
                    if (!explained) {
                        Text(failureText(error), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            return@LedgerCard
        }
        val r = result ?: return@LedgerCard
        StatusLine(r, saved)
        val entry = r.entry
        Row(Modifier.padding(bottom = 8.dp), verticalAlignment = Alignment.Top) {
            if (item.ocr && item.preview != null) {
                Thumbnail(item.preview, Modifier.width(96.dp).heightIn(max = 180.dp).clickable { zoom = true })
                Spacer(Modifier.width(12.dp))
            }
            Column(Modifier.weight(1f)) {
                if (entry != null) EntryHead(entry, highlightId = item.ocr || r.repaired)
                else r.e2eId?.let { E2eText(it, spaced = true) }
            }
        }
        // The fields take the full width under the image, so names and banks do not wrap word by word.
        entry?.let { EntryFields(it, account) }
        item.direction?.let { chosen ->
            Notice(Icons.Outlined.SwapVert, stringResource(R.string.share_direction_chosen), warn = false)
            // A wrong guess shows up as a holder mismatch; the other side is one tap away.
            if (onDirection != null) {
                val other = if (chosen == Direction.IN) Direction.OUT else Direction.IN
                TextButton(onClick = { onDirection(other) }) {
                    Text(stringResource(if (other == Direction.IN) R.string.share_direction_choose_in else R.string.share_direction_choose_out))
                }
            }
        }
        item.saveError?.let {
            Notice(Icons.Outlined.ErrorOutline, stringResource(R.string.share_save_failed, errorMessage(it)), warn = true)
        }
        if (item.ocr) Notice(Icons.Outlined.WarningAmber, stringResource(R.string.share_ocr_warning), warn = true)
        if (r.repaired) Notice(Icons.Outlined.WarningAmber, stringResource(R.string.share_repaired_warning), warn = true)
        r.confirms?.let {
            Notice(
                Icons.Outlined.Link,
                stringResource(if (saved && item.saved != null) R.string.share_confirmed_done else R.string.share_confirms),
                warn = false,
            )
        }
        Spacer(Modifier.height(8.dp))
    }
    if (zoom && item.preview != null) {
        Dialog(onDismissRequest = { zoom = false }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Box(Modifier.fillMaxSize().background(Color.Black).clickable { zoom = false }, contentAlignment = Alignment.Center) {
                Image(item.preview.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize())
            }
        }
    }
}

/** The server read the receipt but cannot tell which side is the owner: the user answers, and the receipt is checked again. */
@Composable
private fun DirectionQuestion(onDirection: ((Direction) -> Unit)?) {
    Column(Modifier.padding(vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.Top) {
            Icon(Icons.Outlined.SwapVert, contentDescription = null, tint = Ledger.colors.warning)
            Spacer(Modifier.width(10.dp))
            Column {
                Text(stringResource(R.string.share_direction_unknown_title), style = MaterialTheme.typography.titleSmall)
                Text(
                    stringResource(R.string.share_direction_unknown_body),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (onDirection != null) {
            Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { onDirection(Direction.OUT) }, modifier = Modifier.weight(1f)) {
                    Text(stringResource(R.string.share_direction_choose_out))
                }
                OutlinedButton(onClick = { onDirection(Direction.IN) }, modifier = Modifier.weight(1f)) {
                    Text(stringResource(R.string.share_direction_choose_in))
                }
            }
        }
    }
}

@Composable
private fun StatusLine(r: IngestItemResult, saved: Boolean) {
    val (text, color) = when (r.status) {
        IngestStatus.CREATED -> stringResource(if (saved) R.string.status_created else R.string.status_will_create) to Ledger.colors.moneyIn
        IngestStatus.MERGED -> stringResource(if (saved) R.string.status_merged else R.string.status_will_merge) to Ledger.colors.moneyIn
        IngestStatus.DUPLICATE -> stringResource(R.string.status_duplicate) to MaterialTheme.colorScheme.onSurfaceVariant
        IngestStatus.UNCONFIRMED -> stringResource(R.string.status_unconfirmed) to Ledger.colors.warning
        IngestStatus.REJECTED -> stringResource(R.string.status_rejected, rejectReason(r)) to MaterialTheme.colorScheme.error
    }
    Row(Modifier.padding(top = 10.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(
            if (r.status == IngestStatus.REJECTED) Icons.Outlined.ErrorOutline else Icons.Outlined.CheckCircle,
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(16.dp),
        )
        Spacer(Modifier.width(6.dp))
        Text(text, style = MaterialTheme.typography.labelLarge, color = color)
    }
}

@Composable
private fun EntryHead(e: PixEntry, highlightId: Boolean) {
    val idModifier = if (highlightId) {
        Modifier
            .fillMaxWidth()
            .background(Ledger.colors.warningContainer, MaterialTheme.shapes.extraSmall)
            .border(1.dp, Ledger.colors.warning.copy(alpha = 0.4f), MaterialTheme.shapes.extraSmall)
            .padding(horizontal = 6.dp, vertical = 4.dp)
    } else {
        Modifier.padding(vertical = 4.dp)
    }
    E2eText(e.e2eId, idModifier, spaced = true)
    Spacer(Modifier.height(6.dp))
    AmountText(e.amountCents, e.direction, style = Ledger.amount.copy(fontSize = MaterialTheme.typography.titleLarge.fontSize))
    Text(Dates.dateTimeSeconds(e.occurredAt), style = MaterialTheme.typography.bodyMedium)
}

@Composable
private fun EntryFields(e: PixEntry, account: Account?) {
    FieldRow(
        stringResource(R.string.field_direction),
        stringResource(if (e.direction == Direction.IN) R.string.direction_in else R.string.direction_out) +
            if (e.kind == Kind.REFUND) " · " + stringResource(R.string.kind_refund) else "",
    )
    FieldRow(stringResource(R.string.field_counterparty), listOfNotNull(e.counterparty?.name, e.counterparty?.document).joinToString("\n").ifEmpty { null })
    FieldRow(stringResource(R.string.field_bank), e.counterparty?.bankName ?: e.counterparty?.ispb)
    FieldRow(stringResource(R.string.field_account), account?.let(::accountName) ?: e.accountId)
    e.description?.let { FieldRow(stringResource(R.string.field_description), it) }
}

@Composable
private fun Notice(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String, warn: Boolean) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(top = 6.dp)
            .background(
                if (warn) Ledger.colors.warningContainer else MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f),
                MaterialTheme.shapes.small,
            )
            .padding(10.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(icon, contentDescription = null, tint = if (warn) Ledger.colors.warning else MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(8.dp))
        Text(text, style = MaterialTheme.typography.bodySmall, color = if (warn) Ledger.colors.warning else MaterialTheme.colorScheme.onPrimaryContainer)
    }
}

@Composable
private fun Thumbnail(bitmap: android.graphics.Bitmap, modifier: Modifier) {
    Surface(shape = MaterialTheme.shapes.small, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = modifier) {
        Image(bitmap.asImageBitmap(), contentDescription = stringResource(R.string.share_source_image), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
    }
}

@Composable
private fun failureText(error: Throwable): String = when {
    error is ApiException && error.code == "no_text" -> stringResource(R.string.share_no_text)
    error is ApiException && error.code == "unreadable_image" -> stringResource(R.string.share_unreadable_image)
    error is ApiException && error.code == PdfReceipt.LOCKED -> stringResource(R.string.share_pdf_locked)
    error is ApiException && error.code == PdfReceipt.UNREADABLE -> stringResource(R.string.share_pdf_unreadable)
    error is ApiException && error.code == PdfReceipt.NOT_ONE_RECEIPT -> stringResource(R.string.share_not_one_receipt)
    else -> errorMessage(error)
}

@Composable
private fun rejectReason(r: IngestItemResult): String = when (r.reason) {
    "invalid_item" -> r.message ?: stringResource(R.string.reason_invalid_item)
    "invalid_e2e_id" -> stringResource(R.string.reason_invalid_e2e_id)
    "invalid_amount" -> stringResource(R.string.reason_invalid_amount)
    "invalid_timestamp" -> stringResource(R.string.reason_invalid_timestamp)
    "conflict" -> stringResource(R.string.reason_conflict)
    "holder_mismatch" -> stringResource(R.string.reason_holder_mismatch)
    else -> r.message ?: r.reason ?: "?"
}
