import { useState, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Platform,
  StyleSheet,
} from "react-native";
import { Accelerometer } from "expo-sensors";
import { Activity, Building2, Route } from "lucide-react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import { Sample } from "./motion";
import { districts } from "./civic";
export type Mode = "SafeRoute" | "Sahara" | "Civic";
export function Modes({
  mode,
  select,
}: {
  mode: Mode;
  select: (m: Mode) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        paddingHorizontal: 10,
        paddingBottom: 9,
        backgroundColor: "white",
      }}
    >
      {(["SafeRoute", "Sahara", "Civic"] as const).map((name, i) => {
        const Icon = [Route, Activity, Building2][i],
          color = mode === name ? "#5941dc" : "#656579";
        return (
          <Pressable
            key={name}
            onPress={() => select(name)}
            accessibilityRole="radio"
            accessibilityState={{ checked: name === mode }}
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 5,
              minHeight: 42,
              backgroundColor: mode === name ? "#efebff" : "white",
              borderRadius: 14,
            }}
          >
            <Icon color={color} size={16} />
            <Text
              style={{ color, fontFamily: "Manrope_700Bold", fontSize: 13 }}
            >
              {name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Pulse({
  samples,
  index,
  running,
}: {
  samples: Sample[];
  index: number;
  running: boolean;
}) {
  const [signal, set] = useState("Sensor idle");
  useEffect(() => {
    if (!running || Platform.OS !== "android") return;
    let done = false,
      sub: ReturnType<typeof Accelerometer.addListener> | undefined;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (done) return;
        if (!ok) {
          set("Phone sensor unavailable");
          return;
        }
        Accelerometer.setUpdateInterval(300);
        sub = Accelerometer.addListener(({ x, y, z }) => {
          if (!done)
            set("Phone indicator  ·  " + Math.hypot(x, y, z).toFixed(2) + " g");
        });
      })
      .catch(() => {
        if (!done) set("Phone sensor unavailable");
      });
    return () => {
      done = true;
      sub?.remove();
    };
  }, [running]);
  const points = samples.map(
    ({ x, y, z }, i) => i * 2 + "," + (65 - Math.hypot(x, y, z) * 17),
  );
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#211c47",
        paddingBottom: 18,
      }}
    >
      <Text
        style={{
          color: "#d6d0ff",
          fontFamily: "Manrope_700Bold",
          fontSize: 12,
        }}
      >
        MOTION REPLAY / {(index / 10).toFixed(1)} s
      </Text>
      <Svg width="90%" height={Platform.OS === "web" ? 150 : "48%"} viewBox="-6 0 292 72">
        <Polyline
          points={points.join(" ")}
          fill="none"
          stroke="#62588e"
          strokeWidth={2}
        />
        <Polyline
          points={points.slice(0, index + 1).join(" ")}
          fill="none"
          stroke="#78ebca"
          strokeWidth={3}
        />
        <Circle
          cx={index * 2}
          cy={Number(points[index].split(",")[1])}
          r={4}
          fill="white"
        />
      </Svg>
      <Text style={{ color: "white", fontSize: 13 }}>
        {Platform.OS !== "android"
          ? "Synthetic samples only"
          : running
            ? signal
            : "Phone sensor paused"}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  title: { fontSize: 26, color: "#211c47", fontFamily: "Manrope_800ExtraBold" },
  body: { color: "#585773", fontSize: 14, lineHeight: 21 },
  strong: { color: "#211c47", fontFamily: "Manrope_700Bold", fontSize: 16 },
});
export function Civic() {
  const [week, change] = useState(0);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#f5f5fc" }}
      contentContainerStyle={{
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
        padding: 22,
        gap: 16,
      }}
    >
      <Text style={styles.title}>District check-ins</Text>
      <Text style={styles.body}>
        Synthetic Bengaluru data · Commute prompts per 100 sessions. These
        counts cannot establish danger or crime rates.
      </Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {["This week", "Last week"].map((w, i) => (
          <Pressable
            accessibilityRole="button"
            key={w}
            onPress={() => change(i)}
            style={{
              backgroundColor: i === week ? "#5941dc" : "white",
              padding: 13,
              borderRadius: 15,
            }}
          >
            <Text
              style={{
                color: i === week ? "white" : "#211c47",
                fontFamily: "Manrope_700Bold",
              }}
            >
              {w}
            </Text>
          </Pressable>
        ))}
      </View>
      {districts(week).map((d) => (
        <View
          key={d.name}
          style={{
            backgroundColor: "white",
            padding: 18,
            borderRadius: 18,
            gap: 10,
          }}
        >
          <Text style={styles.strong}>{d.name}</Text>
          {"rate" in d ? (
            <>
              <View
                style={{
                  backgroundColor: "#eeeafa",
                  height: 9,
                  borderRadius: 8,
                }}
              >
                <View
                  style={{
                    width: d.rate + "%",
                    backgroundColor: "#5941dc",
                    height: 9,
                    borderRadius: 8,
                  }}
                />
              </View>
              <Text style={styles.body}>
                {d.events} check-ins · {d.sessions} sessions · {d.rate} per 100
              </Text>
            </>
          ) : (
            <Text style={styles.body}>Hidden · fewer than 10 participants</Text>
          )}
        </View>
      ))}
      <Text style={styles.body}>
        Use these patterns to prioritize reviews of diversions or connectivity.
        No trip locations or individual reports are included.
      </Text>
    </ScrollView>
  );
}
