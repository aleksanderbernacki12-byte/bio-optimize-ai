import { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";
import { extractHealthDocument } from "../services/openai/ocr";
import type { HealthDocumentType } from "../types";
import { useTranslation } from "react-i18next";
import { useNetworkStatus } from "../hooks/useNetworkStatus";
import OfflineBanner from "../components/OfflineBanner";

type Props = NativeStackScreenProps<RootStackParamList, "Scanner">;
type MimeType = "image/jpeg" | "image/png" | "application/pdf";

type DocTypeOption = {
  value: HealthDocumentType | "auto";
  label: string;
  hint: string;
  iconPath: string;
  color: string;
};

function getDocTypeOptions(t: (k: string) => string): DocTypeOption[] {
  return [
    { value: "auto", label: t("scanner.autoLabel"), hint: t("scanner.hints.auto"), iconPath: "M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2zM12 6v6l4 2", color: "#00E5C7" },
    { value: "blood_test", label: t("documentTypes.blood_test"), hint: t("scanner.hints.blood_test"), iconPath: "M12 2C8 2 5 5 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-4-3-7-7-7z", color: "#00E5C7" },
    { value: "hormone_panel", label: t("documentTypes.hormone_panel"), hint: t("scanner.hints.hormone_panel"), iconPath: "M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18", color: "#c084fc" },
    { value: "urine_analysis", label: t("documentTypes.urine_analysis"), hint: t("scanner.hints.urine_analysis"), iconPath: "M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2z", color: "#fbbf24" },
    { value: "ekg", label: t("documentTypes.ekg"), hint: t("scanner.hints.ekg"), iconPath: "M22 12h-4l-3 9L9 3l-3 9H2", color: "#f87171" },
    { value: "sleep_report", label: t("documentTypes.sleep_report"), hint: t("scanner.hints.sleep_report"), iconPath: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z", color: "#818cf8" },
    { value: "dxa_scan", label: t("documentTypes.dxa_scan"), hint: t("scanner.hints.dxa_scan"), iconPath: "M4.5 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0zM14.25 8.625a3.375 3.375 0 1 1 6.75 0 3.375 3.375 0 0 1-6.75 0zM1.5 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122zM17.25 19.128l-.001.144a2.25 2.25 0 0 1-.233.96 10.088 10.088 0 0 0 5.06-1.01.75.75 0 0 0 .42-.643 4.875 4.875 0 0 0-6.957-4.611 8.586 8.586 0 0 1 1.71 5.157v.003z", color: "#34d399" },
    { value: "microbiome", label: t("documentTypes.microbiome"), hint: t("scanner.hints.microbiome"), iconPath: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z", color: "#fb923c" },
    { value: "radiology", label: t("documentTypes.radiology"), hint: t("scanner.hints.radiology"), iconPath: "M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25zM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25z", color: "#94a3b8" },
    { value: "journal", label: t("documentTypes.journal"), hint: t("scanner.hints.journal"), iconPath: "M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9z", color: "#64748b" },
  ];
}

export default function ScannerScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const isOnline = useNetworkStatus();
  const DOC_TYPE_OPTIONS = getDocTypeOptions(t);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<MimeType>("image/jpeg");
  const [mode, setMode] = useState<"image" | "pdf">("image");
  const [selectedDocType, setSelectedDocType] = useState<HealthDocumentType | "auto">("auto");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  async function compressImage(uri: string): Promise<string> {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1920 } }],
      { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    return result.base64 ?? "";
  }

  function clearSelection() {
    setImageUri(null);
    setPdfName(null);
    setBase64(null);
    setError(null);
    setPermissionDenied(false);
  }

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      setPermissionDenied(true);
      return;
    }
    setPermissionDenied(false);

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: false,
      quality: 1,
    });

    if (!picked.canceled && picked.assets[0]) {
      const asset = picked.assets[0];
      clearSelection();
      setImageUri(asset.uri);
      const compressed = await compressImage(asset.uri);
      setBase64(compressed);
      setMimeType("image/jpeg");
    }
  }

  async function pickPdf() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        clearSelection();
        const b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: "base64",
        });
        setPdfName(asset.name);
        setBase64(b64);
        setMimeType("application/pdf");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("scanner.couldNotReadPdf"));
    }
  }

  async function analyzeDocument() {
    if (!base64) return;
    setIsLoading(true);
    setError(null);
    try {
      const hint = selectedDocType !== "auto" ? selectedDocType : undefined;
      const scanResult = await extractHealthDocument(base64, mimeType, hint);
      navigation.navigate("Results", {
        scanResult,
        scannedAt: new Date().toISOString(),
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t("scanner.analysisError"));
    } finally {
      setIsLoading(false);
    }
  }

  const hasFile = !!base64;
  const selectedOption = DOC_TYPE_OPTIONS.find((o) => o.value === selectedDocType)!;

  function handleUploadPress() {
    if (mode === "image") {
      pickImage();
    } else {
      pickPdf();
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0a0a0f" }}>
      {/* Top bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 14,
        }}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{
            width: 40, height: 40, borderRadius: 999,
            backgroundColor: "#16171f",
            borderWidth: 0.5, borderColor: "#1e2028",
            alignItems: "center", justifyContent: "center",
          }}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Path d="M15 5l-7 7 7 7" stroke="#f4f5f8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
        <Text style={{ color: "#f4f5f8", fontSize: 15, fontWeight: "600" }}>{t("scanner.uploadTitle")}</Text>
        <View style={{ width: 40 }} />
      </View>

      <OfflineBanner />

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Document type selector */}
        <View style={{ marginBottom: 20 }}>
          <Text style={{ color: "#8a8b91", fontSize: 12, fontWeight: "600", letterSpacing: 0.5, marginBottom: 10, paddingHorizontal: 20 }}>
            {t("scanner.documentType")}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {DOC_TYPE_OPTIONS.map((option) => {
              const active = selectedDocType === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  onPress={() => setSelectedDocType(option.value)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 999,
                    backgroundColor: active ? `${option.color}18` : "#16171f",
                    borderWidth: active ? 1 : 0.5,
                    borderColor: active ? option.color : "#1e2028",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path
                      d={option.iconPath}
                      stroke={active ? option.color : "#8a8b91"}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "600",
                      color: active ? option.color : "#8a8b91",
                    }}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Hint text for selected type */}
          <Text style={{ color: "#5a5b63", fontSize: 12, marginTop: 8, paddingHorizontal: 20 }}>
            {selectedOption.hint}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {/* Mode segmented control */}
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "#16171f",
              borderRadius: 999,
              padding: 4,
              marginBottom: 24,
              borderWidth: 0.5,
              borderColor: "#1e2028",
            }}
          >
            {(["image", "pdf"] as const).map((m) => {
              const active = mode === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    setMode(m);
                    clearSelection();
                  }}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: 999,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active ? "#1d1f2a" : "transparent",
                    borderWidth: active ? 0.5 : 0,
                    borderColor: "#252630",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "600",
                      color: active ? "#f4f5f8" : "#8a8b91",
                    }}
                  >
                    {m === "image" ? t("scanner.imagePhoto") : t("scanner.pdf")}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Permission denied state */}
          {permissionDenied && (
            <View
              style={{
                borderWidth: 1,
                borderColor: "rgba(245,158,11,0.3)",
                borderRadius: 24,
                paddingVertical: 36,
                paddingHorizontal: 24,
                alignItems: "center",
                backgroundColor: "rgba(245,158,11,0.06)",
                marginBottom: 20,
                gap: 12,
              }}
            >
              <Svg width={40} height={40} viewBox="0 0 24 24" fill="none">
                <Path d="M12 2L2 19h20L12 2z" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <Path d="M12 9v5M12 16.5v.5" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
              </Svg>
              <Text style={{ color: "#F59E0B", fontSize: 14, fontWeight: "600", textAlign: "center" }}>
                {t("scanner.photoDenied")}
              </Text>
              <Text style={{ color: "#8a8b91", fontSize: 13, textAlign: "center", lineHeight: 19 }}>
                {t("scanner.permissionDeniedMessage")}
              </Text>
              <TouchableOpacity
                onPress={() => Linking.openSettings()}
                style={{
                  marginTop: 4,
                  paddingHorizontal: 20,
                  paddingVertical: 10,
                  borderRadius: 999,
                  backgroundColor: "rgba(245,158,11,0.15)",
                  borderWidth: 1,
                  borderColor: "rgba(245,158,11,0.4)",
                }}
              >
                <Text style={{ color: "#F59E0B", fontSize: 14, fontWeight: "600" }}>
                  {t("scanner.openSettings")}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Upload zone */}
          {!hasFile && !permissionDenied && (
            <TouchableOpacity
              onPress={handleUploadPress}
              style={{
                borderWidth: 1.5,
                borderColor: `${selectedOption.color}4d`,
                borderStyle: "dashed",
                borderRadius: 24,
                paddingVertical: 52,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: `${selectedOption.color}08`,
                marginBottom: 20,
              }}
            >
              <View style={{ marginBottom: 20, position: "relative", width: 64, height: 64, alignItems: "center", justifyContent: "center" }}>
                <Svg width={64} height={64} viewBox="0 0 64 64" fill="none">
                  {/* Corner brackets */}
                  <Path d="M4 20 L4 4 L20 4" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M44 4 L60 4 L60 20" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M4 44 L4 60 L20 60" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M44 60 L60 60 L60 44" stroke={selectedOption.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  {/* Upload arrow */}
                  <Path d="M32 42 L32 24 M24 32 L32 24 L40 32" stroke={`${selectedOption.color}99`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
              <Text style={{ color: "#f4f5f8", fontSize: 16, fontWeight: "600", marginBottom: 6 }}>
                {mode === "image" ? t("scanner.selectImage") : t("scanner.selectPdf")}
              </Text>
              <Text style={{ color: "#8a8b91", fontSize: 13 }}>
                {mode === "image" ? t("scanner.jpgPng") : t("scanner.pdfFile")}
              </Text>
            </TouchableOpacity>
          )}

          {/* Image preview */}
          {imageUri && (
            <View style={{ marginBottom: 16 }}>
              <Image
                source={{ uri: imageUri }}
                style={{
                  width: "100%",
                  height: 260,
                  borderRadius: 20,
                  backgroundColor: "#16171f",
                }}
                resizeMode="contain"
              />
              <TouchableOpacity
                onPress={clearSelection}
                style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  width: 32,
                  height: 32,
                  borderRadius: 999,
                  backgroundColor: "rgba(10,10,15,0.8)",
                  borderWidth: 0.5,
                  borderColor: "#1e2028",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                  <Path d="M18 6L6 18M6 6l12 12" stroke="#f4f5f8" strokeWidth="2" strokeLinecap="round" />
                </Svg>
              </TouchableOpacity>
            </View>
          )}

          {/* PDF preview */}
          {pdfName && (
            <View
              style={{
                backgroundColor: "#16171f",
                borderWidth: 0.5,
                borderColor: "#1e2028",
                borderRadius: 18,
                paddingHorizontal: 16,
                paddingVertical: 16,
                marginBottom: 16,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: "rgba(255,181,71,0.12)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
                    stroke="#ffb547" strokeWidth="1.5" fill="none"
                  />
                  <Path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" stroke="#ffb547" strokeWidth="1.5" strokeLinecap="round" />
                </Svg>
              </View>
              <Text style={{ color: "#f4f5f8", fontSize: 14, fontWeight: "500", flex: 1 }} numberOfLines={2}>
                {pdfName}
              </Text>
              <TouchableOpacity onPress={clearSelection}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                  <Path d="M18 6L6 18M6 6l12 12" stroke="#8a8b91" strokeWidth="2" strokeLinecap="round" />
                </Svg>
              </TouchableOpacity>
            </View>
          )}

          {/* Hint pill */}
          {!hasFile && !permissionDenied && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                backgroundColor: `${selectedOption.color}0f`,
                borderRadius: 999,
                paddingHorizontal: 14,
                paddingVertical: 10,
                alignSelf: "center",
                marginBottom: 20,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: selectedOption.color }} />
              <Text style={{ color: selectedOption.color, fontSize: 12, fontWeight: "600" }}>
                {selectedDocType === "auto"
                  ? t("scanner.gptvision")
                  : t("scanner.analyzeType", { type: selectedOption.label.toLowerCase() })}
              </Text>
            </View>
          )}

          {/* Analyze button */}
          {hasFile && !isLoading && (
            <>
              <TouchableOpacity
                onPress={analyzeDocument}
                disabled={!isOnline}
                activeOpacity={isOnline ? 0.8 : 1}
                style={{
                  height: 56,
                  borderRadius: 999,
                  backgroundColor: isOnline ? selectedOption.color : "#1e2028",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 8,
                  shadowColor: selectedOption.color,
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: isOnline ? 0.3 : 0,
                  shadowRadius: 18,
                  elevation: isOnline ? 6 : 0,
                }}
              >
                <Text style={{ color: isOnline ? "#00211d" : "#4a4b55", fontSize: 16, fontWeight: "700" }}>
                  {t("scanner.analyze")}
                </Text>
              </TouchableOpacity>
              {!isOnline && (
                <Text style={{ color: "#5a5b62", fontSize: 12, textAlign: "center", marginBottom: 4 }}>
                  {t("scanner.offlineHint")}
                </Text>
              )}
            </>
          )}

          {hasFile && !isLoading && (
            <TouchableOpacity onPress={handleUploadPress} style={{ alignItems: "center", paddingVertical: 8 }}>
              <Text style={{ color: "#8a8b91", fontSize: 13 }}>{t("scanner.changeFile")}</Text>
            </TouchableOpacity>
          )}

          {isLoading && (
            <View style={{ alignItems: "center", paddingVertical: 32 }}>
              <ActivityIndicator size="large" color={selectedOption.color} />
              <Text style={{ color: "#8a8b91", marginTop: 12, fontSize: 14 }}>{t("scanner.analyzing")}</Text>
            </View>
          )}

          {error && (
            <Text style={{ color: "#ff5d6c", fontSize: 13, textAlign: "center", marginTop: 8 }}>
              {error}
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
