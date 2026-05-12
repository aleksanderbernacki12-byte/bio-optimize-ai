import { View, Text } from "react-native";

type Kind = "ok" | "bad" | "warn" | "neutral";
type Size = "sm" | "lg";

const PALETTE: Record<Kind, { bg: string; fg: string; dot: string }> = {
  ok:      { bg: "rgba(0,229,199,0.13)",   fg: "#00E5C7", dot: "#00E5C7" },
  bad:     { bg: "rgba(255,93,108,0.14)",  fg: "#ff5d6c", dot: "#ff5d6c" },
  warn:    { bg: "rgba(255,181,71,0.14)",  fg: "#ffb547", dot: "#ffb547" },
  neutral: { bg: "rgba(255,255,255,0.06)", fg: "#8a8b91", dot: "#4a4b55" },
};

type Props = { kind?: Kind; label: string; size?: Size };

export default function BioBadge({ kind = "ok", label, size = "sm" }: Props) {
  const p = PALETTE[kind];
  const px = size === "lg" ? 12 : 8;
  const py = size === "lg" ? 6 : 3;
  const fs = size === "lg" ? 12 : 10.5;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: px,
        paddingVertical: py,
        borderRadius: 999,
        backgroundColor: p.bg,
      }}
    >
      <View style={{ width: 5, height: 5, borderRadius: 999, backgroundColor: p.dot }} />
      <Text style={{ color: p.fg, fontSize: fs, fontWeight: "600", letterSpacing: 0.2 }}>
        {label}
      </Text>
    </View>
  );
}
