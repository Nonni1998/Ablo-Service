const { withAndroidManifest } = require("@expo/config-plugins");

// Déclare les packages MobCash candidats dans <queries> pour qu'Android 11+
// laisse Ablo Service voir et ouvrir l'application MobCash déjà installée
// (version Burkina Faso, installée par APK, absente du Play Store).
const CANDIDATE_PACKAGES = [
  // Package exact du MobCash de Dramane (manifeste APK dev-cash).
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

function withMobCashQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.queries = [
      {
        package: CANDIDATE_PACKAGES.map((name) => ({
          $: { "android:name": name },
        })),
        intent: [
          {
            action: [
              { $: { "android:name": "android.intent.action.MAIN" } },
            ],
            category: [
              { $: { "android:name": "android.intent.category.LAUNCHER" } },
            ],
          },
          {
            action: [
              { $: { "android:name": "android.intent.action.VIEW" } },
            ],
            category: [
              { $: { "android:name": "android.intent.category.BROWSABLE" } },
            ],
            data: [{ $: { "android:scheme": "mobcash" } }],
          },
        ],
      },
    ];
    return cfg;
  });
}

module.exports = withMobCashQueries;
