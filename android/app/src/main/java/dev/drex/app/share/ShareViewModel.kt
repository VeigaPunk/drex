package dev.drex.app.share

import android.app.Application
import android.content.Intent
import android.graphics.Bitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import dev.drex.app.container
import dev.drex.app.data.ApiException
import dev.drex.app.data.PixRepository
import dev.drex.app.data.Receipt
import dev.drex.app.model.Account
import dev.drex.app.model.Direction
import dev.drex.app.model.IngestItemResult
import dev.drex.app.model.IngestStatus
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** One shared receipt through the flow: read → (OCR) → dry run → review → save. */
data class ShareItem(
    val shared: Shared,
    /** The image, or the first rendered page of a PDF that had to be read by OCR. */
    val preview: Bitmap? = null,
    /** What is sent to the server; the same payload is used for the dry run and the real call. */
    val payload: Receipt? = null,
    val ocr: Boolean = false,
    val check: IngestItemResult? = null,
    val checkError: Throwable? = null,
    val saved: IngestItemResult? = null,
    val saveError: Throwable? = null,
    /** Chosen by the user for this receipt after the server could not tell which side is the owner; wins over the shared choice. */
    val direction: Direction? = null,
) {
    /** Worth a real call: the dry run would write something. */
    val savable: Boolean get() = check?.status == IngestStatus.CREATED || check?.status == IngestStatus.MERGED
}

sealed interface SharePhase {
    data object Reading : SharePhase
    data object NotSignedIn : SharePhase
    data object Nothing : SharePhase
    data class ReadFailed(val error: Throwable) : SharePhase
    data object Choose : SharePhase
    data object Checking : SharePhase
    data object Review : SharePhase
    data object Saving : SharePhase
    data object Done : SharePhase
}

data class ShareState(
    val phase: SharePhase = SharePhase.Reading,
    val items: List<ShareItem> = emptyList(),
    val accounts: List<Account>? = null,
    val accountsError: Throwable? = null,
    val accountId: String? = null,
    val direction: Direction? = null,
    val isSample: Boolean = false,
)

class ShareViewModel(app: Application) : AndroidViewModel(app) {
    private val container = app.container
    private val _state = MutableStateFlow(ShareState())
    val state: StateFlow<ShareState> = _state.asStateFlow()
    private var started = false

    private val repo: PixRepository? get() = container.repository.value

    /** Called from onCreate: copies the shared content out of the sender's URIs immediately. */
    fun start(intent: Intent) {
        if (started) return
        started = true
        val repo = repo
        if (repo == null) {
            _state.value = ShareState(phase = SharePhase.NotSignedIn)
            return
        }
        _state.update { it.copy(isSample = repo.isSample) }
        viewModelScope.launch {
            val items = try {
                ReceiptReader.read(getApplication(), intent)
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                _state.update { it.copy(phase = SharePhase.ReadFailed(e)) }
                return@launch
            }
            if (items.isEmpty()) {
                _state.update { it.copy(phase = SharePhase.Nothing) }
                return@launch
            }
            val previews = withContext(Dispatchers.IO) {
                items.map { s -> ShareItem(s, preview = (s as? Shared.Image)?.let { ReceiptReader.decode(it.bytes) }) }
            }
            _state.update { it.copy(phase = SharePhase.Choose, items = previews) }
            loadAccounts()
        }
    }

    fun loadAccounts() {
        val repo = repo ?: return
        viewModelScope.launch {
            try {
                val accounts = repo.accounts().filter { it.isConnected }
                val last = container.sessions.lastReceiptAccountId
                _state.update {
                    it.copy(
                        accounts = accounts,
                        accountsError = null,
                        accountId = it.accountId ?: accounts.firstOrNull { a -> a.id == last }?.id ?: accounts.singleOrNull()?.id,
                    )
                }
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                _state.update { it.copy(accountsError = e) }
            }
        }
    }

    fun selectAccount(id: String) = _state.update { it.copy(accountId = id) }
    fun selectDirection(d: Direction?) = _state.update { it.copy(direction = d) }

