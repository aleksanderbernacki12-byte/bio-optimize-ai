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
  LinearGradient,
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

const AnimatedG       = Animated.createAnimatedComponent(G);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedRect    = Animated.createAnimatedComponent(Rect);

// ─── Body silhouette (Gemini geometry, viewBox 0 0 170 280) ──────────────────

const BODY_PATH =
  "M85,15 C73,15 67,23 67,32 C67,40 72,45 76,49 C63,55 58,68 54,90 C50,112 42,150 42,168 C42,178 50,178 50,168 C50,152 54,120 58,105 C58,130 60,168 60,195 C60,225 54,258 54,275 C54,278 62,278 64,275 C68,258 72,225 76,200 L85,200 L94,200 C98,225 102,258 106,275 C108,278 116,278 116,275 C116,258 110,225 110,195 C110,168 112,130 112,105 C116,120 120,152 120,168 C120,178 128,178 128,168 C128,150 120,112 116,90 C112,68 107,55 94,49 C98,45 103,40 103,32 C103,23 97,15 85,15 Z";

const SPINE_PATH = "M85 50 L85 190";
const RIBS_PATH  = "M73,75 Q85,80 97,75 M71,87 Q85,93 99,87 M70,100 Q85,107 100,100";

// ─── Organ paths (Gemini geometry) ───────────────────────────────────────────

const BRAIN_PATH =
  "M76,32 C74,27 78,21 85,21 C92,21 96,27 94,32 C94,37 90,39 85,39 C80,39 76,37 76,32 Z";
const BRAIN_SULCI =
  "M85,21 L85,39 M78,28 Q85,30 92,28 M77,33 Q85,35 93,33";

// Butterfly shape — single path for both lobes
const THYROID_PATH =
  "M81,49 C80,47 83,47 85,50 C87,47 90,47 89,49 C88,53 87,55 85,53 C83,55 82,53 81,49 Z";
const THYROID_ISTHMUS = "M83,51 Q85,52 87,51";

// Thymus (immune) — small rectangular gland between lungs
const IMMUNE_PATH = "M83,61 L87,61 L86,67 L84,67 Z";

const HEART_PATH =
  "M85,73 C79,68 74,74 81,82 C84,85 86,87 86,87 C86,87 89,83 91,80 C93,76 90,70 85,73 Z";
const AORTA_PATH = "M84,72 Q86,68 89,71";

// Blood represented by spleen (upper-right abdomen)
const BLOOD_PATH =
  "M92,84 C95,84 98,87 96,93 C95,96 92,95 91,91 C90,87 91,84 92,84 Z";

const LIVER_PATH =
  "M71,97 C78,95 86,96 89,98 C90,101 84,106 78,106 C72,106 70,102 71,97 Z";

// Adrenals: Gemini paths were degenerate (no fill area); replaced with ellipses in JSX
// Left adrenal: cx=76, cy=123  |  Right adrenal: cx=94, cy=125

const KIDNEY_L_PATH =
  "M76,125 C79,125 81,128 79,134 C78,137 75,136 74,133 C73,130 74,125 76,125 Z";
const KIDNEY_R_PATH =
  "M94,127 C96,127 97,132 96,135 C95,138 92,137 91,134 C90,131 92,127 94,127 Z";

// ─── Label layout ─────────────────────────────────────────────────────────────
// lx: label x anchor  ly: label y  ox/oy: connector dot on organ  side: L|R
// Left labels:  text-anchor=end at lx+24, line from lx+26 to (ox,oy)
// Right labels: text-anchor=start at lx,   line from lx     to (ox,oy)

const LABEL_CONFIG: Record<
  OrganId,
  { lx: number; ly: number; ox: number; oy: number; side: "L" | "R" }
> = {
  brain:    { lx: 9,   ly: 30,  ox: 76, oy: 30,  side: "L" },
  thyroid:  { lx: 135, ly: 52,  ox: 89, oy: 52,  side: "R" },
  heart:    { lx: 9,   ly: 78,  ox: 74, oy: 78,  side: "L" },
  blood:    { lx: 135, ly: 89,  ox: 98, oy: 89,  side: "R" },
  liver:    { lx: 9,   ly: 101, ox: 71, oy: 101, side: "L" },
  immune:   { lx: 135, ly: 63,  ox: 87, oy: 63,  side: "R" },
  adrenals: { lx: 9,   ly: 124, ox: 72, oy: 123, side: "L" },
  kidneys:  { lx: 135, ly: 131, ox: 99, oy: 131, side: "R" },
};

