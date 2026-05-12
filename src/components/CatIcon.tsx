import Svg, { Path, Circle } from "react-native-svg";
import type { BiomarkerCategory } from "../types";

type Props = { category: BiomarkerCategory | string; size?: number; color?: string };

export default function CatIcon({ category, size = 18, color = "#f4f5f8" }: Props) {
  const s = size;
  switch (category) {
    case "iron":
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Path d="M12 3s7 7 7 12a7 7 0 11-14 0c0-5 7-12 7-12z" stroke={color} strokeWidth="1.6" />
        </Svg>
      );
    case "vitamins":
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="1.6" />
          <Path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </Svg>
      );
    case "hormones":
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Circle cx="8" cy="14" r="4" stroke={color} strokeWidth="1.6" />
          <Circle cx="16" cy="10" r="4" stroke={color} strokeWidth="1.6" />
        </Svg>
      );
    case "inflammation":
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Path d="M12 21c-4 0-7-2.5-7-6 0-2.5 1.5-4 3-5 0 2 2 3 2 0 0-3 1-5 4-7 0 4 2 4 4 7 1 1.5 1 3 1 5 0 3.5-3 6-7 6z" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
        </Svg>
      );
    case "metabolic":
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Path d="M3 13l4-2 3 4 4-8 3 6 4-3" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "cardiovascular":
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Path d="M12 21s-7-5-7-11a4 4 0 017-2.5A4 4 0 0119 10c0 6-7 11-7 11z" stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
        </Svg>
      );
    default:
      return (
        <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.6" />
        </Svg>
      );
  }
}
