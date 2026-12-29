import { Alert, Linking, Platform } from "react-native";

// MobCash (terminal caissier 1xBet) n'est pas publié sur Google Play :
// il s'installe par APK fourni par le superviseur, et son nom de package
// Android n'est pas public. On tente donc les schémas d'ouverture connus,
// puis on propose un repli clair (site officiel / recherche Play Store).
const CANDIDATE_URLS = [
  "mobcash://",
  "mobcash://open",
  "intent://#Intent;package=org.mobcash.app;end",
  "intent://#Intent;package=com.mobcash.app;end",
  "intent://#Intent;package=com.mobcash;end",
];

export async function openMobCash(): Promise<void> {
  for (const url of CANDIDATE_URLS) {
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
    "L'application MobCash ne semble pas installée sur ce téléphone, ou Ablo Service n'arrive pas à l'ouvrir directement. Installez-la depuis le site officiel, ou cherchez-la sur le Play Store.",
    [
      { text: "Annuler", style: "cancel" },
      {
        text: "Site officiel",
        onPress: () => Linking.openURL("https://mobcash.org").catch(() => {}),
      },
      {
        text: "Play Store",
        onPress: () =>
          Linking.openURL(
            Platform.OS === "android"
              ? "market://search?q=MobCash"
              : "https://play.google.com/store/search?q=MobCash"
          ).catch(() =>
            Linking.openURL("https://play.google.com/store/search?q=MobCash").catch(() => {})
          ),
      },
    ]
  );
}
