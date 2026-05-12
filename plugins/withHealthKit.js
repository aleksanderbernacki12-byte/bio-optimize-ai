const { withInfoPlist, withEntitlementsPlist } = require("@expo/config-plugins");

function withHealthKit(config) {
  config = withEntitlementsPlist(config, (c) => {
    c.modResults["com.apple.developer.healthkit"] = true;
    c.modResults["com.apple.developer.healthkit.access"] = [];
    return c;
  });

  config = withInfoPlist(config, (c) => {
    c.modResults["NSHealthShareUsageDescription"] =
      "Bio-Optimize AI läser din aktivitetsdata (HRV, vilopuls, steg, sömn) för att auto-fylla din dagliga logg.";
    c.modResults["NSHealthUpdateUsageDescription"] =
      "Bio-Optimize AI skriver inte till Apple Health.";
    return c;
  });

  return config;
}

module.exports = withHealthKit;
