package expo.modules.mobcashlauncher

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Ouvre directement une application déjà installée sur le téléphone
// (MobCash, version Burkina Faso installée par APK) via
// PackageManager.getLaunchIntentForPackage, comme le fait l'écran
// d'accueil. Aucun Play Store, aucun site web.
class MobCashLauncherModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MobCashLauncher")

    AsyncFunction("openApp") { packageName: String ->
      val context: Context = appContext.reactContext
        ?: return@AsyncFunction false
      try {
        val intent: Intent? =
          context.packageManager.getLaunchIntentForPackage(packageName)
        if (intent == null) {
          false
        } else {
          intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          val activity = appContext.currentActivity
          if (activity != null) {
            activity.startActivity(intent)
          } else {
            context.startActivity(intent)
          }
          true
        }
      } catch (e: Exception) {
        false
      }
    }
  }
}
