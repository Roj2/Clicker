package dev.roji.clicker

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private const val ALIAS = "clicker-token"
private const val KEYSTORE = "AndroidKeyStore"
private const val IV_BYTES = 12

/** Keeps the device token encrypted with a key that never leaves the phone's Keystore. */
class SecretStore(context: Context) {
  private val prefs = context.getSharedPreferences("secret", Context.MODE_PRIVATE)

  fun get(): String? {
    val saved = prefs.getString("token", null) ?: return null
    return try {
      val bytes = Base64.decode(saved, Base64.NO_WRAP)
      val cipher = cipher().apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_BYTES)) }
      String(cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES))
    } catch (e: Exception) {
      // After a phone restore the encrypted text can arrive without its key. Pairing again is the only way out.
      clear()
      null
    }
  }

  fun set(value: String) {
    try {
      write(value)
    } catch (e: Exception) {
      // A key the phone can no longer use would lose the pairing at the next start, so replace it once.
      KeyStore.getInstance(KEYSTORE).apply { load(null) }.deleteEntry(ALIAS)
      write(value)
    }
  }

  private fun write(value: String) {
    val cipher = cipher().apply { init(Cipher.ENCRYPT_MODE, key()) }
    val bytes = cipher.iv + cipher.doFinal(value.toByteArray())
    check(prefs.edit().putString("token", Base64.encodeToString(bytes, Base64.NO_WRAP)).commit())
  }

  fun clear() {
    prefs.edit().remove("token").commit()
  }

  private fun cipher() = Cipher.getInstance("AES/GCM/NoPadding")

  private fun key(): SecretKey {
    val store = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .build()
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE).apply { init(spec) }.generateKey()
  }
}