    /** Dry run every item; images and text-less PDFs are recognized on the device first. */
    fun check() {
        val repo = repo ?: return
        val s = _state.value
        val accountId = s.accountId ?: return
        container.sessions.lastReceiptAccountId = accountId
        _state.update { it.copy(phase = SharePhase.Checking) }
        viewModelScope.launch {
            val checked = s.items.map { item -> checkOne(repo, accountId, s.direction, item) }
            _state.update { it.copy(phase = SharePhase.Review, items = checked) }
        }
    }

    /** The server could not tell which side of [index] is the owner; the user chose [direction], so check it again with it. */
    fun chooseDirection(index: Int, direction: Direction) {
        val repo = repo ?: return
        val s = _state.value
        val accountId = s.accountId ?: return
        val item = s.items.getOrNull(index)?.takeIf { it.payload != null } ?: return
        _state.update { it.copy(phase = SharePhase.Checking) }
        viewModelScope.launch {
            val checked = dryRun(repo, accountId, direction, item.copy(direction = direction))
            _state.update { st -> st.copy(phase = SharePhase.Review, items = st.items.mapIndexed { i, old -> if (i == index) checked else old }) }
        }
    }

    private suspend fun checkOne(repo: PixRepository, accountId: String, direction: Direction?, item: ShareItem): ShareItem {
        val prepared = try {
            read(item)
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            return item.copy(checkError = e)
        }
        return dryRun(repo, accountId, item.direction ?: direction, prepared)
    }

    /** Turns the shared content into the text payload; images and text-less PDFs are recognized on the device. */
    private suspend fun read(item: ShareItem): ShareItem = when (val shared = item.shared) {
        is Shared.Text -> item.copy(payload = Receipt(shared.text, ocr = false))
        is Shared.Image -> {
            val bitmap = item.preview ?: throw ApiException(422, "unreadable_image", "")
            val text = ReceiptReader.recognize(bitmap)
            if (text.isBlank()) throw ApiException(422, "no_text", "")
            item.copy(payload = Receipt(ReceiptReader.capText(text), ocr = true), ocr = true)
        }
        // A PDF is read here, never sent: its text layer when it has one, else its rendered pages by OCR.
        is Shared.Pdf -> when (val pdf = ReceiptReader.readPdf(getApplication(), shared.bytes)) {
            is PdfRead.Text -> item.copy(payload = Receipt(pdf.text, ocr = false))
            is PdfRead.Recognized -> item.copy(payload = Receipt(pdf.text, ocr = true), ocr = true, preview = pdf.firstPage)
        }
    }

    /** Keeps the payload on failure, so a refused receipt can be sent again with a direction without reading it twice. */
    private suspend fun dryRun(repo: PixRepository, accountId: String, direction: Direction?, item: ShareItem): ShareItem =
        try {
            val response = repo.ingestReceipt(accountId, item.payload!!, direction, dryRun = true)
            item.copy(check = response.results.firstOrNull(), checkError = null, saveError = null)
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            item.copy(check = null, checkError = e, saveError = null)
        }

    fun save() {
        val repo = repo ?: return
        val s = _state.value
        val accountId = s.accountId ?: return
        _state.update { it.copy(phase = SharePhase.Saving) }
        viewModelScope.launch {
            val saved = s.items.map { item ->
                if (!item.savable || item.saved != null) return@map item
                try {
                    val r = repo.ingestReceipt(accountId, item.payload!!, item.direction ?: s.direction, dryRun = false)
                    item.copy(saved = r.results.firstOrNull(), saveError = null)
                } catch (e: Exception) {
                    if (e is CancellationException) throw e
                    item.copy(saveError = e)
                }
            }
            if (saved.any { it.saved != null }) container.historyVersion.value++
            val phase = if (saved.none { it.savable && it.saved == null }) SharePhase.Done else SharePhase.Review
            _state.update { it.copy(phase = phase, items = saved) }
        }
    }

    fun backToChoose() = _state.update {
        it.copy(phase = SharePhase.Choose, items = it.items.map { i -> i.copy(check = null, checkError = null, saveError = null, payload = null, direction = null) })
    }
}
