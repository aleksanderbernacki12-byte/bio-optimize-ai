import { View, Text, TouchableOpacity, ScrollView, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { supabase } from "../services/supabase/client";
import type { BiomarkerLog } from "../types";
import { useTranslation } from "react-i18next";
import BodyMap from "../components/BodyMap";
import OfflineBanner from "../components/OfflineBanner";
import {
  type OrganId,
  type OrganStatus,
  ORGAN_BIOMARKER_MAP,
  ORGAN_I18N_KEY,
  ORGAN_CATEGORY,
  ORGAN_STATUS_COLORS,
  ALL_ORGAN_IDS,
} from "../constants/organBiomarkerMap";

type Props = NativeStackScreenProps<RootStackParamList, "BodyMap">;

const SCREEN_HEIGHT = Dimensions.get("window").height;

function computeOrganStatus(logs: BiomarkerLog[]): Record<OrganId, OrganStatus> {
  // Group logs by name, newest first
  const byName: Record<string, BiomarkerLog[]> = {};
  for (const log of logs) {
    if (!byName[log.name]) byName[log.name] = [];
    byName[log.name].push(log);
  }
  for (const key of Object.keys(byName)) {
    byName[key].sort((a, b) => new Date(b.testedAt).getTime() - new Date(a.testedAt).getTime());
  }

  const result = {} as Record<OrganId, OrganStatus>;

  for (const organ of ALL_ORGAN_IDS) {
    const names = ORGAN_BIOMARKER_MAP[organ];
    const relevantLogs = names.flatMap((n) => byName[n] ?? []);

    if (relevantLogs.length === 0) {
      result[organ] = "noData";
      continue;
    }

    // Deduplicate: take only the most recent entry per biomarker name
    const latest: Record<string, BiomarkerLog> = {};
    for (const log of relevantLogs) {
      if (!latest[log.name]) latest[log.name] = log;
    }
    const latestLogs = Object.values(latest);

    let hasCritical = false;
    let hasWarning = false;

    for (const log of latestLogs) {
      const { value, referenceMin, referenceMax, name } = log;
      const range = referenceMax - referenceMin;
      const center = (referenceMin + referenceMax) / 2;

      if (value < referenceMin * 0.8 || value > referenceMax * 1.2) {
        hasCritical = true;
        break;
      }

      if (value < referenceMin || value > referenceMax) {
        hasWarning = true;
      }

      // Trend check: compare with second most recent reading
      if (!hasCritical && range > 0) {
        const history = byName[name];
        if (history && history.length >= 2) {
          const prev = history[1];
          const distNow = Math.abs(value - center);
          const distPrev = Math.abs(prev.value - center);
          const deterioration = (distNow - distPrev) / range;
          if (deterioration > 0.15) hasWarning = true;
        }
      }
    }

    result[organ] = hasCritical ? "critical" : hasWarning ? "warning" : "normal";
  }

  return result;
}

const STATUS_LABEL_KEY: Record<OrganStatus, string> = {
  normal:   "organs.statusNormal",
  warning:  "organs.statusWarning",
  critical: "organs.statusCritical",
  noData:   "organs.statusNoData",
};

export default function BodyMapScreen({ navigation }: Props) {
  const { t } = useTranslation();

  const { data: logs = [] } = useQuery<BiomarkerLog[]>({
    queryKey: ["biomarker_logs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("biomarker_logs")
        .select("*")
        .order("tested_at", { ascending: false });
      if (!data) return [];
      return data.map((r: Record<string, unknown>) => ({
        id: r.id as string,
        userId: r.user_id as string,
        category: r.category as BiomarkerLog["category"],
        name: r.name as string,
        value: r.value as number,
        unit: r.unit as string,
        referenceMin: r.reference_min as number,
        referenceMax: r.reference_max as number,
        testedAt: r.tested_at as string,
        createdAt: r.created_at as string,
      }));
    },
  });

  const { data: profile } = useQuery({
    queryKey: ["user_profile"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase
        .from("user_profiles")
        .select("biological_sex")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
  });

  const organStatus = computeOrganStatus(logs);
  const sex = (profile?.biological_sex ?? null) as "male" | "female" | "other" | null;

  function handleOrganPress(organ: OrganId) {
    navigation.navigate("Tabs", {
      screen: "Dashboard",
      params: { initialCategory: ORGAN_CATEGORY[organ] },
    });
  }

  const mapHeight = Math.min(SCREEN_HEIGHT * 0.62, 480);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{
            width: 36, height: 36, borderRadius: 18,
            backgroundColor: "#16171f", alignItems: "center", justifyContent: "center",
            marginRight: 12,
          }}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path d="M19 12H5M5 12l7-7M5 12l7 7" stroke="#f4f5f8" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
        <Text style={{ color: "#f4f5f8", fontSize: 20, fontWeight: "700", letterSpacing: -0.4 }}>
          {t("organs.bodyMap")}
        </Text>
      </View>

      <OfflineBanner />

      {/* Body map */}
      <View style={{ height: mapHeight, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}>
        <BodyMap
          organStatus={organStatus}
          onOrganPress={handleOrganPress}
          sex={sex}
        />
      </View>

      {/* Hint */}
      <Text style={{ color: "#4a4b55", fontSize: 12, textAlign: "center", marginBottom: 12 }}>
        {t("organs.tapToExplore")}
      </Text>

      {/* Organ status chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        style={{ flexGrow: 0 }}
      >
        {ALL_ORGAN_IDS.map((id) => {
          const status = organStatus[id];
          const color = ORGAN_STATUS_COLORS[status];
          return (
            <TouchableOpacity
              key={id}
              onPress={() => handleOrganPress(id)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: status === "noData" ? "#1e2028" : `${color}55`,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 7,
                gap: 6,
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
              <Text style={{ color: "#f4f5f8", fontSize: 13, fontWeight: "600" }}>
                {t(ORGAN_I18N_KEY[id])}
              </Text>
              <Text style={{ color: color, fontSize: 11 }}>
                {t(STATUS_LABEL_KEY[status])}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
