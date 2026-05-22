import { useEffect, useRef } from "react";
import { Animated } from "react-native";
import Svg, {
  Path,
  Ellipse,
  Circle,
  Line,
  Rect,
  Text as SvgText,
  G,
  Defs,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  type OrganId,
  type OrganStatus,
  ORGAN_I18N_KEY,
  ORGAN_STATUS_COLORS,
  ALL_ORGAN_IDS,
} from "../constants/organBiomarkerMap";

const AnimatedG      = Animated.createAnimatedComponent(G);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedLine   = Animated.createAnimatedComponent(Line);

// ─── Body silhouettes ────────────────────────────────────────────────────────

const MALE_BODY_PATH =
  "M85 8 C95 8 102 16 102 26 C102 36 95 46 87 47 C89 49 92 53 92 57 C100 60 120 63 128 67 C129 78 129 100 128 118 C127 132 120 138 112 144 C109 149 108 152 107 160 C107 180 107 220 107 255 C107 263 110 268 112 272 L90 272 C89 268 88 258 88 244 C88 220 88 186 88 163 C87 156 86 152 85 150 C84 152 83 156 82 163 C82 186 82 220 82 244 C82 258 81 268 80 272 L58 272 C60 268 63 263 63 255 C63 220 63 180 63 160 C62 152 61 149 58 144 C50 138 43 132 42 118 C41 100 41 78 42 67 C50 63 70 60 78 57 C78 53 81 49 83 47 C75 46 68 36 68 26 C68 16 75 8 85 8 Z";

const FEMALE_BODY_PATH =
  "M85 8 C95 8 102 16 102 26 C102 36 95 46 87 47 C89 49 91 53 91 57 C98 60 113 63 120 67 C121 78 121 100 120 118 C119 130 110 138 108 142 C112 148 120 154 122 160 C120 165 112 168 110 175 C110 195 110 225 110 255 C110 263 112 268 114 272 L90 272 C89 268 88 258 88 244 C88 220 88 186 88 163 C87 156 86 152 85 150 C84 152 83 156 82 163 C82 186 82 220 82 244 C82 258 81 268 80 272 L56 272 C58 268 60 263 60 255 C60 225 60 195 60 175 C58 168 50 165 48 160 C50 154 58 148 62 142 C60 138 51 130 50 118 C49 100 49 78 50 67 C57 63 72 60 79 57 C79 53 81 49 83 47 C75 46 68 36 68 26 C68 16 75 8 85 8 Z";

const SPINE_PATH = "M100 68 L100 210";
const RIBS_PATH  = "M100 88 C92 88 84 90 78 96 M100 88 C108 88 116 90 122 96 M100 100 C91 100 82 102 76 108 M100 100 C109 100 118 102 124 108 M100 112 C91 112 82 114 76 120 M100 112 C109 112 118 114 124 120 M100 124 C92 124 84 126 80 132 M100 124 C108 124 116 126 120 132";

// ─── Anatomical organ paths ──────────────────────────────────────────────────

// Brain silhouette — two hemispheres with interhemispheric groove, centered cx=85 cy=30
const BRAIN_PATH =
  "M85 23 C82 22 77 24 76 29 C75 33 78 37 85 37 C92 37 95 33 94 29 C93 24 88 22 85 23 Z";

// Brain sulci — gyri fold lines drawn over the gradient fill
const BRAIN_SULCI =
  "M85 23 L85 37 M80 25 C79 29 79 32 80 35 M90 25 C91 29 91 32 90 35";

// Heart — anatomical with aortic arch, 70% size, cx=82 cy=103
const HEART_PATH =
  "M74 100 C74 97 76 95 79 95 C80 95 81 95 82 97 C83 95 84 95 86 95 C88 95 90 97 90 100 C90 105 82 111 82 111 C82 111 74 105 74 100 Z";
const AORTA_PATH =
  "M81 95 C80 93 81 90 82 90 C83 89 85 90 86 91 C87 90 89 90 90 91";

