package com.kagenime.app

import android.graphics.BitmapFactory
import android.util.Base64
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import com.google.mlkit.vision.text.japanese.JapaneseTextRecognizerOptions
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.*
import kotlinx.coroutines.tasks.await
import org.json.JSONArray
import org.json.JSONObject

// Reader text and rasterized pages stay on the device. Only language models are downloaded.
internal class ReaderTranslation {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var job: Job? = null

    private suspend fun recognize(data: String, language: String): List<String> {
        require(data.length in 1..4400000)
        val bytes = Base64.decode(data, Base64.DEFAULT)
        val dims = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, dims)
        require(dims.outWidth in 1..1800 && dims.outHeight in 1..2800)
        val bitmap = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
        val recognizer = when(language) {
            "ja" -> TextRecognition.getClient(JapaneseTextRecognizerOptions.Builder().build())
            "ko" -> TextRecognition.getClient(KoreanTextRecognizerOptions.Builder().build())
            "zh" -> TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
            else -> TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        }
        try {
            val result = recognizer.process(InputImage.fromBitmap(bitmap, 0)).await()
            val blocks = result.textBlocks.sortedWith(compareBy(
                { (it.boundingBox?.top ?: 0) / 65 },
                { (it.boundingBox?.left ?: 0) * (if (language == "ja") -1 else 1) }
            ))
            return blocks.map { it.text.replace('\n',' ').trim() }.filter { it.any(Char::isLetter) }
        } finally { recognizer.close() }
    }

    private suspend fun translate(rows: List<String>, requested: String): JSONObject {
        val source = if (requested == "auto") {
            val identifier = LanguageIdentification.getClient()
            try {
                val detected = identifier.identifyLanguage(rows.joinToString(" ").take(1500)).await()
                TranslateLanguage.fromLanguageTag(detected) ?: TranslateLanguage.ENGLISH
            } finally { identifier.close() }
        } else requireNotNull(TranslateLanguage.fromLanguageTag(requested))
        val output = JSONArray()
        if (source == TranslateLanguage.INDONESIAN) {
            rows.forEach { output.put(it) }
        } else {
            val engine = Translation.getClient(TranslatorOptions.Builder()
                .setSourceLanguage(source).setTargetLanguage(TranslateLanguage.INDONESIAN).build())
            try {
                engine.downloadModelIfNeeded(DownloadConditions.Builder().build()).await()
                for (row in rows) {
                    currentCoroutineContext().ensureActive()
                    val parts = mutableListOf<String>()
                    var rest = row
                    while (rest.isNotEmpty()) {
                        val boundary = if (rest.length <= 850) rest.length else
                            rest.lastIndexOf(' ', 850).takeIf { it > 400 } ?: 850
                        val end = if (rest[boundary-1].isHighSurrogate()) boundary-1 else boundary
                        parts.add(engine.translate(rest.take(end)).await())
                        rest = rest.drop(end).trimStart()
                    }
                    output.put(parts.joinToString(" "))
                }
            } finally { engine.close() }
        }
        return JSONObject().put("source", source).put("lines", output)
    }

    fun start(call: NativeModule.PluginCall) {
        cancel()
        job = scope.launch {
            try {
                val reply = withTimeout(180000L) {
                    withContext(Dispatchers.Default) {
                        val language = call.getString("source","auto")
                        require(language in setOf("auto","en","ja","ko","zh"))
                        val encoded = call.getString("image","")
                        val rows = if (encoded.isNotEmpty()) recognize(encoded,language) else {
                            val input = JSONArray(call.getString("lines","[]"))
                            require(input.length() <= 120)
                            List(input.length()) { input.getString(it) }
                        }
                        require(rows.size <= 360 && rows.sumOf { it.length } <= 36000)
                        if (rows.isEmpty()) JSONObject().put("lines", JSONArray())
                        else translate(rows, language)
                    }
                }
                call.resolve(reply)
            } catch (_: TimeoutCancellationException) {
                call.reject("Unduhan model terlalu lama, periksa jaringan dan coba lagi")
            } catch (_: CancellationException) {
                call.reject("Terjemahan dibatalkan")
            } catch (_: Exception) {
                call.reject("Terjemahan gagal, periksa koneksi dan ruang penyimpanan")
            }
        }
    }
    fun cancel() { job?.cancel(); job = null }
    fun close() { scope.cancel() }
}
