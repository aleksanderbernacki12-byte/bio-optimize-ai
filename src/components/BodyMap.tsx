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
  "M100 8 C88 8 80 16 78 24 C76 30 76 36 78 42 C70 44 62 50 58 58 C52 68 48 80 46 94 C44 106 44 116 46 124 C48 132 52 138 54 148 C56 158 56 170 54 182 C52 194 50 206 52 218 C54 226 58 232 60 238 L62 256 C62 260 64 262 68 262 C70 262 72 260 72 258 L74 244 C76 236 78 228 80 224 C82 220 86 218 90 218 C92 218 94 218 96 220 L100 228 L104 220 C106 218 108 218 110 218 C114 218 118 220 120 224 C122 228 124 236 126 244 L128 258 C128 260 130 262 132 262 C136 262 138 260 138 256 L140 238 C142 232 146 226 148 218 C150 206 148 194 146 182 C144 170 144 158 146 148 C148 138 152 132 154 124 C156 116 156 106 154 94 C152 80 148 68 142 58 C138 50 130 44 122 42 C124 36 124 30 122 24 C120 16 112 8 100 8 Z";

const FEMALE_BODY_PATH =
  "M100 8 C89 8 81 16 79 24 C77 30 77 36 79 42 C72 44 64 50 60 58 C55 67 51 79 49 92 C47 103 47 113 49 121 C51 129 55 135 55 143 C55 151 53 161 51 173 C50 181 50 189 52 197 C55 207 62 215 68 222 C72 227 76 234 78 242 L80 256 C80 260 82 262 86 262 C88 262 90 260 90 258 L91 246 C92 240 94 234 96 230 C98 226 100 224 100 224 C100 224 102 226 104 230 C106 234 108 240 109 246 L110 258 C110 260 112 262 114 262 C118 262 120 260 120 256 L122 242 C124 234 128 227 132 222 C138 215 145 207 148 197 C150 189 150 181 149 173 C147 161 145 151 145 143 C145 135 149 129 151 121 C153 113 153 103 151 92 C149 79 145 67 140 58 C136 50 128 44 121 42 C123 36 123 30 121 24 C119 16 111 8 100 8 Z";

const SPINE_PATH  = "M100 68 L100 210";
const RIBS_PATH   = "M100 88 C92 88 84 90 78 96 M100 88 C108 88 116 90 122 96 M100 100 C91 100 82 102 76 108 M100 100 C109 100 118 102 124 108 M100 112 C91 112 82 114 76 120 M100 112 C109 112 118 114 124 120 M100 124 C92 124 84 126 80 132 M100 124 C108 124 116 126 120 132";
const PELVIS_PATH = "M78 196 C74 200 72 206 74 212 C76 218 82 220 88 220 C92 220 96 218 100 218 C104 218 108 220 112 220 C118 220 124 218 126 212 C128 206 126 200 122 196";

// ─── Anatomical organ paths ──────────────────────────────────────────────────

// Brain silhouette — two hemispheres with interhemispheric groove
const BRAIN_PATH =
  "M100 19 C106 18 114 19 119 23 C124 27 126 33 124 39 C122 44 118 48 113 51 C109 53 105 55 102 56 C101 57 100 58 99 57 C95 55 91 53 87 51 C82 48 77 44 76 39 C74 33 76 27 81 23 C86 19 94 18 100 19 Z";

// Brain sulci — gyri fold lines drawn over the gradient fill
const BRAIN_SULCI =
  "M88 25 C86 29 86 34 87 39 M100 19 C100 25 100 32 100 38 M112 25 C114 29 114 34 113 39 M83 37 C85 41 88 44 90 46 M117 37 C115 41 112 44 110 46";

// Heart — anatomical with aortic arch
const HEART_PATH =
  "M83 121 C83 116 86 113 89 113 C91 113 93 114 94 116 C95 114 97 113 99 113 C102 113 105 116 105 121 C105 128 94 137 94 137 C94 137 83 128 83 121 Z";
const AORTA_PATH =
  "M92 113 C91 110 92 107 94 106 C96 105 98 106 100 108 C102 106 104 106 106 108";

// Left lung — realistic silhouette with cardiac notch on medial side
const LEFT_LUNG_PATH =
  "M76 119 C73 121 71 126 71 132 C71 139 73 145 77 148 C80 151 84 151 87 148 C91 144 93 138 92 131 C92 128 90 126 88 127 C90 124 91 121 89 119 C86 117 81 117 78 118 C77 118 76 119 76 119 Z";

// Right lung — mirror of left
const RIGHT_LUNG_PATH =
  "M124 119 C127 121 129 126 129 132 C129 139 127 145 123 148 C120 151 116 151 113 148 C109 144 107 138 108 131 C108 128 110 126 112 127 C110 124 109 121 111 119 C114 117 119 117 122 118 C123 118 124 119 124 119 Z";

// Thyroid — two elongated lobes
const THYROID_L_PATH =
  "M84 79 C83 75 86 72 91 72 C96 72 99 75 99 79 C99 84 96 87 91 87 C86 87 83 84 84 79 Z";
const THYROID_R_PATH =
  "M101 79 C101 75 104 72 109 72 C114 72 117 75 116 79 C116 84 113 87 109 87 C104 87 101 84 101 79 Z";
const THYROID_ISTHMUS = "M99 81 C99 83 101 83 101 81";

// Liver — right-dominant wedge with convex superior and concave inferior surface
const LIVER_PATH =
  "M104 159 C107 156 117 156 124 159 C130 162 134 167 133 172 C132 178 128 182 122 183 C115 185 108 184 104 180 C100 177 99 172 101 166 C102 162 103 160 104 159 Z";