// Left lung — realistic silhouette with cardiac notch, 70% size, cx=78 cy=128
const LEFT_LUNG_PATH =
  "M74 118 C72 119 70 122 70 127 C70 132 72 136 75 138 C77 140 79 140 82 138 C84 135 86 131 85 126 C85 124 84 122 82 123 C84 121 84 119 82 118 C81 116 77 116 75 117 C75 117 74 118 74 118 Z";

// Right lung — mirror of left
const RIGHT_LUNG_PATH =
  "M124 119 C127 121 129 126 129 132 C129 139 127 145 123 148 C120 151 116 151 113 148 C109 144 107 138 108 131 C108 128 110 126 112 127 C110 124 109 121 111 119 C114 117 119 117 122 118 C123 118 124 119 124 119 Z";

// Thyroid — two tiny lobes at halsbasen (cy=52), 40% reduction from previous size
const THYROID_L_PATH =
  "M80 52 C80 50 81 49 82 49 C83 49 84 50 84 52 C84 54 83 55 82 55 C81 55 80 54 80 52 Z";
const THYROID_R_PATH =
  "M86 52 C86 50 87 49 88 49 C89 49 90 50 90 52 C90 54 89 55 88 55 C87 55 86 54 86 52 Z";
const THYROID_ISTHMUS = "M84 53 C85 55 85 55 86 53";

// Liver — right-dominant wedge, cx=95 cy=117, ~60% of original size
const LIVER_PATH =
  "M86 110 C89 108 97 108 102 110 C106 111 107 114 107 117 C107 121 105 124 102 125 C98 127 90 126 86 124 C84 121 85 116 86 110 Z";

// Adrenals — small oval glands sitting atop kidneys (rendered as Ellipse in JSX)

// Kidneys — bean-shaped, ~60% of original size, cy=150
// Left kidney shifted +6px right for better symmetry inside the body
const KIDNEY_L_PATH =
  "M71 140 C67 144 67 150 69 155 C71 160 76 162 80 161 C84 160 86 156 85 151 C86 147 84 143 81 141 C79 139 74 138 71 140 Z";
// Right kidney: mirror — outer curve right, hilum notch on left side facing spine
const KIDNEY_R_PATH =
  "M103 140 C107 144 107 150 105 155 C103 160 98 162 94 161 C90 160 88 156 89 151 C88 147 90 143 93 141 C95 139 100 138 103 140 Z";

// ─── Sex-specific organ offsets ──────────────────────────────────────────────

type SexType = "male" | "female" | "other" | null;

// Organs that sit differently in the female body:
//   blood (left lung)  — narrower chest → shift 2px toward center
//   kidneys            — wider/deeper pelvis → sit 5px lower
//   adrenals           — follow kidneys
// All other organs stay at the same position.
const FEMALE_ORGAN_OFFSETS: Partial<Record<OrganId, { x: number; y: number }>> = {
  blood:    { x: 2,  y: 0 },
  kidneys:  { x: 0,  y: 5 },
  adrenals: { x: 0,  y: 5 },
};

// Right lung (decorative) mirrors the left lung shift
const FEMALE_RIGHT_LUNG_OFFSET = { x: -2, y: 0 };

function getSexOffset(id: OrganId, sex: SexType): { x: number; y: number } {
  if (sex !== "female" && sex !== "other") return { x: 0, y: 0 };
  return FEMALE_ORGAN_OFFSETS[id] ?? { x: 0, y: 0 };
}

// ─── Label layout ────────────────────────────────────────────────────────────

const LABEL_CONFIG: Record<
  OrganId,
  { lx: number; ly: number; ox: number; oy: number; side: "L" | "R" }
> = {
  brain:    { lx: 18,  ly: 30,  ox: 76,  oy: 30,  side: "L" },
  thyroid:  { lx: 18,  ly: 52,  ox: 80,  oy: 52,  side: "L" },
  heart:    { lx: 18,  ly: 103, ox: 74,  oy: 100, side: "L" },
  blood:    { lx: 18,  ly: 128, ox: 70,  oy: 128, side: "L" },
  immune:   { lx: 152, ly: 112, ox: 100, oy: 112, side: "R" },
  liver:    { lx: 152, ly: 117, ox: 107, oy: 117, side: "R" },
  adrenals: { lx: 152, ly: 142, ox: 103, oy: 142, side: "R" },
  kidneys:  { lx: 152, ly: 150, ox: 103, oy: 150, side: "R" },
};

