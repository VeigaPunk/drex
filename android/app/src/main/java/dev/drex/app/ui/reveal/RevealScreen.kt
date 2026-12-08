package dev.drex.app.ui.reveal

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.view.WindowManager
import java.util.WeakHashMap
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import dev.drex.app.R
import dev.drex.app.Reveal
import dev.drex.app.container
import dev.drex.app.model.Connector
import dev.drex.app.ui.accounts.connectorTitle
import dev.drex.app.ui.components.CopyBlock
import dev.drex.app.ui.components.PixTopBar
import dev.drex.app.ui.components.SectionLabel
import dev.drex.app.ui.components.shareText
import dev.drex.app.ui.theme.Ledger

/**
 * Blocks screenshots and the recents thumbnail while a secret is on screen. Counted per activity: during a
 * navigation transition the screen being left is disposed after the next one is composed, so a plain
 * add/clear would let the leaving form clear the flag while the token screen is already showing.
 */
@Composable
fun SecureWindow() {
    val activity = LocalContext.current.findActivity() ?: return
    DisposableEffect(activity) {
        val holders = secureHolders.getOrDefault(activity, 0)
        if (holders == 0) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        secureHolders[activity] = holders + 1
        onDispose {
            val left = secureHolders.getOrDefault(activity, 1) - 1
            if (left <= 0) {
                secureHolders.remove(activity)
                activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            } else {
                secureHolders[activity] = left
            }
        }
    }
}

/** Composables holding FLAG_SECURE, per activity; touched on the main thread only. */
private val secureHolders = WeakHashMap<Activity, Int>()

tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

/** The one place a new secret is shown: ingest token, owner token or agent token. Leaving it forgets the secret. */
@Composable
fun RevealScreen(onDone: () -> Unit) {
    val context = LocalContext.current
    val holder = context.container.reveal
    val reveal by holder.collectAsState()
    SecureWindow()
    // Once only: clearing the secret recomposes this screen with nothing to show while it animates out, and a
    // second onDone would pop the screen underneath too (Done after connecting an account landed on History).
    var finished by remember { mutableStateOf(false) }
    val finish = {
        if (!finished) {
            finished = true
            holder.value = null
            onDone()
        }
    }
    BackHandler(onBack = finish)
    val r = reveal
    if (r == null) {
        // Process death or a second visit: the secret is gone by design.
        LaunchedEffect(Unit) { finish() }
        return
    }
    val title = when (r) {
        is Reveal.Ingest -> stringResource(if (r.rotated) R.string.reveal_rotated_title else R.string.reveal_ingest_title, r.accountLabel)
        is Reveal.Owner -> stringResource(R.string.reveal_owner_title)
        is Reveal.Agent -> stringResource(R.string.reveal_agent_title)
    }
    Scaffold(topBar = { PixTopBar(title) }) { padding ->
        Column(
            Modifier
                .padding(padding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
        ) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(Ledger.colors.warningContainer, MaterialTheme.shapes.small)
                    .padding(12.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Icon(Icons.Outlined.Key, contentDescription = null, tint = Ledger.colors.warning, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(10.dp))
                Text(
                    stringResource(if (r is Reveal.Owner) R.string.reveal_owner_warning else R.string.reveal_once_warning),
                    style = MaterialTheme.typography.bodySmall,
                    color = Ledger.colors.warning,
                )
            }
            when (r) {
                is Reveal.Ingest -> IngestReveal(r)
                is Reveal.Owner -> {
                    SectionLabel(stringResource(R.string.reveal_owner_token))
                    CopyBlock(r.token, sensitive = true)
                    SectionLabel(stringResource(R.string.reveal_server))
                    CopyBlock(r.baseUrl)
                }
                is Reveal.Agent -> AgentReveal(r)
            }
            Spacer(Modifier.height(24.dp))
            val shareBody = when (r) {
                is Reveal.Ingest -> "${r.accountLabel}\ningest token: ${r.token}\nwebhook: ${r.webhookUrl}"
                is Reveal.Owner -> "${r.baseUrl}\nowner token: ${r.token}"
                is Reveal.Agent -> agentPrompt(context, r)
            }
            OutlinedButton(onClick = { shareText(context, shareBody) }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Outlined.Share, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.action_share))
            }
            Spacer(Modifier.height(8.dp))
            Button(onClick = finish, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.reveal_done)) }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun IngestReveal(r: Reveal.Ingest) {
    SectionLabel(stringResource(R.string.reveal_ingest_token))
    CopyBlock(r.token, sensitive = true)
    SectionLabel(stringResource(R.string.reveal_webhook_url))
    CopyBlock(r.webhookUrl, sensitive = true)
    Text(
        stringResource(R.string.reveal_webhook_help),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(top = 4.dp),
    )
    SectionLabel(stringResource(R.string.reveal_how_to_feed, stringResource(connectorTitle(r.connector))))
    when (r.connector) {
        Connector.API -> CopyBlock(
            "curl -X POST ${r.baseUrl}/v1/ingest/pix \\\n" +
                "  -H 'Authorization: Bearer ${r.token}' \\\n" +
                "  -H 'Content-Type: application/json' \\\n" +
                "  -d '{\"e2e_id\":\"E…\",\"direction\":\"out\",\"amount_cents\":15000,\"occurred_at\":\"2026-12-07T18:12:03Z\"}'",
            sensitive = true,
        )
        Connector.OPEN_FINANCE -> CopyBlock(
            "curl -X POST ${r.baseUrl}/v1/ingest/open-finance \\\n" +
                "  -H 'Authorization: Bearer ${r.token}' \\\n" +
                "  -H 'Content-Type: application/json' \\\n" +
                "  --data @transactions.json",
            sensitive = true,
        )
        Connector.BCB_PIX_WEBHOOK -> Text(stringResource(R.string.reveal_feed_bcb), style = MaterialTheme.typography.bodyMedium)
        Connector.RECEIPT -> Text(stringResource(R.string.reveal_feed_receipt), style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun AgentReveal(r: Reveal.Agent) {
    val context = LocalContext.current
    SectionLabel(stringResource(R.string.agent_block))
    CopyBlock(
        "DREX_URL=${r.baseUrl}\nDREX_TOKEN=${r.token}\n# start here: GET \$DREX_URL/v1/agent",
        sensitive = true,
    )
    SectionLabel(stringResource(R.string.agent_prompt))
    CopyBlock(agentPrompt(context, r), sensitive = true)
}

fun agentPrompt(context: Context, r: Reveal.Agent): String =
    context.getString(R.string.agent_prompt_text, r.baseUrl, r.token)
