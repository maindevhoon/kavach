import { useState } from "react";
import { View } from "react-native";
import Svg, {
  G,
  Path,
  Rect,
  Circle,
  Polyline,
  Text as Label,
} from "react-native-svg";
import { route, alternate, Point } from "./route";

const major = [
  "M-300 210 H76 L106 180 H150 L182 148 V116 L206 92 H264 L450 -94",
  "M-180 -80 L178 278 V600",
  "M-30 -50 L-30 44 L106 180 V520",
  "M-100 430 L150 180 L178 208 H240 L264 184 V-300",
  "M-60 92 H206 L395 -97",
  "M-130 12 H310 L440 142 H750",
  "M-20 288 H128 L172 332 H290 L490 132 H735",
  "M-50 148 H244 L290 102 H718",
  "M240 208 L269 237 H700",
  "M-100 -180 H220 L350 -50 V500",
  "M76 210 V610",
  "M-160 -400 V600",
  "M430 -300 V700",
];
const river =
  "M385 -480 C210 -210 450 -130 360 26 S414 182 304 310 S400 510 280 750";
const parks = [
  [8, 101, 52, 38],
  [114, 107, 38, 31],
  [203, 158, 43, 34],
  [280, 125, 39, 52],
  [123, 224, 37, 47],
  [28, 28, 46, 49],
  [208, 25, 37, 42],
  [385, 174, 97, 50],
  [-125, 210, 90, 72],
  [60, -125, 79, 73],
  [300, 357, 120, 90],
];
const areas: [string, number, number][] = [
  ["INDIRANAGAR", 96, 83],
  ["DOMLUR", 221, 257],
  ["HAL STAGE II", 294, 202],
  ["ULSOOR", 32, 15],
  ["KODIHALLI", 437, 161],
  ["CAMBRIDGE", -46, 176],
  ["JOGUPALYA", 114, 323],
  ["NEW THIPPASANDRA", 286, -24],
];
const blocks = Array.from({ length: 42 }, (_, i) => i * 26 - 370);
const street = blocks
  .map((v, i) => "M" + v + " -400 V700 M-400 " + (v + (i % 3) * 4) + " H760")
  .join(" ");
