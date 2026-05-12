import { useEffect, useRef } from "react";
import { Animated } from "react-native";
import Svg, {
  Path,
  Ellipse,
  Circle,
  Line,
  Text as SvgText,
  G,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  type OrganId,
  type OrganStatus,
  ORGAN_I18N_KEY,
  ORGAN_STATUS_COLORS,
  ALL_ORGAN_IDS,
} from "../constants/organBiomarkerMap";

// Animated wrapper for SVG groups — used to pulse critical organs
const AnimatedG = Animated.createAnimatedComponent(G);

// Male body silhouette — broader shoulders, straighter waist
const MALE_BODY_PATH =
  "M100 8 C88 8 80 16 78 24 C76 30 76 36 78 42 C70 44 62 50 58 58 C52 68 48 80 46 94 C44 106 44 116 46 124 C48 132 52 138 54 148 C56 158 56 170 54 182 C52 194 50 206 52 218 C54 226 58 232 60 238 L62 256 C62 260 64 262 68 262 C70 262 72 260 72 258 L74 244 C76 236 78 228 80 224 C82 220 86 218 90 218 C92 218 94 218 96 220 L100 228 L104 220 C106 218 108 218 110 218 C114 218 118 220 120 224 C122 228 124 236 126 244 L128 258 C128 260 130 262 132 262 C136 262 138 260 138 256 L140 238 C142 232 146 226 148 218 C150 206 148 194 146 182 C144 170 144 158 146 148 C148 138 152 132 154 124 C156 116 156 106 154 94 C152 80 148 68 142 58 C138 50 130 44 122 42 C124 36 124 30 122 24 C120 16 112 8 100 8 Z";

// Female body silhouette — narrower shoulders, curved waist, wider hips
const FEMALE_BODY_PATH =
  "M100 8 C89 8 81 16 79 24 C77 30 77 36 79 42 C72 44 64 50 60 58 C55 67 51 79 49 92 C47 103 47 113 49 121 C51 129 55 135 55 143 C55 151 53 161 51 173 C50 181 50 189 52 197 C55 207 62 215 68 222 C72 227 76 234 78 242 L80 256 C80 260 82 262 86 262 C88 262 90 260 90 258 L91 246 C92 240 94 234 96 230 C98 226 100 224 100 224 C100 224 102 226 104 230 C106 234 108 240 109 246 L110 258 C110 260 112 262 114 262 C118 262 120 260 120 256 L122 242 C124 234 128 227 132 222 C138 215 145 207 148 197 C150 189 150 181 149 173 C147 161 145 151 145 143 C145 135 149 129 151 121 C153 113 153 103 151 92 C149 79 145 67 140 58 C136 50 128 44 121 42 C123 36 123 30 121 24 C119 16 111 8 100 8 Z";

const SPINE_PATH = "M100 68 L100 210";
const RIBS_PATH =
  "M100 88 C92 88 84 90 78 96 M100 88 C108 88 116 90 122 96 M100 100 C91 100 82 102 76 108 M100 100 C109 100 118 102 124 108 M100 112 C91 112 82 114 76 120 M100 112 C109 112 118 114 124 120 M100 124 C92 124 84 126 80 132 M100 124 C108 124 116 126 120 132";
const PELVIS_PATH =
  "M78 196 C74 200 72 206 74 212 C76 218 82 220 88 220 C92 220 96 218 100 218 C104 218 108 220 112 220 C118 220 124 218 126 212 C128 206 126 200 122 196";

const LABEL_CONFIG: Record<
  OrganId,
  { lx: number; ly: number; ox: number; oy: number; side: "L" | "R" }
> = {
  brain:    { lx: 18,  ly: 32,  ox: 74,  oy: 38,  side: "L" },
  thyroid:  { lx: 18,  ly: 78,  ox: 83,  oy: 82,  side: "L" },
  heart:    { lx: 18,  ly: 118, ox: 76,  oy: 122, side: "L" },
  blood:    { lx: 18,  ly: 138, ox: 72,  oy: 134, side: "L" },
  immune:   { lx: 152, ly: 116, ox: 137, oy: 118, side: "R" },
  liver:    { lx: 152, ly: 165, ox: 126, oy: 170, side: "R" },
  adrenals: { lx: 152, ly: 196, ox: 127, oy: 200, side: "R" },
  kidneys:  { lx: 152, ly: 216, ox: 135, oy: 216, side: "R" },
};