// Bounding ellipse per organ — drives the pulsing glow ring
const ORGAN_RING: Record<OrganId, { cx: number; cy: number; rx: number; ry: number }> = {
  brain:    { cx: 85, cy: 30,  rx: 11, ry: 10 },
  thyroid:  { cx: 85, cy: 52,  rx: 6,  ry: 5  },
  heart:    { cx: 83, cy: 79,  rx: 11, ry: 11 },
  blood:    { cx: 93, cy: 89,  rx: 6,  ry: 7  },
  liver:    { cx: 80, cy: 101, rx: 11, ry: 7  },
  immune:   { cx: 85, cy: 63,  rx: 5,  ry: 5  },
  adrenals: { cx: 85, cy: 124, rx: 14, ry: 5  },
  kidneys:  { cx: 85, cy: 131, rx: 17, ry: 9  },
};

// ─── Animations ──────────────────────────────────────────────────────────────

function usePulse(status: OrganStatus) {
  const anim = useRef(new Animated.Value(0.88)).current;
  useEffect(() => {
    if (status !== "critical" && status !== "warning") {
      anim.setValue(0.88);
      return;
    }
    const isCritical = status === "critical";
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, {
          toValue: isCritical ? 0.15 : 0.55,
          duration: isCritical ? 350 : 900,
          useNativeDriver: true,
        }),
        Animated.timing(anim, {
          toValue: 0.88,
          duration: isCritical ? 350 : 900,
          useNativeDriver: true,
        }),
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

function useScanRect() {
  const y = useRef(new Animated.Value(15)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: 265, duration: 4200, useNativeDriver: false }),
        Animated.delay(600),
        Animated.timing(y, { toValue: 15,  duration: 0,    useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [y]);
  return y;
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
  sex: "male" | "female" | "other" | null;
};

export default function BodyMap({ organStatus, onOrganPress }: Props) {
  const { t } = useTranslation();
  const scanY = useScanRect();

  function colorFor(id: OrganId) {
    return ORGAN_STATUS_COLORS[organStatus[id] ?? "noData"];
  }

  function fillOpFor(id: OrganId) {
    return organStatus[id] === "noData" ? 0.35 : 0.88;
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
        <LinearGradient id="scanGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%"   stopColor="#00E5C7" stopOpacity={0}   />
          <Stop offset="50%"  stopColor="#00E5C7" stopOpacity={0.4} />
          <Stop offset="100%" stopColor="#00E5C7" stopOpacity={0}   />
        </LinearGradient>
      </Defs>

      {/* Body silhouette glow */}
      <Path d={BODY_PATH} fill="none" stroke="#00E5C7" strokeWidth={8}   strokeOpacity={0.03} />
      <Path d={BODY_PATH} fill="none" stroke="#00E5C7" strokeWidth={3}   strokeOpacity={0.07} />
      <Path d={BODY_PATH} fill="none" stroke="#4fc8bc" strokeWidth={1.2} strokeOpacity={0.18} />

      {/* Body fill */}
      <Path d={BODY_PATH} fill="#12131a" stroke="none" />

      {/* Skeleton hints */}
      <Line x1="85" y1="50" x2="85" y2="190" stroke="#00E5C7" strokeWidth={0.5} strokeOpacity={0.15} strokeDasharray="2,2" />
      <Path d={RIBS_PATH} stroke="#00E5C7" strokeWidth={0.5} strokeOpacity={0.12} fill="none" />

      {/* Scan rect with gradient fade */}
      <AnimatedRect
        x={42}
        y={scanY}
        width={86}
        height={10}
        fill="url(#scanGrad)"
        pointerEvents="none"
      />

      {/* ── BRAIN ── */}
      <OrganGroup id="brain" status={organStatus.brain} color={colorFor("brain")} onPress={() => onOrganPress("brain")}>
        <Path d={BRAIN_PATH}  fill={`url(#grad-brain)`} fillOpacity={fillOpFor("brain")} />
        <Path d={BRAIN_SULCI} stroke={colorFor("brain")} strokeWidth={0.5} fill="none" strokeOpacity={0.45} />
      </OrganGroup>

      {/* ── THYROID ── */}
      <OrganGroup id="thyroid" status={organStatus.thyroid} color={colorFor("thyroid")} onPress={() => onOrganPress("thyroid")}>
        {/* Invisible hitbox enlarges touch area for small organ */}
        <Rect x={79} y={46} width={12} height={10} fill="transparent" />
        <Path d={THYROID_PATH}    fill={`url(#grad-thyroid)`} fillOpacity={fillOpFor("thyroid")} />
        <Path d={THYROID_ISTHMUS} stroke={colorFor("thyroid")} strokeWidth={1.5} fill="none" strokeOpacity={fillOpFor("thyroid")} strokeLinecap="round" />
      </OrganGroup>

      {/* ── IMMUNE (thymus) ── */}
      <OrganGroup id="immune" status={organStatus.immune} color={colorFor("immune")} onPress={() => onOrganPress("immune")}>
        <Rect x={81} y={57} width={8} height={12} fill="transparent" />
        <Path d={IMMUNE_PATH} fill={`url(#grad-immune)`} fillOpacity={fillOpFor("immune")} />
      </OrganGroup>

      {/* ── HEART ── */}
      <OrganGroup id="heart" status={organStatus.heart} color={colorFor("heart")} onPress={() => onOrganPress("heart")}>
        <Path d={HEART_PATH} fill={`url(#grad-heart)`} fillOpacity={fillOpFor("heart")} />
        <Path d={AORTA_PATH} stroke={colorFor("heart")} strokeWidth={1.2} fill="none" strokeOpacity={fillOpFor("heart") * 0.7} strokeLinecap="round" />
      </OrganGroup>

      {/* ── BLOOD (spleen) ── */}
      <OrganGroup id="blood" status={organStatus.blood} color={colorFor("blood")} onPress={() => onOrganPress("blood")}>
        <Path d={BLOOD_PATH} fill={`url(#grad-blood)`} fillOpacity={fillOpFor("blood")} />
      </OrganGroup>

      {/* ── LIVER ── */}
      <OrganGroup id="liver" status={organStatus.liver} color={colorFor("liver")} onPress={() => onOrganPress("liver")}>
        <Path d={LIVER_PATH} fill={`url(#grad-liver)`} fillOpacity={fillOpFor("liver")} />
      </OrganGroup>

      {/* ── ADRENALS ── */}
      <OrganGroup id="adrenals" status={organStatus.adrenals} color={colorFor("adrenals")} onPress={() => onOrganPress("adrenals")}>
        <Rect x={68} y={118} width={34} height={12} fill="transparent" />
        <Ellipse cx={76} cy={123} rx={5} ry={3} fill={`url(#grad-adrenals)`} fillOpacity={fillOpFor("adrenals")} />
        <Ellipse cx={94} cy={125} rx={5} ry={3} fill={`url(#grad-adrenals)`} fillOpacity={fillOpFor("adrenals")} />
      </OrganGroup>

      {/* ── KIDNEYS ── */}
      <OrganGroup id="kidneys" status={organStatus.kidneys} color={colorFor("kidneys")} onPress={() => onOrganPress("kidneys")}>
        <Path d={KIDNEY_L_PATH} fill={`url(#grad-kidneys)`} fillOpacity={fillOpFor("kidneys")} />
        <Path d={KIDNEY_R_PATH} fill={`url(#grad-kidneys)`} fillOpacity={fillOpFor("kidneys")} />
      </OrganGroup>

      {/* ── Labels: connector dot + line + text ── */}
      {ALL_ORGAN_IDS.map((id) => {
        const cfg   = LABEL_CONFIG[id];
        const color = colorFor(id);
        const label = t(ORGAN_I18N_KEY[id]);
        const isLeft = cfg.side === "L";
        const textX  = isLeft ? cfg.lx + 24 : cfg.lx;
        return (
          <G key={id} onPress={() => onOrganPress(id)}>
            <Circle cx={cfg.ox} cy={cfg.oy} r={1.5} fill={color} fillOpacity={0.7} />
            <Line
              x1={isLeft ? cfg.lx + 26 : cfg.lx}
              y1={cfg.ly}
              x2={cfg.ox}
              y2={cfg.oy}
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
