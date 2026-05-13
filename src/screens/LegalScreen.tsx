import { ScrollView, View, Text, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { useTranslation } from "react-i18next";

type Props = NativeStackScreenProps<RootStackParamList, "Legal">;

const TITLE_KEY: Record<"privacy" | "terms" | "disclaimer", string> = {
  disclaimer: "legal.disclaimerTitle",
  privacy: "legal.privacyTitle",
  terms: "legal.termsTitle",
};

const BODY_KEY: Record<"privacy" | "terms" | "disclaimer", string> = {
  disclaimer: "legal.disclaimerFull",
  privacy: "legal.privacyFull",
  terms: "legal.termsFull",
};

export default function LegalScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { type } = route.params;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 }}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{
            width: 44, height: 44, borderRadius: 22,
            backgroundColor: "#16171f", alignItems: "center", justifyContent: "center",
            marginRight: 12,
          }}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path d="M19 12H5M5 12l7-7M5 12l7 7" stroke="#f4f5f8" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
        <Text style={{ color: "#f4f5f8", fontSize: 18, fontWeight: "700", letterSpacing: -0.3 }}>
          {t(TITLE_KEY[type])}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={{ color: "#9a9ba8", fontSize: 14, lineHeight: 22 }}>
          {t(BODY_KEY[type])}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