const line = (p: Point[]) => p.map(([x, y]) => x + "," + y).join(" ");
export const violet = "#5941dc";
export function City({
  point,
  zoom,
  appearance,
  radius,
  congestion,
}: {
  point: Point;
  zoom: number;
  appearance?: "ghar";
  radius?: number;
  congestion?: boolean;
}) {
  const warm = appearance === "ghar";
  const accent = warm ? "#176347" : violet;
  const [{ width: w, height: h }, size] = useState({ width: 390, height: 350 });
  const scale = Math.min(w / 366, h / 260) * zoom;
  return (
    <View
      style={{ flex: 1, backgroundColor: warm ? "#f0e2c7" : "#efede6" }}
      onLayout={(e) => size(e.nativeEvent.layout)}
      accessible
      accessibilityLabel="Simulated map from Indiranagar to home in Bengaluru"
    >
      <Svg width="100%" height="100%" viewBox={"0 0 " + w + " " + h}>
        <G
          transform={
            "translate(" +
            w / 2 +
            " " +
            h / 2 +
            ") scale(" +
            scale +
            ") translate(-" +
            (zoom > 1 ? point[0] : 186) +
            " -" +
            (zoom > 1 ? point[1] : 135) +
            ")"
          }
        >
          <Rect
            x={-400}
            y={-400}
            width={1200}
            height={1200}
            fill={warm ? "#efe1c6" : "#ecebe6"}
          />
          <Path
            d={street}
            transform="rotate(-12 130 160)"
            stroke={warm ? "#fff5e3" : "#faf9f5"}
            strokeWidth={3.6}
          />
          <Path
            d={street}
            transform="rotate(35 150 180)"
            stroke={warm ? "#fff1d8" : "#f8f7f3"}
            strokeWidth={1.7}
          />
          {parks.map(([x, y, width, height], i) => (
            <G key={i}>
              <Rect
                {...{ x, y, width, height }}
                rx={6}
                fill={warm ? "#c9d3a0" : "#c6e4c8"}
              />
              <Path
                d={
                  "M" +
                  x +
                  " " +
                  (y + height / 2) +
                  " l" +
                  width +
                  " " +
                  -height / 4
                }
                stroke="#deeed5"
                strokeWidth={2}
              />
              {[0, 1, 2, 3, 4].map((j) => (
                <Circle
                  key={j}
                  cx={x + 6 + ((j * 17) % (width - 10))}
                  cy={y + 6 + ((j * 13) % (height - 10))}
                  r={3}
                  fill="#add7b6"
                />
              ))}
            </G>
          ))}
          <Path
            d={river}
            stroke={warm ? "#aed2c5" : "#b6dff2"}
            strokeWidth={30}
            fill="none"
          />
          {[warm ? "#e4d2b5" : "#dfded9", warm ? "#fff8eb" : "#fff"].map(
            (c, i) => (
              <Path
                key={c}
                d={major.join(" ")}
                stroke={c}
                strokeWidth={i ? 7 : 9}
                fill="none"
                strokeLinejoin="round"
              />
            ),
          )}
          {areas.map(([name, x, y]) => (
            <Label
              key={name}
              x={x}
              y={y}
              fill={warm ? "#534845" : "#808482"}
              fontSize={8}
              fontWeight="600"
              letterSpacing={1}
              textAnchor="middle"
            >
              {name}
            </Label>
          ))}
          <Polyline
            points={line(alternate)}
            stroke={warm ? "#8f7959" : "#9991c9"}
            strokeDasharray="4 5"
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
          />
          {warm && radius && (
            <Circle
              cx={point[0]}
              cy={point[1]}
              r={radius * 100}
              fill="#246659"
              fillOpacity={0.07}
              stroke="#24584c"
              strokeWidth={1.2}
              strokeDasharray="5 5"
            />
          )}
          {["white", accent].map((stroke, i) => (
            <Polyline
              key={stroke}
              points={line(route)}
              stroke={stroke}
              fill="none"
              strokeLinejoin="round"
              strokeWidth={i ? 5 : 9}
            />
          ))}
          {warm && congestion && (
            <>
              <Polyline
                points={line(route.slice(2, 4))}
                stroke="#e79518"
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Polyline
                points={line(route.slice(3, 6))}
                stroke="#b83e2e"
                strokeWidth={5}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}
          {warm && (
            <>
              <Rect
                x={44}
                y={226}
                width={87}
                height={21}
                rx={6}
                fill="#104c45"
              />
              <Label
                x={87.5}
                y={240}
                fill="#fff5e3"
                fontWeight="700"
                fontSize={11}
                textAnchor="middle"
              >
                Indiranagar
              </Label>
              <Rect
                x={247}
                y={7}
                width={70}
                height={21}
                rx={6}
                fill="#104c45"
              />
              <Label
                x={282}
                y={21}
                fill="#fff5e3"
                fontWeight="700"
                fontSize={11}
                textAnchor="middle"
              >
                Domlur
              </Label>
            </>
          )}
          <Circle
            cx={76}
            cy={210}
            r={6}
            stroke={accent}
            strokeWidth={3}
            fill="white"
          />
          <G transform="translate(296 60)">
            <Path
              d="M0 0 Q-16 -15 -16 -25 A16 16 0 1 1 16 -25 Q16 -15 0 0"
              fill={warm ? "#bd4b13" : "#232039"}
              stroke="white"
              strokeWidth={2}
            />
            <Path
              d="M-7 -26 L0 -32 L7 -26 V-19 H2 V-24 H-2 V-19 H-7 Z"
              fill="white"
            />
          </G>
          <G transform={"translate(" + point.join(" ") + ")"}>
            {!warm && <Circle r={24} fill={accent} opacity={0.15} />}
            <Circle
              r={warm ? 10 : 15}
              fill={warm ? "#236c9e" : accent}
              stroke="white"
              strokeWidth={3}
            />
            <Path d="M6 -7 L2 8 L-1 1 L-8 -2 Z" fill="white" />
          </G>
        </G>
      </Svg>
    </View>
  );
}
