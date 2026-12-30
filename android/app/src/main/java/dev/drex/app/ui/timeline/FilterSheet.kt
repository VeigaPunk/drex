package dev.drex.app.ui.timeline

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.drex.app.R
import dev.drex.app.format.Dates
import dev.drex.app.format.Money
import dev.drex.app.model.Account
import dev.drex.app.model.Direction
import dev.drex.app.model.Kind
import dev.drex.app.model.PixFilter
import dev.drex.app.ui.components.SectionLabel
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun FilterSheet(filter: PixFilter, accounts: List<Account>, onApply: (PixFilter) -> Unit, onDismiss: () -> Unit) {
    var draft by remember { mutableStateOf(filter) }
    var minText by remember { mutableStateOf(filter.minCents?.let(Money::toInput).orEmpty()) }
    var maxText by remember { mutableStateOf(filter.maxCents?.let(Money::toInput).orEmpty()) }
    var picking by remember { mutableStateOf<String?>(null) }
    val today = Dates.today()

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .navigationBarsPadding(),
        ) {
            Text(stringResource(R.string.filters_title), style = MaterialTheme.typography.titleLarge)

            SectionLabel(stringResource(R.string.filter_direction))
            Segmented(
                options = listOf(null, Direction.IN, Direction.OUT),
                selected = draft.direction,
                label = {
                    stringResource(
                        when (it) {
                            null -> R.string.filter_any
                            Direction.IN -> R.string.direction_in
                            Direction.OUT -> R.string.direction_out
                        },
                    )
                },
                onSelect = { draft = draft.copy(direction = it) },
            )

            SectionLabel(stringResource(R.string.filter_kind))
            Segmented(
                options = listOf(null, Kind.PIX, Kind.REFUND),
                selected = draft.kind,
                label = {
                    stringResource(
                        when (it) {
                            null -> R.string.filter_any
                            Kind.PIX -> R.string.kind_pix
                            Kind.REFUND -> R.string.kind_refund
                        },
                    )
                },
                onSelect = { draft = draft.copy(kind = it) },
            )

            if (accounts.isNotEmpty()) {
                SectionLabel(stringResource(R.string.filter_account))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = draft.accountId == null,
                        onClick = { draft = draft.copy(accountId = null) },
                        label = { Text(stringResource(R.string.filter_all_accounts)) },
                    )
                    accounts.forEach { a ->
                        FilterChip(
                            selected = draft.accountId == a.id,
                            onClick = { draft = draft.copy(accountId = a.id) },
                            label = { Text(accountName(a)) },
                        )
                    }
                }
            }

            SectionLabel(stringResource(R.string.filter_period))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val thisMonth = today.withDayOfMonth(1) to today
                val last30 = today.minusDays(29) to today
                val lastMonth = today.minusMonths(1).withDayOfMonth(1).let { it to it.withDayOfMonth(it.lengthOfMonth()) }
                val thisYear = today.withDayOfYear(1) to today
                listOf(
                    R.string.period_this_month to thisMonth,
                    R.string.period_last_month to lastMonth,
                    R.string.period_last_30 to last30,
                    R.string.period_this_year to thisYear,
                ).forEach { (label, range) ->
                    FilterChip(
                        selected = draft.from == range.first && draft.to == range.second,
                        onClick = { draft = draft.copy(from = range.first, to = range.second) },
                        label = { Text(stringResource(label)) },
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                DateButton(stringResource(R.string.filter_from), draft.from, Modifier.weight(1f)) { picking = "from" }
                DateButton(stringResource(R.string.filter_to), draft.to, Modifier.weight(1f)) { picking = "to" }
            }

            val min = Money.parseReais(minText)
            val max = Money.parseReais(maxText)
            val amountInvalid = (minText.isNotBlank() && min == null) || (maxText.isNotBlank() && max == null)
            val amountInverted = min != null && max != null && min > max
            val from = draft.from
            val to = draft.to
            val dateInverted = from != null && to != null && from > to
            if (dateInverted) {
                Text(
                    stringResource(R.string.filter_date_range_error),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }

            SectionLabel(stringResource(R.string.filter_amount))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = minText,
                    onValueChange = { minText = it },
                    label = { Text(stringResource(R.string.filter_min)) },
                    prefix = { Text("R$ ") },
                    singleLine = true,
                    isError = minText.isNotBlank() && min == null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f),
                )
                OutlinedTextField(
                    value = maxText,
                    onValueChange = { maxText = it },
                    label = { Text(stringResource(R.string.filter_max)) },
                    prefix = { Text("R$ ") },
                    singleLine = true,
                    isError = maxText.isNotBlank() && max == null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f),
                )
            }
            if (amountInverted) {
                Text(
                    stringResource(R.string.filter_amount_range_error),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }

            Spacer(Modifier.height(24.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(
                    onClick = {
                        draft = PixFilter(q = filter.q)
                        minText = ""
                        maxText = ""
                    },
                    modifier = Modifier.weight(1f),
                ) { Text(stringResource(R.string.action_clear_filters)) }
                Button(
                    enabled = !amountInvalid && !amountInverted && !dateInverted,
                    onClick = {
                        onApply(draft.copy(minCents = min, maxCents = max))
                    },
                    modifier = Modifier.weight(1f),
                ) { Text(stringResource(R.string.action_apply)) }
            }
            Spacer(Modifier.height(16.dp))
        }
    }

    picking?.let { which ->
        val initial = if (which == "from") draft.from else draft.to
        val pickerState = rememberDatePickerState(
            initialSelectedDateMillis = initial?.atStartOfDay(ZoneOffset.UTC)?.toInstant()?.toEpochMilli(),
        )
        DatePickerDialog(
            onDismissRequest = { picking = null },
            confirmButton = {
                TextButton(onClick = {
                    // The picker works in UTC midnights; the filter is a São Paulo civil day.
                    val day = pickerState.selectedDateMillis?.let { Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }
                    draft = if (which == "from") draft.copy(from = day) else draft.copy(to = day)
                    picking = null
                }) { Text(stringResource(R.string.action_ok)) }
            },
            dismissButton = {
                TextButton(onClick = {
                    draft = if (which == "from") draft.copy(from = null) else draft.copy(to = null)
                    picking = null
                }) { Text(stringResource(R.string.action_clear)) }
            },
        ) {
            DatePicker(state = pickerState)
        }
    }
}

@Composable
private fun DateButton(label: String, value: LocalDate?, modifier: Modifier, onClick: () -> Unit) {
    OutlinedButton(onClick = onClick, modifier = modifier) {
        Icon(Icons.Outlined.CalendarMonth, contentDescription = null, modifier = Modifier.padding(end = 8.dp))
        Text(value?.let(Dates::day) ?: label)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun <T> Segmented(options: List<T>, selected: T, label: @Composable (T) -> String, onSelect: (T) -> Unit) {
    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
        options.forEachIndexed { i, option ->
            SegmentedButton(
                selected = option == selected,
                onClick = { onSelect(option) },
                shape = SegmentedButtonDefaults.itemShape(i, options.size),
            ) { Text(label(option)) }
        }
    }
}