// Hook that returns an Animated.Value looping between hi and lo for critical organs
function usePulse(status: OrganStatus) {
  const anim = useRef(new Animated.Value(0.88)).current;
  useEffect(() => {
    if (status !== "critical") {
      anim.setValue(0.88);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.25, duration: 700, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.88, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, anim]);
  return anim;
}

type OrganGroupProps = {
  id: OrganId;
  status: OrganStatus;
  onPress: () => void;
  children: React.ReactNode;
};

function OrganGroup({ id: _id, status, onPress, children }: OrganGroupProps) {
  const opacity = usePulse(status);
  return (
    <AnimatedG opacity={opacity} onPress={onPress}>
      {children}
    </AnimatedG>
  );
}

type Props = {
  organStatus: Record<OrganId, OrganStatus>;
  onOrganPress: (organ: OrganId) => void;
  sex: "male" | "female" | "other" | null;
};

export default function BodyMap({ organStatus, onOrganPress, sex }: Props) {
  const { t } = useTranslation();
  const bodyPath = sex === "male" ? MALE_BODY_PATH : FEMALE_BODY_PATH;

  function colorFor(id: OrganId) {
    return ORGAN_STATUS_COLORS[organStatus[id] ?? "noData"];
  }

  function fillOpacityFor(id: OrganId) {
    return organStatus[id] === "noData" ? 0.35 : 0.88;
  }

  return (
    <Svg width="100%" height="100%" viewBox="0 0 170 280">
      {/* Body silhouette */}
      <Path d={bodyPath} fill="#16171f" stroke="#1e2028" strokeWidth={0.8} />

      {/* Skeleton hints */}
      <Path d={SPINE_PATH} stroke="#1e2028" strokeWidth={0.5} fill="none" strokeDasharray="2,3" />
      <Path d={RIBS_PATH} stroke="#1e2028" strokeWidth={0.5} fill="none" />
      <Path d={PELVIS_PATH} stroke="#1e2028" strokeWidth={0.5} fill="none" />

      {/* Brain */}
      <OrganGroup id="brain" status={organStatus.brain} onPress={() => onOrganPress("brain")}>
        <Ellipse cx={100} cy={38} rx={26} ry={20} fill={colorFor("brain")} fillOpacity={fillOpacityFor("brain")} />
      </OrganGroup>

      {/* Thyroid (two lobes) */}
      <OrganGroup id="thyroid" status={organStatus.thyroid} onPress={() => onOrganPress("thyroid")}>
        <Ellipse cx={91} cy={82} rx={8} ry={5} fill={colorFor("thyroid")} fillOpacity={fillOpacityFor("thyroid")} />
        <Ellipse cx={109} cy={82} rx={8} ry={5} fill={colorFor("thyroid")} fillOpacity={fillOpacityFor("thyroid")} />
      </OrganGroup>

      {/* Heart */}
      <OrganGroup id="heart" status={organStatus.heart} onPress={() => onOrganPress("heart")}>
        <Path
          d="M82 120 C82 116 85 114 88 114 C90 114 92 115 93 117 C94 115 96 114 98 114 C101 114 104 116 104 120 C104 126 93 134 93 134 C93 134 82 126 82 120 Z"
          fill={colorFor("heart")} fillOpacity={fillOpacityFor("heart")}
        />
      </OrganGroup>

      {/* Blood — left lung zone (hematopoiesis) */}
      <OrganGroup id="blood" status={organStatus.blood} onPress={() => onOrganPress("blood")}>
        <Ellipse cx={82} cy={132} rx={10} ry={14} fill={colorFor("blood")} fillOpacity={fillOpacityFor("blood")} />
      </OrganGroup>

      {/* Right lung (decorative faint fill only) */}
      <Ellipse cx={118} cy={132} rx={10} ry={14} fill="#1e2028" fillOpacity={0.5} />

      {/* Immune — 4 lymph nodes */}
      <OrganGroup id="immune" status={organStatus.immune} onPress={() => onOrganPress("immune")}>
        <Circle cx={68} cy={118} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
        <Circle cx={132} cy={118} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
        <Circle cx={65} cy={155} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
        <Circle cx={135} cy={155} r={5} fill={colorFor("immune")} fillOpacity={fillOpacityFor("immune")} />
      </OrganGroup>

      {/* Liver */}
      <OrganGroup id="liver" status={organStatus.liver} onPress={() => onOrganPress("liver")}>
        <Path
          d="M106 162 C110 160 120 160 126 164 C130 167 130 174 126 178 C122 182 114 182 108 180 C104 178 102 172 104 166 Z"
          fill={colorFor("liver")} fillOpacity={fillOpacityFor("liver")}
        />
      </OrganGroup>

      {/* Adrenals */}
      <OrganGroup id="adrenals" status={organStatus.adrenals} onPress={() => onOrganPress("adrenals")}>
        <Ellipse cx={80} cy={198} rx={7} ry={4} fill={colorFor("adrenals")} fillOpacity={fillOpacityFor("adrenals")} />
        <Ellipse cx={120} cy={198} rx={7} ry={4} fill={colorFor("adrenals")} fillOpacity={fillOpacityFor("adrenals")} />
      </OrganGroup>

      {/* Kidneys */}
      <OrganGroup id="kidneys" status={organStatus.kidneys} onPress={() => onOrganPress("kidneys")}>
        <Ellipse cx={78} cy={216} rx={13} ry={18} fill={colorFor("kidneys")} fillOpacity={fillOpacityFor("kidneys")} />
        <Ellipse cx={122} cy={216} rx={13} ry={18} fill={colorFor("kidneys")} fillOpacity={fillOpacityFor("kidneys")} />
      </OrganGroup>

      {/* Label connectors + organ name text */}
      {ALL_ORGAN_IDS.map((id) => {
        const cfg = LABEL_CONFIG[id];
        const color = colorFor(id);
        const label = t(ORGAN_I18N_KEY[id]);
        const isLeft = cfg.side === "L";
        const textX = isLeft ? cfg.lx + 24 : cfg.lx;
        return (
          <G key={id} onPress={() => onOrganPress(id)}>
            <Line
              x1={isLeft ? cfg.lx + 26 : cfg.lx}
              y1={cfg.ly}
              x2={cfg.ox}
              y2={cfg.oy}
              stroke={color}
              strokeWidth={0.6}
              strokeOpacity={0.55}
            />
            <SvgText
              x={textX}
              y={cfg.ly + 3}
              fontSize={7}
              fill={color}
              textAnchor={isLeft ? "end" : "start"}
              fontWeight="600"
            >
              {label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}
