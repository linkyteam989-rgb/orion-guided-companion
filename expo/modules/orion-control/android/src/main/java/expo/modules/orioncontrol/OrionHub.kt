package expo.modules.orioncontrol

// Carries events from the services to the JS module, when one is alive.
object OrionHub {
  @Volatile
  var emit: ((String, Map<String, Any?>) -> Unit)? = null

  fun send(name: String, body: Map<String, Any?> = emptyMap()) {
    emit?.invoke(name, body)
  }
}
