import { View, Text } from "react-native";
import Svg, { Circle } from "react-native-svg";

export function scoreColor(score: number): string {
  if (score >= 80) return "#00E5C7";
  if (score >= 60) return "#f59e0b";
  if (score >= 40) return "#fb923c";
  return "#ff5d6c";
}

export default function HealthScoreRing({
  score,
  optimalCount,
  totalCount,
  size = 96,
}: {
  score: number;
  optimalCount: number;
  totalCount: number;
  size?: number;
}) {
  const STROKE = 7;
  const RADIUS = (size - STROKE) / 2;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const progress = totalCount === 0 ? 0 : score / 100;
  const dashOffset = CIRCUMFERENCE * (1 - progress);
  const color = scoreColor(score);

  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={RADIUS}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={RADIUS}
            stroke={color}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${CIRCUMFERENCE}`}
            strokeDashoffset={`${dashOffset}`}
            strokeLinecap="round"
            rotation="-90"
            origin={`${size / 2}, ${size / 2}`}
          />
        </Svg>
        <View
          style={{
            position: "absolute",
            top: 0, left: 0, right: 0, bottom: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontSize: 22,
              fontWeight: "800",
              color,
              letterSpacing: -0.5,
              lineHeight: 24,
            }}
          >
            {score}
          </Text>
          <Text
            style={{
              fontSize: 9,
              color: "#8a8b91",
              fontWeight: "600",
              letterSpacing: 0.5,
              marginTop: 1,
            }}
          >
            SCORE
          </Text>
        </View>
      </View>
      {totalCount > 0 && (
        <Text
          style={{
            fontSize: 12,
            color: "#8a8b91",
            marginTop: 8,
            textAlign: "center",
          }}
        >
          {optimalCount} av {totalCount} värden är optimala
        </Text>
      )}
    </View>
  );
}
