import { useWindowDimensions } from "react-native";
import Svg, { Path, Circle, Rect, Line, Text as SvgText } from "react-native-svg";
import type { ForecastPoint } from "../services/trendForecast";

interface DataPoint {
  date: string;
  value: number;
}

interface Props {
  data: DataPoint[];
  referenceMin: number;
  referenceMax: number;
  unit: string;
  overlayData?: DataPoint[];
  overlayLabel?: string;
  forecastPoints?: ForecastPoint[];
}

const HEIGHT = 200;
const ACCENT = "#00E5C7";
const RED = "#ff5d6c";
const MUTED = "#8a8b91";
const CARD_BG = "#16171f";
const OVERLAY_COLOR = "#F59E0B";

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

const FORECAST_COLOR = "#a78bfa";

export default function TrendChart({ data, referenceMin, referenceMax, unit, overlayData, overlayLabel, forecastPoints }: Props) {
  const { width: screenWidth } = useWindowDimensions();

  const hasOverlay = overlayData && overlayData.length > 0;
  const padRight = hasOverlay ? 40 : 16;
  const PADDING = { top: 24, bottom: 36, left: 44, right: padRight };

  const chartWidth = screenWidth - 48;

  if (data.length === 0) return null;

  const plotW = chartWidth - PADDING.left - PADDING.right;
  const plotH = HEIGHT - PADDING.top - PADDING.bottom;

  // Date-based x positioning — extend to cover forecast horizon
  const bioTimes = data.map((d) => new Date(d.date).getTime());
  const forecastTimes = forecastPoints?.map((p) => new Date(p.date).getTime()) ?? [];
  const xMin = Math.min(...bioTimes);
  const xMax = Math.max(...bioTimes, ...forecastTimes);

  function xFromDate(iso: string): number {
    if (xMin === xMax) return PADDING.left + plotW / 2;
    const t = new Date(iso).getTime();
    return PADDING.left + ((t - xMin) / (xMax - xMin)) * plotW;
  }

  // Biomarker y-scale — include forecast band in domain
  const forecastBandValues = forecastPoints
    ? forecastPoints.flatMap((p) => [p.upper, p.lower])
    : [];
  const allBioValues = [
    ...data.map((d) => d.value),
    referenceMin,
    referenceMax,
    ...forecastBandValues,
  ];
  const rawMin = Math.min(...allBioValues);
  const rawMax = Math.max(...allBioValues);
  const bioPad = (rawMax - rawMin) * 0.15 || 1;
  const yMin = rawMin - bioPad;
  const yMax = rawMax + bioPad;

  function yPos(value: number): number {
    return PADDING.top + plotH - ((value - yMin) / (yMax - yMin)) * plotH;
  }

  // Overlay y-scale
  let oYPos: ((v: number) => number) | null = null;
  let overlayTickMin = 0;
  let overlayTickMax = 0;

  if (hasOverlay) {
    const oVals = overlayData!.map((d) => d.value);
    const oMin = Math.min(...oVals);
    const oMax = Math.max(...oVals);
    const oPad = (oMax - oMin) * 0.15 || 1;
    const oYMin = oMin - oPad;
    const oYMax = oMax + oPad;
    oYPos = (v: number) =>
      PADDING.top + plotH - ((v - oYMin) / (oYMax - oYMin)) * plotH;
    overlayTickMin = Math.round(oMin);
    overlayTickMax = Math.round(oMax);
  }

  const refTop = yPos(referenceMax);
  const refBot = yPos(referenceMin);

  const linePath = data
    .map((d, i) => `${i === 0 ? "M" : "L"} ${xFromDate(d.date)} ${yPos(d.value)}`)
    .join(" ");

  const overlayPath =
    hasOverlay && overlayData!.length > 1
      ? overlayData!
          .map((d, i) => `${i === 0 ? "M" : "L"} ${xFromDate(d.date)} ${oYPos!(d.value)}`)
          .join(" ")
      : null;

  return (
    <Svg width={chartWidth} height={HEIGHT}>
      {/* Reference band */}
      <Rect
        x={PADDING.left}
        y={refTop}
        width={plotW}
        height={refBot - refTop}
        fill={`${ACCENT}18`}
      />

      {/* Reference lines */}
      <Line
        x1={PADDING.left} y1={refTop} x2={PADDING.left + plotW} y2={refTop}
        stroke={`${ACCENT}55`} strokeWidth={1} strokeDasharray="4,3"
      />
      <Line
        x1={PADDING.left} y1={refBot} x2={PADDING.left + plotW} y2={refBot}
        stroke={`${ACCENT}55`} strokeWidth={1} strokeDasharray="4,3"
      />

      {/* Y-axis labels (left) */}
      {[referenceMin, referenceMax].map((tick) => (
        <SvgText
          key={tick}
          x={PADDING.left - 6}
          y={yPos(tick) + 4}
          fontSize={9}
          fill={MUTED}
          textAnchor="end"
        >
          {tick}
        </SvgText>
      ))}

      {/* Overlay line */}
      {overlayPath && (
        <Path
          d={overlayPath}
          stroke={OVERLAY_COLOR}
          strokeWidth={1.5}
          fill="none"
          strokeDasharray="5,3"
          opacity={0.8}
        />
      )}

      {/* Overlay y-axis labels (right) */}
      {hasOverlay && oYPos && (
        <>
          <SvgText
            x={PADDING.left + plotW + 5}
            y={oYPos(overlayTickMin) + 4}
            fontSize={9}
            fill={OVERLAY_COLOR}
            textAnchor="start"
          >
            {overlayTickMin}
          </SvgText>
          <SvgText
            x={PADDING.left + plotW + 5}
            y={oYPos(overlayTickMax) + 4}
            fontSize={9}
            fill={OVERLAY_COLOR}
            textAnchor="start"
          >
            {overlayTickMax}
          </SvgText>
          {overlayLabel && (
            <SvgText
              x={PADDING.left + plotW + 5}
              y={PADDING.top - 8}
              fontSize={9}
              fill={OVERLAY_COLOR}
              textAnchor="start"
            >
              {overlayLabel}
            </SvgText>
          )}
        </>
      )}

      {/* Forecast confidence band */}
      {forecastPoints && forecastPoints.length > 1 && (() => {
        const upperEdge = forecastPoints
          .map((p, i) => `${i === 0 ? "M" : "L"} ${xFromDate(p.date)} ${yPos(p.upper)}`)
          .join(" ");
        const lowerEdge = [...forecastPoints]
          .reverse()
          .map((p) => `L ${xFromDate(p.date)} ${yPos(p.lower)}`)
          .join(" ");
        return (
          <Path
            d={`${upperEdge} ${lowerEdge} Z`}
            fill={`${FORECAST_COLOR}14`}
            stroke="none"
          />
        );
      })()}

      {/* Forecast line (from last historical point) */}
      {forecastPoints && forecastPoints.length > 0 && (() => {
        const last = data[data.length - 1];
        const d = [
          `M ${xFromDate(last.date)} ${yPos(last.value)}`,
          ...forecastPoints.map((p) => `L ${xFromDate(p.date)} ${yPos(p.value)}`),
        ].join(" ");
        return (
          <Path
            d={d}
            stroke={FORECAST_COLOR}
            strokeWidth={1.5}
            fill="none"
            strokeDasharray="5,4"
            opacity={0.85}
          />
        );
      })()}

      {/* Forecast end-point circle */}
      {forecastPoints && forecastPoints.length > 0 && (() => {
        const last = forecastPoints[forecastPoints.length - 1];
        return (
          <Circle
            cx={xFromDate(last.date)}
            cy={yPos(last.value)}
            r={4}
            fill={CARD_BG}
            stroke={FORECAST_COLOR}
            strokeWidth={1.5}
            opacity={0.85}
          />
        );
      })()}

      {/* Forecast horizon date label */}
      {forecastPoints && forecastPoints.length > 0 && (() => {
        const last = forecastPoints[forecastPoints.length - 1];
        return (
          <SvgText
            x={xFromDate(last.date)}
            y={HEIGHT - 6}
            fontSize={9}
            fill={FORECAST_COLOR}
            textAnchor="middle"
            opacity={0.7}
          >
            {formatDateShort(last.date)}
          </SvgText>
        );
      })()}

      {/* Biomarker line */}
      <Path d={linePath} stroke={ACCENT} strokeWidth={2} fill="none" />

      {/* Biomarker points */}
      {data.map((d, i) => {
        const inRange = d.value >= referenceMin && d.value <= referenceMax;
        return (
          <Circle
            key={i}
            cx={xFromDate(d.date)}
            cy={yPos(d.value)}
            r={5}
            fill={CARD_BG}
            stroke={inRange ? ACCENT : RED}
            strokeWidth={2}
          />
        );
      })}

      {/* Value labels above points */}
      {data.map((d, i) => {
        const inRange = d.value >= referenceMin && d.value <= referenceMax;
        return (
          <SvgText
            key={i}
            x={xFromDate(d.date)}
            y={yPos(d.value) - 10}
            fontSize={9}
            fill={inRange ? ACCENT : RED}
            textAnchor="middle"
            fontWeight="bold"
          >
            {d.value}
          </SvgText>
        );
      })}

      {/* X-axis date labels */}
      {data.map((d, i) => (
        <SvgText
          key={i}
          x={xFromDate(d.date)}
          y={HEIGHT - 6}
          fontSize={9}
          fill={MUTED}
          textAnchor="middle"
        >
          {formatDateShort(d.date)}
        </SvgText>
      ))}

      {/* Unit label */}
      <SvgText
        x={PADDING.left + plotW}
        y={PADDING.top - 8}
        fontSize={9}
        fill={MUTED}
        textAnchor="end"
      >
        {unit}
      </SvgText>
    </Svg>
  );
}
