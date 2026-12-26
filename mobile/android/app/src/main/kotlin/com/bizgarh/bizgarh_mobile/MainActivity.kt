package com.bizgarh.bizgarh_mobile

import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.IOException

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Study PDFs and certificates downloaded on the lesson screen.
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "bizgarh/files")
            .setMethodCallHandler { call, result ->
                try {
                    when (call.method) {
                        "save" -> result.success(
                            save(call.argument("name")!!, call.argument("mime")!!, call.argument("bytes")!!).toString()
                        )
                        "open" -> {
                            startActivity(
                                Intent(Intent.ACTION_VIEW, Uri.parse(call.argument<String>("uri")!!))
                                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            )
                            result.success(true)
                        }
                        else -> result.notImplemented()
                    }
                } catch (e: Exception) {
                    result.error(call.method, e.message, null)
                }
            }
    }

    private fun save(name: String, mime: String, bytes: ByteArray): Uri {
        // Older phones need a storage permission for this; there the browser downloads it instead.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) throw IOException("Android 10 or newer")
        val row = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
        }
        val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, row) ?: throw IOException("No Downloads folder")
        contentResolver.openOutputStream(uri).use { (it ?: throw IOException("Not writable")).write(bytes) }
        return uri
    }
}