// Bounding ellipse for each organ — used for the pulsing glow ring
const ORGAN_RING: Record<OrganId, { cx: number; cy: number; rx: number; ry: number }> = {
  brain:    { cx: 85,  cy: 30,  rx: 9,  ry: 7  },
  thyroid:  { cx: 85,  cy: 52,  rx: 5,  ry: 3  },
  heart:    { cx: 82,  cy: 103, rx: 9,  ry: 8  },
  blood:    { cx: 78,  cy: 128, rx: 8,  ry: 12 },
  immune:   { cx: 88,  cy: 112, rx: 16, ry: 10 },
  liver:    { cx: 95,  cy: 117, rx: 12, ry: 10 },
  adrenals: { cx: 87,  cy: 142, rx: 16, ry: 5  },
  kidneys:  { cx: 87,  cy: 150, rx: 20, ry: 12 },
};

// ─── Animations ──────────────────────────────────────────────────────────────

function usePulse(status: OrganStatus) {
  const anim = useRef(new Animated.Value(0.88)).current;
  useEffect(() => {
    if (status !== "critical" && status !== "warning") { anim.setValue(0.88); return; }
    const isCritical = status === "critical";
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: isCritical ? 0.15 : 0.55, duration: isCritical ? 700 : 1800, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0.88,                      duration: isCritical ? 700 : 1800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, anim]);
  return anim;
}

function usePulseRing(status: OrganStatus) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (status !== "critical") { anim.setValue(0); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 0.65, duration: 800, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0,    duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, anim]);
  return anim;
}

