import { useCallback, useEffect, useRef, useState } from "react";
import { requireOptionalNativeModule } from "expo";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import * as Location from "expo-location";
import type { Track } from "./device";

type MonitoringMode = "motion" | "route";
type MonitoringState =
  | "idle"
  | "starting"
  | "monitoring"
  | "weak-gps"
  | "off-route"
  | "check-in"
  | "expired"
  | "ended"
  | "error";

type Snapshot = {
  active: boolean;
  mode: MonitoringMode | null;
  state: MonitoringState;
  checkInAt: number | null;
  distanceMeters: number | null;
  accelerationG: number | null;
  accuracyMeters: number | null;
};

type NativeMonitoring = {
  startMotion(): Promise<boolean>;
  startRoute(route: {
    latitude: number;
    longitude: number;
    points: number[][];
  }): Promise<boolean>;
  stop(): Promise<boolean>;
  acknowledge(): Promise<boolean>;
  status(): Promise<Snapshot>;
};

const nativeMonitoring =
  Platform.OS === "android"
    ? requireOptionalNativeModule<NativeMonitoring>("KavachMonitoring")
    : null;

export type BackgroundMonitoring = ReturnType<typeof useBackgroundMonitoring>;

export function useBackgroundMonitoring() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const polling = useRef({ readId: 0 });
  const [observedAt, setObservedAt] = useState(0);

  const refresh = useCallback(async () => {
    if (!nativeMonitoring) return;
    const id = ++polling.current.readId;
    try {
      const next = await nativeMonitoring.status();
      if (id === polling.current.readId) {
        // Idle polls carry no live readings. Keep the existing snapshot
        // when the service is still idle, including during replay.
        setSnapshot((previous) =>
          previous &&
          !previous.active &&
          !next.active &&
          previous.state === next.state &&
          previous.mode === next.mode
            ? previous
            : next,
        );
        setStatusUnavailable(false);
        if (next.checkInAt) setObservedAt(Date.now());
      }
    } catch {
      if (id === polling.current.readId) setStatusUnavailable(true);
    }
  }, []);

  useEffect(() => {
    if (!nativeMonitoring) return;
    const counters = polling.current;
    const initialRead = setTimeout(() => void refresh(), 0);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 1000);
    return () => {
      counters.readId++;
      clearTimeout(initialRead);
      listener.remove();
      clearInterval(interval);
    };
  }, [refresh]);

  return {
    available: nativeMonitoring !== null,
    snapshot,
    observedAt,
    statusUnavailable,
    refresh,
  };
}

export async function startBackground(
  mode: MonitoringMode,
  track: Track | null,
) {
  if (!nativeMonitoring)
    return "Background monitoring is unavailable in this build.";
  if (Number(Platform.Version) >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    const result = await PermissionsAndroid.request(permission);
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      return "Allow Kavach notifications in Android settings and try again.";
    }
  }

  if (mode === "route") {
    if (!track) return "Record and save a route first.";
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted || permission.android?.accuracy !== "fine") {
      return "Allow precise location in Android settings and try again.";
    }
    if (!(await Location.hasServicesEnabledAsync())) {
      return "Turn on location in Android settings and try again.";
    }
  }
  if (AppState.currentState !== "active") return "Open Kavach and try again.";

  const started =
    mode === "route" && track
      ? await nativeMonitoring.startRoute({
          latitude: track.origin.latitude,
          longitude: track.origin.longitude,
          points: track.points,
        })
      : await nativeMonitoring.startMotion();
  if (!started) return "Android could not start background monitoring.";

  // Service startup happens after Android accepts the start request.
  for (let attempt = 0; attempt < 15; attempt++) {
    const snapshot = await nativeMonitoring.status();
    if (snapshot.active && snapshot.mode === mode) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
  }
  return "Could not confirm that monitoring started. Check the Kavach notification and Android settings.";
}

export const stopBackground = () => nativeMonitoring?.stop();
export const acknowledgeBackground = () => nativeMonitoring?.acknowledge();