// Adrenals — small triangular glands sitting above kidneys
const ADRENAL_L_PATH = "M80 192 L87 200 C84 203 76 203 73 200 Z";
const ADRENAL_R_PATH = "M120 192 L127 200 C124 203 116 203 113 200 Z";

// Kidneys — bean-shaped with hilum (medial notch facing spine at x=100)
// Left kidney: outer curve left, hilum notch on right side
const KIDNEY_L_PATH =
  "M65 202 C62 207 62 214 64 220 C66 227 70 232 75 234 C80 236 85 234 88 229 C90 225 90 219 88 215 C86 211 83 211 84 213 C86 211 88 207 86 202 C82 197 76 197 70 199 C67 200 65 202 65 202 Z";
// Right kidney: mirror — outer curve right, hilum notch on left side
const KIDNEY_R_PATH =
  "M135 202 C138 207 138 214 136 220 C134 227 130 232 125 234 C120 236 115 234 112 229 C110 225 110 219 112 215 C114 211 117 211 116 213 C114 211 112 207 114 202 C118 197 124 197 130 199 C133 200 135 202 135 202 Z";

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
  brain:    { lx: 18,  ly: 32,  ox: 74,  oy: 38,  side: "L" },
  thyroid:  { lx: 18,  ly: 78,  ox: 83,  oy: 82,  side: "L" },
  heart:    { lx: 18,  ly: 118, ox: 76,  oy: 122, side: "L" },
  blood:    { lx: 18,  ly: 138, ox: 72,  oy: 134, side: "L" },
  immune:   { lx: 152, ly: 116, ox: 137, oy: 118, side: "R" },
  liver:    { lx: 152, ly: 165, ox: 126, oy: 170, side: "R" },
  adrenals: { lx: 152, ly: 196, ox: 127, oy: 200, side: "R" },
  kidneys:  { lx: 152, ly: 216, ox: 135, oy: 216, side: "R" },
};

// Bounding ellipse for each organ — used for the pulsing glow ring
const ORGAN_RING: Record<OrganId, { cx: number; cy: number; rx: number; ry: number }> = {
  brain:    { cx: 100, cy: 38,  rx: 28, ry: 22 },
  thyroid:  { cx: 100, cy: 80,  rx: 22, ry: 10 },
  heart:    { cx: 94,  cy: 125, rx: 14, ry: 13 },
  blood:    { cx: 82,  cy: 133, rx: 13, ry: 17 },
  immune:   { cx: 100, cy: 136, rx: 38, ry: 21 },
  liver:    { cx: 116, cy: 171, rx: 18, ry: 14 },
  adrenals: { cx: 100, cy: 198, rx: 28, ry: 9  },
  kidneys:  { cx: 100, cy: 216, rx: 38, ry: 22 },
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
  const y       = useRef(new Animated.Value(8)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y,       { toValue: 262, duration: 4200, useNativeDriver: false }),
        Animated.delay(600),
        Animated.timing(opacity, { toValue: 0,   duration: 300,  useNativeDriver: false }),
        Animated.timing(y,       { toValue: 8,   duration: 0,    useNativeDriver: false }),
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
      <Path d={SPINE_PATH}  stroke="#2a2b35" strokeWidth={0.5} fill="none" strokeDasharray="2,3" />
      <Path d={RIBS_PATH}   stroke="#2a2b35" strokeWidth={0.5} fill="none" />
      <Path d={PELVIS_PATH} stroke="#2a2b35" strokeWidth={0.5} fill="none" />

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
        <Rect x={78} y={68} width={44} height={24} fill="#000000" fillOpacity={0} />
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
        <Line x1={68} y1={118} x2={65} y2={155} stroke={colorFor("immune")} strokeWidth={0.5} strokeOpacity={0.25} strokeDasharray="2,2" />
        <Line x1={132} y1={118} x2={135} y2={155} stroke={colorFor("immune")} strokeWidth={0.5} strokeOpacity={0.25} strokeDasharray="2,2" />
        {/* Nodes */}
        <Circle cx={68}  cy={118} r={5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
        <Circle cx={132} cy={118} r={5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
        <Circle cx={65}  cy={155} r={5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
        <Circle cx={135} cy={155} r={5} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
      </OrganGroup>

      {/* ── LIVER ── */}
      <OrganGroup id="liver" status={organStatus.liver} color={colorFor("liver")} onPress={() => onOrganPress("liver")}>
        <Path d={LIVER_PATH} fill={`url(#grad-liver)`} fillOpacity={fillOpFor("liver")} />
        {/* Gallbladder hint */}
        <Ellipse cx={117} cy={185} rx={3.5} ry={2} fill={colorFor("liver")} fillOpacity={fillOpFor("liver") * 0.4} />
      </OrganGroup>

      {/* ── ADRENALS ── */}
      {withSexOffset("adrenals",
        <OrganGroup id="adrenals" status={organStatus.adrenals} color={colorFor("adrenals")} onPress={() => onOrganPress("adrenals")}>
          <Rect x={68} y={187} width={64} height={20} fill="#000000" fillOpacity={0} />
          <Path d={ADRENAL_L_PATH} fill={`url(#grad-adrenals)`} fillOpacity={fillOpFor("adrenals")} />
          <Path d={ADRENAL_R_PATH} fill={`url(#grad-adrenals)`} fillOpacity={fillOpFor("adrenals")} />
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