function useScanLine() {
  const y       = useRef(new Animated.Value(15)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y,       { toValue: 268, duration: 4200, useNativeDriver: false }),
        Animated.delay(600),
        Animated.timing(opacity, { toValue: 0,   duration: 300,  useNativeDriver: false }),
        Animated.timing(y,       { toValue: 15,  duration: 0,    useNativeDriver: false }),
        Animated.timing(opacity, { toValue: 1,   duration: 300,  useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [y, opacity]);
  return { y, opacity };
}

// ─── OrganGroup ───────────────────────────────────────────────────────────────

type OrganGroupProps = {
  id: OrganId;
  status: OrganStatus;
  color: string;
  onPress: () => void;
  children: React.ReactNode;
};

function OrganGroup({ id, status, color, onPress, children }: OrganGroupProps) {
  const fillOpacity = usePulse(status);
  const ringOpacity = usePulseRing(status);
  const ring = ORGAN_RING[id];

  return (
    <G onPress={onPress}>
      <AnimatedEllipse
        cx={ring.cx} cy={ring.cy}
        rx={ring.rx + 6} ry={ring.ry + 6}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeOpacity={ringOpacity}
      />
      <AnimatedG opacity={fillOpacity}>
        {children}
      </AnimatedG>
    </G>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

type Props = {
  organStatus: Record<OrganId, OrganStatus>;
  onOrganPress: (organ: OrganId) => void;
  sex: SexType;
};

export default function BodyMap({ organStatus, onOrganPress, sex }: Props) {
  const { t } = useTranslation();
  const bodyPath = sex === "male" ? MALE_BODY_PATH : FEMALE_BODY_PATH;
  const { y: scanY, opacity: scanOpacity } = useScanLine();

  function colorFor(id: OrganId) {
    return ORGAN_STATUS_COLORS[organStatus[id] ?? "noData"];
  }

  function fillOpFor(id: OrganId) {
    return organStatus[id] === "noData" ? 0.35 : 0.88;
  }

  // Wraps an organ group in a <G transform> when the female body needs a positional offset.
  // SVG transform propagates to all children, including the animated glow ring.
  function withSexOffset(id: OrganId, content: React.ReactNode) {
    const { x, y } = getSexOffset(id, sex);
    if (x === 0 && y === 0) return content;
    return <G transform={`translate(${x}, ${y})`}>{content}</G>;
  }

  return (
    <Svg width="100%" height="100%" viewBox="0 0 170 280">
      <Defs>
        {ALL_ORGAN_IDS.map((id) => {
          const c = colorFor(id);
          return (
            <RadialGradient key={id} id={`grad-${id}`} cx="50%" cy="35%" r="65%">
              <Stop offset="0%"   stopColor={c} stopOpacity={1}    />
              <Stop offset="55%"  stopColor={c} stopOpacity={0.75} />
              <Stop offset="100%" stopColor={c} stopOpacity={0.12} />
            </RadialGradient>
          );
        })}
      </Defs>

      {/* Body silhouette glow */}
      <Path d={bodyPath} fill="none" stroke="#00E5C7" strokeWidth={8}   strokeOpacity={0.03} />
      <Path d={bodyPath} fill="none" stroke="#00E5C7" strokeWidth={3}   strokeOpacity={0.07} />
      <Path d={bodyPath} fill="none" stroke="#4fc8bc" strokeWidth={1.2} strokeOpacity={0.18} />

      {/* Body fill */}
      <Path d={bodyPath} fill="#16171f" stroke="none" />

      {/* Skeleton hints */}
      <Path d={SPINE_PATH} stroke="#2a2b35" strokeWidth={0.5} fill="none" strokeDasharray="2,3" />
      <Path d={RIBS_PATH}  stroke="#2a2b35" strokeWidth={0.5} fill="none" />

      {/* Scan line */}
      <AnimatedLine x1={46} x2={154} y1={scanY} y2={scanY} stroke="#00E5C7" strokeWidth={0.5} strokeOpacity={0.45} opacity={scanOpacity} />
      <AnimatedLine x1={46} x2={154} y1={scanY} y2={scanY} stroke="#00E5C7" strokeWidth={3}   strokeOpacity={0.07} opacity={scanOpacity} />

      {/* ── BRAIN ── */}
      <OrganGroup id="brain" status={organStatus.brain} color={colorFor("brain")} onPress={() => onOrganPress("brain")}>
        <Path d={BRAIN_PATH} fill={`url(#grad-brain)`} fillOpacity={fillOpFor("brain")} />
        {/* Sulci detail lines drawn over fill */}
        <Path d={BRAIN_SULCI} stroke={colorFor("brain")} strokeWidth={0.7} fill="none" strokeOpacity={0.45} />
      </OrganGroup>

      {/* ── THYROID ── */}
      <OrganGroup id="thyroid" status={organStatus.thyroid} color={colorFor("thyroid")} onPress={() => onOrganPress("thyroid")}>
        <Rect x={78} y={47} width={14} height={10} fill="#000000" fillOpacity={0} />
        <Path d={THYROID_L_PATH} fill={`url(#grad-thyroid)`} fillOpacity={fillOpFor("thyroid")} />
        <Path d={THYROID_R_PATH} fill={`url(#grad-thyroid)`} fillOpacity={fillOpFor("thyroid")} />
        <Path d={THYROID_ISTHMUS} stroke={colorFor("thyroid")} strokeWidth={2} fill="none" strokeOpacity={fillOpFor("thyroid")} />
      </OrganGroup>

      {/* ── HEART ── */}
      <OrganGroup id="heart" status={organStatus.heart} color={colorFor("heart")} onPress={() => onOrganPress("heart")}>
        <Path d={HEART_PATH}  fill={`url(#grad-heart)`} fillOpacity={fillOpFor("heart")} />
        <Path d={AORTA_PATH}  stroke={colorFor("heart")} strokeWidth={1.5} fill="none" strokeOpacity={fillOpFor("heart") * 0.7} strokeLinecap="round" />
      </OrganGroup>

      {/* ── BLOOD (left lung zone — hematopoiesis) ── */}
      {withSexOffset("blood",
        <OrganGroup id="blood" status={organStatus.blood} color={colorFor("blood")} onPress={() => onOrganPress("blood")}>
          <Path d={LEFT_LUNG_PATH} fill={`url(#grad-blood)`} fillOpacity={fillOpFor("blood")} />
        </OrganGroup>
      )}

      {/* Right lung — decorative only, mirrors left lung sex offset */}
      {(() => {
        const { x, y } = sex === "female" || sex === "other" ? FEMALE_RIGHT_LUNG_OFFSET : { x: 0, y: 0 };
        const transform = x !== 0 || y !== 0 ? `translate(${x}, ${y})` : undefined;
        return (
          <G transform={transform}>
            <Path d={RIGHT_LUNG_PATH} fill="#1e2028" fillOpacity={0.55} />
          </G>
        );
      })()}

      {/* ── IMMUNE — lymph nodes with vessel lines ── */}
      <OrganGroup id="immune" status={organStatus.immune} color={colorFor("immune")} onPress={() => onOrganPress("immune")}>
        {/* Lymphatic vessel lines between nodes */}
        <Line x1={78} y1={107} x2={76} y2={117} stroke={colorFor("immune")} strokeWidth={0.5} strokeOpacity={0.25} strokeDasharray="2,2" />
        <Line x1={98} y1={107} x2={100} y2={117} stroke={colorFor("immune")} strokeWidth={0.5} strokeOpacity={0.25} strokeDasharray="2,2" />
        {/* Nodes */}
        <Circle cx={78}  cy={107} r={3.5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
        <Circle cx={98}  cy={107} r={3.5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
        <Circle cx={76}  cy={117} r={3.5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
        <Circle cx={100} cy={117} r={3.5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
      </OrganGroup>

      {/* ── LIVER ── */}
      <OrganGroup id="liver" status={organStatus.liver} color={colorFor("liver")} onPress={() => onOrganPress("liver")}>
        <Path d={LIVER_PATH} fill={`url(#grad-liver)`} fillOpacity={fillOpFor("liver")} />
        {/* Gallbladder hint */}
        <Ellipse cx={102} cy={126} rx={2.5} ry={1.5} fill={colorFor("liver")} fillOpacity={fillOpFor("liver") * 0.4} />
      </OrganGroup>

      {/* ── ADRENALS ── */}
      {withSexOffset("adrenals",
        <OrganGroup id="adrenals" status={organStatus.adrenals} color={colorFor("adrenals")} onPress={() => onOrganPress("adrenals")}>
          <Rect x={63} y={137} width={46} height={10} fill="#000000" fillOpacity={0} />
          <Ellipse cx={76} cy={142} rx={5} ry={3} fill={`url(#grad-adrenals)`} fillOpacity={fillOpFor("adrenals")} />
          <Ellipse cx={98} cy={142} rx={5} ry={3} fill={`url(#grad-adrenals)`} fillOpacity={fillOpFor("adrenals")} />
        </OrganGroup>
      )}

      {/* ── KIDNEYS ── */}
      {withSexOffset("kidneys",
        <OrganGroup id="kidneys" status={organStatus.kidneys} color={colorFor("kidneys")} onPress={() => onOrganPress("kidneys")}>
          <Path d={KIDNEY_L_PATH} fill={`url(#grad-kidneys)`} fillOpacity={fillOpFor("kidneys")} />
          <Path d={KIDNEY_R_PATH} fill={`url(#grad-kidneys)`} fillOpacity={fillOpFor("kidneys")} />
        </OrganGroup>
      )}

      {/* ── Labels: connector dots + lines + text ── */}
      {ALL_ORGAN_IDS.map((id) => {
        const cfg = LABEL_CONFIG[id];
        const off = getSexOffset(id, sex);
        const ox = cfg.ox + off.x;
        const oy = cfg.oy + off.y;
        const color = colorFor(id);
        const label = t(ORGAN_I18N_KEY[id]);
        const isLeft = cfg.side === "L";
        const textX = isLeft ? cfg.lx + 24 : cfg.lx;
        return (
          <G key={id} onPress={() => onOrganPress(id)}>
            <Circle cx={ox} cy={oy} r={1.5} fill={color} fillOpacity={0.7} />
            <Line
              x1={isLeft ? cfg.lx + 26 : cfg.lx}
              y1={cfg.ly}
              x2={ox}
              y2={oy}
              stroke={color}
              strokeWidth={0.6}
              strokeOpacity={0.5}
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
