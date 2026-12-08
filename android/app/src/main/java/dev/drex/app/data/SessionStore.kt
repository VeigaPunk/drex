package dev.drex.app.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

sealed interface Session {
    data object Sample : Session
    data class Remote(val baseUrl: String, val token: String) : Session {
        override fun toString() = "Remote(baseUrl=$baseUrl, token=<redacted>)"
    }
}

/**
 * Where the app is connected. The owner token is encrypted with an AES-256-GCM key that lives in the
 * Android Keystore and never leaves it; only the ciphertext and IV are written to app preferences.
 */
class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)

    fun load(): Session? = when (prefs.getString(KEY_MODE, null)) {
        MODE_SAMPLE -> Session.Sample
        MODE_REMOTE -> {
            val url = prefs.getString(KEY_URL, null)
            val token = runCatching { decrypt() }.getOrNull()
            if (url != null && token != null) Session.Remote(url, token) else null
        }
        else -> null
    }

    fun save(session: Session) {
        when (session) {
            Session.Sample -> prefs.edit(commit = true) {
                clear()
                putString(KEY_MODE, MODE_SAMPLE)
            }
            is Session.Remote -> {
                val (iv, ct) = encrypt(session.token)
                prefs.edit(commit = true) {
                    clear()
                    putString(KEY_MODE, MODE_REMOTE)
                    putString(KEY_URL, session.baseUrl)
                    putString(KEY_IV, iv)
                    putString(KEY_TOKEN, ct)
                }
            }
        }
    }

    fun clear() {
        prefs.edit(commit = true) { clear() }
        runCatching { keyStore().deleteEntry(KEY_ALIAS) }
    }

    /** The account the share target used last, so the next receipt goes to the same place by default. */
    var lastReceiptAccountId: String?
        get() = prefs.getString(KEY_LAST_RECEIPT_ACCOUNT, null)
        set(value) = prefs.edit { putString(KEY_LAST_RECEIPT_ACCOUNT, value) }

    private fun keyStore(): KeyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

    private fun key(): SecretKey {
        (keyStore().getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    private fun encrypt(plain: String): Pair<String, String> {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val ct = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return b64(cipher.iv) to b64(ct)
    }

    private fun decrypt(): String? {
        val iv = prefs.getString(KEY_IV, null) ?: return null
        val ct = prefs.getString(KEY_TOKEN, null) ?: return null
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
        return String(cipher.doFinal(Base64.decode(ct, Base64.NO_WRAP)), Charsets.UTF_8)
    }

    private fun b64(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS = "drex_owner_token"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val KEY_MODE = "mode"
        const val KEY_URL = "base_url"
        const val KEY_IV = "token_iv"
        const val KEY_TOKEN = "token_ct"
        const val KEY_LAST_RECEIPT_ACCOUNT = "last_receipt_account"
        const val MODE_SAMPLE = "sample"
        const val MODE_REMOTE = "remote"
    }
}
