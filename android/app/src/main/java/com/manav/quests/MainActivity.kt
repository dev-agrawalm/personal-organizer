package com.manav.quests

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/** Sign-in and status screen. The full app stays on the web; this exists to power the widget. */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val repo = Repo(this)
        SyncWorker.schedule(this)
        RewardNotifier.ensureChannel(this)
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
        }
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Color(0xFF8B7BFF), background = Color(0xFF14121F), surface = Color(0xFF14121F))) {
                Surface(Modifier.fillMaxSize()) {
                    var email by remember { mutableStateOf(repo.api.session?.email ?: "") }
                    var password by remember { mutableStateOf("") }
                    var signedIn by remember { mutableStateOf(repo.api.session != null) }
                    var msg by remember { mutableStateOf("") }
                    var busy by remember { mutableStateOf(false) }
                    val scope = rememberCoroutineScope()

                    Column(Modifier.safeDrawingPadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Text("⚔️ Quests", style = MaterialTheme.typography.headlineMedium)
                        if (signedIn) {
                            Text("Signed in as $email. Add the Quests widget to your home screen: long-press the home screen → Widgets → Quests.")
                            Button(onClick = { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL))) }, Modifier.fillMaxWidth()) {
                                Text("Open the full app")
                            }
                            OutlinedButton(onClick = {
                                busy = true
                                scope.launch {
                                    repo.refresh()
                                    QuestWidget.redraw(this@MainActivity)
                                    msg = repo.lastError ?: "Widget refreshed."
                                    busy = false
                                }
                            }, Modifier.fillMaxWidth(), enabled = !busy) { Text("Refresh widget") }
                            OutlinedButton(onClick = {
                                repo.api.signOut()
                                signedIn = false
                                scope.launch { QuestWidget.redraw(this@MainActivity) }
                            }, Modifier.fillMaxWidth()) { Text("Sign out") }
                        } else {
                            Text("Sign in with the same account you use on the web app.")
                            OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Email") },
                                singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
                            OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), label = { Text("Password") },
                                singleLine = true, visualTransformation = PasswordVisualTransformation(),
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
                            Button(onClick = {
                                busy = true
                                msg = ""
                                scope.launch {
                                    try {
                                        repo.api.signIn(email.trim(), password)
                                        repo.refresh()
                                        QuestWidget.redraw(this@MainActivity)
                                        signedIn = true
                                        password = ""
                                    } catch (e: Exception) {
                                        msg = e.message ?: "Sign-in failed"
                                    }
                                    busy = false
                                }
                            }, Modifier.fillMaxWidth(), enabled = !busy && email.isNotBlank() && password.isNotEmpty()) {
                                Text(if (busy) "Signing in…" else "Sign in")
                            }
                        }
                        if (msg.isNotEmpty()) Text(msg, color = Color(0xFFF5C451))
                    }
                }
            }
        }
    }
}
