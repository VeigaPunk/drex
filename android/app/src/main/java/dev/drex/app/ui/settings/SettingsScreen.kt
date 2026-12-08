package dev.drex.app.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import dev.drex.app.BuildConfig
import dev.drex.app.R
import dev.drex.app.container
import dev.drex.app.format.Dates
import dev.drex.app.format.Documents
import dev.drex.app.model.Owner
import dev.drex.app.ui.components.ErrorText
import dev.drex.app.ui.components.FieldRow
import dev.drex.app.ui.components.LedgerCard
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.rememberRepository
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(onSignedOut: () -> Unit) {
    val repo = rememberRepository() ?: return
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var owner by remember { mutableStateOf<Owner?>(null) }
    var error by remember { mutableStateOf<Throwable?>(null) }
    var confirmSignOut by remember { mutableStateOf(false) }
    var erasing by remember { mutableStateOf(false) }

    LaunchedEffect(repo) {
        try {
            owner = repo.owner()
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            error = e
        }
    }

    Scaffold(topBar = { PixTopBar(stringResource(R.string.tab_settings)) }) { padding ->
        Column(
            Modifier
                .padding(padding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
        ) {
            SectionLabel(stringResource(R.string.settings_server))
            LedgerCard {
                if (repo.isSample) {
                    FieldRow(stringResource(R.string.settings_mode), stringResource(R.string.settings_mode_sample))
                } else {
                    FieldRow(stringResource(R.string.settings_address), repo.baseUrl, mono = true)
                    FieldRow(stringResource(R.string.settings_token), stringResource(R.string.settings_token_stored))
                }
            }

            SectionLabel(stringResource(R.string.settings_owner))
            LedgerCard {
                val o = owner
                FieldRow(stringResource(R.string.settings_owner_name), o?.name)
                FieldRow(
                    stringResource(if (o?.documentType == "cnpj") R.string.settings_cnpj else R.string.settings_cpf),
                    o?.document?.let(Documents::format),
                    mono = true,
                )
                FieldRow(stringResource(R.string.settings_owner_since), o?.createdAt?.let(Dates::dateTime))
                FieldRow(stringResource(R.string.settings_owner_id), o?.id, mono = true)
            }
            error?.let { ErrorText(it, Modifier.padding(top = 8.dp)) }

            Spacer(Modifier.height(20.dp))
            OutlinedButton(onClick = { confirmSignOut = true }, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.action_sign_out))
            }
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = { erasing = true },
                enabled = owner != null,
                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                modifier = Modifier.fillMaxWidth(),
            ) { Text(stringResource(R.string.action_erase_owner)) }

            SectionLabel(stringResource(R.string.settings_about))
            LedgerCard {
                Text(
                    stringResource(R.string.about_notice),
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(vertical = 8.dp),
                )
                Text(
                    stringResource(R.string.about_never_asks),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 8.dp),
                )
                FieldRow(stringResource(R.string.settings_version), BuildConfig.VERSION_NAME, mono = true)
                FieldRow(stringResource(R.string.settings_fonts), stringResource(R.string.settings_fonts_value))
            }
            Spacer(Modifier.height(32.dp))
        }
    }

    if (confirmSignOut) {
        AlertDialog(
            onDismissRequest = { confirmSignOut = false },
            title = { Text(stringResource(R.string.sign_out_title)) },
            text = { Text(stringResource(if (repo.isSample) R.string.sign_out_sample_body else R.string.sign_out_body)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmSignOut = false
                    context.container.signOut()
                    onSignedOut()
                }) { Text(stringResource(R.string.action_sign_out)) }
            },
            dismissButton = { TextButton(onClick = { confirmSignOut = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }

    owner?.let { o ->
        if (erasing) {
            var typed by remember { mutableStateOf("") }
            var busy by remember { mutableStateOf(false) }
            var eraseError by remember { mutableStateOf<Throwable?>(null) }
            val matches = Documents.normalize(typed) == o.document
            AlertDialog(
                onDismissRequest = { if (!busy) erasing = false },
                title = { Text(stringResource(R.string.erase_title)) },
                text = {
                    Column {
                        Text(stringResource(R.string.erase_body))
                        Spacer(Modifier.height(12.dp))
                        Text(stringResource(R.string.erase_type, Documents.format(o.document)), style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = typed,
                            onValueChange = { typed = it },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        eraseError?.let { ErrorText(it, Modifier.padding(top = 8.dp)) }
                    }
                },
                confirmButton = {
                    TextButton(
                        enabled = matches && !busy,
                        onClick = {
                            busy = true
                            scope.launch {
                                try {
                                    repo.deleteOwner()
                                    erasing = false
                                    context.container.signOut()
                                    onSignedOut()
                                } catch (e: Exception) {
                                    if (e is kotlinx.coroutines.CancellationException) throw e
                                    eraseError = e
                                } finally {
                                    busy = false
                                }
                            }
                        },
                    ) { Text(stringResource(R.string.action_erase), color = if (matches) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.outline) }
                },
                dismissButton = { TextButton(enabled = !busy, onClick = { erasing = false }) { Text(stringResource(R.string.action_cancel)) } },
            )
        }
    }
}
