import { Alert, Linking, Platform } from "react-native";

// MobCash utilisé au Burkina Faso : application caissier 1xBet installée
// par APK (superviseur), absente du Play Store. Le bouton doit ouvrir
// directement l'application déjà installée sur le téléphone, jamais le
// Play Store ni un site web. Le nom de package Android exact n'étant pas
// public, on essaie les packages candidats connus avec des intents
// Android explicites MAIN/LAUNCHER, puis le schéma mobcash://.
// Package exact lu le 29 décembre 2026 dans le manifeste de l'APK
// MobCash (version dev-cash) envoyée par Dramane :
// org.xbet.client.cashturk — essayé en premier.
// Si aucun candidat ne répond, on affiche seulement un message clair.
const CANDIDATE_PACKAGES = [
  "org.xbet.client.cashturk",
  "com.mobcash.es",
  "com.mobcash.app",
  "org.mobcash.app",
  "com.mobcash.android",
  "com.devcash.mobcash",
  "app.mobcash",
  "com.mobcash",
  "org.mobcash",
  "com.mobcash.bf",
  "bf.mobcash.app",
  "com.mobcash.burkina",
  "com.devcash.app",
  "org.devcash.mobcash",
  "com.cash.devcash",
];

function launcherIntentUrl(packageName: string): string {
  return (
    "intent://#Intent;" +
    "action=android.intent.action.MAIN;" +
    "category=android.intent.category.LAUNCHER;" +
    `package=${packageName};` +
    "end"
  );
}

export async function openMobCash(): Promise<void> {
  if (Platform.OS === "android") {
    // Méthode principale : module natif local qui appelle
    // PackageManager.getLaunchIntentForPackage (comme l'écran
    // d'accueil). Les intent:// via Linking ne suffisaient pas.
    try {
      const MobCashLauncher = (
        await import("../modules/mobcash-launcher/src")
      ).default;
      for (const packageName of CANDIDATE_PACKAGES) {
        const opened = await MobCashLauncher.openApp(packageName);
        if (opened) {
          return;
        }
      }
    } catch {
      // module natif indisponible : repli intent:// ci-dessous
    }

    for (const packageName of CANDIDATE_PACKAGES) {
      const url = launcherIntentUrl(packageName);
      try {
        // Ne pas se fier uniquement à canOpenURL (visibilité des packages
        // Android 11+) : tenter l'ouverture, passer au candidat suivant
        // si elle échoue.
        await Linking.openURL(url);
        return;
      } catch {
        // essayer le candidat suivant
      }
    }
  }

  for (const url of ["mobcash://", "mobcash://open"]) {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
        return;
      }
    } catch {
      // essayer le candidat suivant
    }
  }

  Alert.alert(
    "MobCash introuvable",
    "Ablo Service n'arrive pas à ouvrir MobCash directement sur ce téléphone. Vérifiez que MobCash est bien installé, puis réessayez. Si le problème continue, ouvrez MobCash depuis l'écran d'accueil du téléphone."
  );
}
