package dev.drex.app

import android.app.Application
import android.content.Context
import dev.drex.app.data.NetworkRepository
import dev.drex.app.data.PixRepository
import dev.drex.app.data.SampleRepository
import dev.drex.app.data.Session
import dev.drex.app.data.SessionStore
import dev.drex.app.model.Account
import dev.drex.app.model.PixFilter
import dev.drex.app.model.Connector
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** A secret to show once, then forget: ingest token + webhook URL, a new read token, or a new owner token. */
sealed interface Reveal {
    data class Ingest(
        val accountLabel: String,
        val connector: Connector,
        val token: String,
        val webhookUrl: String,
        val baseUrl: String,
        /** A new token for an existing account, rather than a newly connected one. */
        val rotated: Boolean = false,
    ) : Reveal {
        override fun toString() = "Ingest(<redacted>)"
    }
    data class Owner(val token: String, val baseUrl: String) : Reveal {
        override fun toString() = "Owner(<redacted>)"
    }
    data class Agent(val label: String, val token: String, val baseUrl: String) : Reveal {
        override fun toString() = "Agent(<redacted>)"
    }
}

class AppContainer(context: Context) {
    val sessions = SessionStore(context)

    /** One sample dataset per session, so the share target and the app see the same entries until sign-out. */
    private var sample: SampleRepository? = null

    private val _repository = MutableStateFlow(sessions.load()?.let(::repositoryFor))
    val repository: StateFlow<PixRepository?> = _repository.asStateFlow()

    /** Timeline filters, shared with Export so a download matches what is on screen. */
    val filter = MutableStateFlow(PixFilter())

    /** One-time secret handed from the screen that created it to the screen that shows it. */
    val reveal = MutableStateFlow<Reveal?>(null)

    /** Bumped when something outside the timeline (a shared receipt, a new account) changes the history. */
    val historyVersion = MutableStateFlow(0)

    /** One-shot prefill for Connect when reconnecting a disconnected account from its card. */
    var reconnectAccount: Account? = null

    /** One-shot request from Export's Edit button for Timeline to open its filter sheet. */
    val openFilters = MutableStateFlow(false)

    fun signIn(session: Session) {
        sessions.save(session)
        filter.value = PixFilter()
        _repository.value = repositoryFor(session)
    }

    fun signOut() {
        sessions.clear()
        sample = null
        reconnectAccount = null
        filter.value = PixFilter()
        reveal.value = null
        _repository.value = null
    }

    private fun repositoryFor(session: Session): PixRepository = when (session) {
        Session.Sample -> sample ?: SampleRepository().also { sample = it }
        is Session.Remote -> NetworkRepository(session.baseUrl, session.token)
    }
}

class DrexApp : Application() {
    val container by lazy { AppContainer(this) }

    override fun onCreate() {
        super.onCreate()
        // Files handed to the share sheet last time (exports, receipt scratch) do not outlive the session.
        Thread {
            java.io.File(cacheDir, "exports").deleteRecursively()
            java.io.File(cacheDir, "share").deleteRecursively()
        }.start()
    }
}

val Context.container: AppContainer get() = (applicationContext as DrexApp).container
