package com.manav.quests

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/** "+ Add task" from the widget: the same fields as the web app's Plan page (task, date from today on, optional time). */
class AddTaskActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val repo = Repo(this)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Color(0xFF8B7BFF), background = Color(0xFF14121F), surface = Color(0xFF14121F))) {
                Surface(Modifier.fillMaxSize()) {
                    var title by remember { mutableStateOf("") }
                    var date by remember { mutableStateOf(LocalDate.now()) }
                    var time by remember { mutableStateOf<String?>(null) }
                    var busy by remember { mutableStateOf(false) }
                    val scope = rememberCoroutineScope()

                    Column(Modifier.safeDrawingPadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Text("📝 Add task", style = MaterialTheme.typography.headlineSmall)
                        OutlinedTextField(title, { title = it }, Modifier.fillMaxWidth(), label = { Text("Task, e.g. Pick up parcel") }, singleLine = true)
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedButton(onClick = {
                                DatePickerDialog(this@AddTaskActivity, { _, y, m, d -> date = LocalDate.of(y, m + 1, d) }, date.year, date.monthValue - 1, date.dayOfMonth)
                                    .apply { datePicker.minDate = System.currentTimeMillis() - 1000 }
                                    .show()
                            }) { Text(if (date == LocalDate.now()) "Today" else date.format(DateTimeFormatter.ofPattern("EEE, MMM d"))) }
                            OutlinedButton(onClick = {
                                TimePickerDialog(this@AddTaskActivity, { _, h, m -> time = "%02d:%02d".format(h, m) }, 9, 0, true).show()
                            }) { Text(time ?: "Time (optional)") }
                            if (time != null) TextButton(onClick = { time = null }) { Text("Clear") }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedButton(onClick = { finish() }) { Text("Cancel") }
                            Button(
                                enabled = title.isNotBlank() && !busy,
                                onClick = {
                                    busy = true
                                    scope.launch {
                                        repo.addTask(title.trim(), date, time)
                                        QuestWidget.redraw(this@AddTaskActivity)
                                        finish()
                                    }
                                },
                            ) { Text("Add task") }
                        }
                    }
                }
            }
        }
    }
}
