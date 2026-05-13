import { View, Text, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

function WrenchIcon() {
  return (
    <Svg width={36} height={36} viewBox="0 0 24 24" fill="none">
      <Path
        d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"
        stroke="#00E5C7"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function MaintenanceScreen({ message }: { message?: string | null }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f", alignItems: "center", justifyContent: "center", padding: 32 }}>
      {/* Icon orb */}
      <View
        style={{
          width: 88,
          height: 88,
          borderRadius: 999,
          backgroundColor: "rgba(0,229,199,0.07)",
          alignItems: "center",
          justifyContent: "center",
          shadowColor: "#00E5C7",
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.4,
          shadowRadius: 28,
          elevation: 12,
          marginBottom: 28,
        }}
      >
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            backgroundColor: "#00211d",
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: "rgba(0,229,199,0.35)",
          }}
        >
          <WrenchIcon />
        </View>
      </View>

      <Text
        style={{
          color: "#00E5C7",
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 3,
          textTransform: "uppercase",
          marginBottom: 12,
        }}
      >
        {t("maintenance.eyebrow")}
      </Text>

      <Text
        style={{
          color: "#f4f5f8",
          fontSize: 26,
          fontWeight: "800",
          textAlign: "center",
          letterSpacing: -0.8,
          lineHeight: 32,
          marginBottom: 14,
        }}
      >
        {t("maintenance.title")}
      </Text>

      <Text
        style={{
          color: "#8a8b91",
          fontSize: 14,
          textAlign: "center",
          lineHeight: 22,
          marginBottom: 40,
          maxWidth: 300,
        }}
      >
        {message ?? t("maintenance.body")}
      </Text>

      <TouchableOpacity
        onPress={() => queryClient.invalidateQueries({ queryKey: ["global_config_maintenance"] })}
        style={{
          height: 48,
          paddingHorizontal: 28,
          borderRadius: 999,
          backgroundColor: "#00E5C7",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: "#00211d", fontSize: 15, fontWeight: "700" }}>
          {t("maintenance.checkAgain")}
        </Text>
      </TouchableOpacity>

      {/* Decorative rings */}
      <View style={{ position: "absolute", bottom: 60, opacity: 0.04 }}>
        <Svg width={280} height={280} viewBox="0 0 280 280">
          <Circle cx={140} cy={140} r={130} stroke="#00E5C7" strokeWidth={1} fill="none" />
          <Circle cx={140} cy={140} r={100} stroke="#00E5C7" strokeWidth={1} fill="none" />
          <Circle cx={140} cy={140} r={70} stroke="#00E5C7" strokeWidth={1} fill="none" />
        </Svg>
      </View>
    </SafeAreaView>
  );
}
