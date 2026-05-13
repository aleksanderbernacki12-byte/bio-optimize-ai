const { withInfoPlist, withEntitlementsPlist } = require("@expo/config-plugins");

function withHealthKit(config) {
  config = withEntitlementsPlist(config, (c) => {
    c.modResults["com.apple.developer.healthkit"] = true;
    c.modResults["com.apple.developer.healthkit.access"] = [];
    return c;
  });

  config = withInfoPlist(config, (c) => {
    c.modResults["NSHealthShareUsageDescription"] =
      "Bio-Optimize AI reads your activity data (HRV, resting heart rate, steps, sleep) to automatically fill your daily health log.";
    c.modResults["NSHealthUpdateUsageDescription"] =
      "Bio-Optimize AI does not write data to Apple Health.";
    return c;
  });

  return config;
}

module.exports = withHealthKit;
