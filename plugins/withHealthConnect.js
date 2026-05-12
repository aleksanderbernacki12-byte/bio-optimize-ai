const { withAndroidManifest } = require("@expo/config-plugins");

const HEALTH_READ_PERMISSIONS = [
  "android.permission.health.READ_HEART_RATE_VARIABILITY",
  "android.permission.health.READ_RESTING_HEART_RATE",
  "android.permission.health.READ_STEPS",
  "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
  "android.permission.health.READ_SLEEP",
];

function withHealthConnect(config) {
  return withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;

    // Permissions for each Health Connect data type
    if (!manifest["uses-permission"]) manifest["uses-permission"] = [];
    for (const name of HEALTH_READ_PERMISSIONS) {
      const exists = manifest["uses-permission"].some(
        (p) => p.$?.["android:name"] === name
      );
      if (!exists) {
        manifest["uses-permission"].push({ $: { "android:name": name } });
      }
    }

    // Required <queries> so Android lets us detect Health Connect app
    if (!manifest.queries) manifest.queries = [];
    manifest.queries.push({
      package: [{ $: { "android:name": "com.google.android.apps.healthdata" } }],
    });

    // Intent filter so Health Connect can show permission rationale UI
    const mainActivity = manifest.application[0].activity[0];
    if (!mainActivity["intent-filter"]) mainActivity["intent-filter"] = [];
    const alreadyHas = mainActivity["intent-filter"].some((f) =>
      f.action?.some(
        (a) =>
          a.$?.["android:name"] ===
          "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"
      )
    );
    if (!alreadyHas) {
      mainActivity["intent-filter"].push({
        action: [
          {
            $: {
              "android:name":
                "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE",
            },
          },
        ],
      });
    }

    return c;
  });
}

module.exports = withHealthConnect;
