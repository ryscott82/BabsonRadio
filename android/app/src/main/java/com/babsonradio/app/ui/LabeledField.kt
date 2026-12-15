package com.babsonradio.app.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.material3.OutlinedTextField as M3OutlinedTextField

/**
 * Drop-in for Material's OutlinedTextField. At font scale 1.5 or more the floating label is dropped and the label sits above the field
 * (group H: floating labels clip at large text sizes). Only the parameters this app uses are passed through.
 */
@Composable
fun OutlinedTextField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: (@Composable () -> Unit)? = null,
    singleLine: Boolean = false,
    minLines: Int = 1,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    suffix: (@Composable () -> Unit)? = null,
) {
    val big = LocalDensity.current.fontScale >= 1.5f
    if (big && label != null) {
        Column(modifier) {
            androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) { label() }
            M3OutlinedTextField(value, onValueChange, Modifier.fillMaxWidth(), singleLine = singleLine, minLines = minLines,
                visualTransformation = visualTransformation, keyboardOptions = keyboardOptions, suffix = suffix)
        }
    } else {
        M3OutlinedTextField(value, onValueChange, modifier, label = label, singleLine = singleLine, minLines = minLines,
            visualTransformation = visualTransformation, keyboardOptions = keyboardOptions, suffix = suffix)
    }
}
