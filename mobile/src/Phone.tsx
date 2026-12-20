import { useEffect, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Accelerometer, Gyroscope } from "expo-sensors";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";
import { useAudioPlayer } from "expo-audio";
import Svg, { Circle, Path, Polyline } from "react-native-svg";
import {
  append,
  corridor,
  liveMotion,
  magnitude,
  project,
  reliable,
  Track,
  usable,
} from "./device";
import { Point } from "./route";
import { GharCheckIn } from "./Ghar";
import {
  acknowledgeBackground,
  type BackgroundMonitoring,
  startBackground,
  stopBackground,
} from "./backgroundMonitoring";

type Task = "motion" | "record" | "follow";
const purple = "#5941dc",
  ink = "#211c47";
function Action({
  label,
  press,
  light = false,
  disabled = false,
}: {
  label: string;
  press: () => void;
  light?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      disabled={disabled}
      style={({ pressed }) => ({
        minHeight: 54,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: light ? "#f0edff" : purple,
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      })}
    >
      <Text
        style={{
          fontFamily: "Manrope_800ExtraBold",
          color: light ? purple : "white",
          fontSize: 16,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function plot(points: Point[], here?: Point) {
  const list = here ? [...points, here] : points;
  const xs = list.map((p) => p[0]),
    ys = list.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const scale = Math.min(270 / Math.max(1, w), 105 / Math.max(1, h));
  const fit = ([a, b]: Point): Point => [
    150 + (a - x - w / 2) * scale,
    65 + (b - y - h / 2) * scale,
  ];
  return { dots: points.map(fit), cursor: here ? fit(here) : undefined };
}
export function Phone({
  motion,
  back,
  monitoring,
}: {
  motion: boolean;
  back: () => void;
  monitoring: BackgroundMonitoring;
}) {
  const [task, setTask] = useState<Task>();
  const [track, save] = useState<Track | null>(null);
  const [draft, draw] = useState<Track | null>(null);
  const [here, locate] = useState<Point>();
  const [trace, graph] = useState<number[]>([]);
  const [status, show] = useState("Ready");
  const [metric, readout] = useState("");
  const [deadline, check] = useState(0);
  const [seconds, tick] = useState(30);
  const [asking, ask] = useState(false);
  const [paused, pause] = useState(false);
  const [background, setBackground] = useState(false);
  const [backgroundError, showBackgroundError] = useState("");
  const backgroundAction = useRef(false);
  const nativeStatus = monitoring.snapshot;
  const nativeActive = nativeStatus?.active === true;
  const nativePending = nativeStatus?.state === "check-in";
  const nativeExpired = nativeStatus?.state === "expired";
  const nativeSeconds = nativeStatus?.checkInAt
    ? Math.max(
        0,
        Math.ceil(
          (nativeStatus.checkInAt + 30000 - monitoring.observedAt) / 1000,
        ),
      )
    : null;
  const mounted = useRef(true);
  const quiet = useRef(0);
  const player = useAudioPlayer(require("../assets/check.wav"));
  const recording = task === "record";
  const line = recording ? draft : track;
  const { dots, cursor } = motion
    ? {
        dots: trace.map((g, i): Point => [
          300 - (trace.length - i) * 3,
          118 - Math.min(3.4, g) * 30,
        ]),
        cursor: undefined,
      }
    : plot(line?.points ?? [], here);
  const marker = cursor ?? dots.at(-1);
  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        pause(true);
        graph([]);
        locate(undefined);
        readout("");
      }
    });
    return () => {
      mounted.current = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (!nativeActive) return;
    const listener = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );
    return () => listener.remove();
  }, [nativeActive]);

  async function updateBackground(
    action: () => Promise<boolean> | undefined,
    error: string,
  ) {
    if (backgroundAction.current) return;
    backgroundAction.current = true;
    ask(true);
    showBackgroundError("");
    try {
      if (!(await action())) showBackgroundError(error);
      await monitoring.refresh();
    } catch {
      showBackgroundError(error);
    } finally {
      backgroundAction.current = false;
      ask(false);
    }
  }

  async function begin(next: Task) {
    if (asking || nativeActive) return;
    if (background && (!nativeStatus || monitoring.statusUnavailable)) {
      showBackgroundError(
        "Could not verify Android monitoring status. Try again when the connection to Android recovers.",
      );
      return;
    }
    ask(true);
    showBackgroundError("");
    if (background && next !== "record") {
      try {
        const error = await startBackground(
          next === "motion" ? "motion" : "route",
          track,
        );
        if (error) showBackgroundError(error);
        else setBackground(false);
        await monitoring.refresh();
      } catch {
        showBackgroundError("Android could not start background monitoring.");
      } finally {
        ask(false);
      }
      return;
    }
    try {
      if (next !== "motion") {
        if (!(await Location.requestForegroundPermissionsAsync()).granted) {
          show("Location permission denied");
          return;
        }
        if (!(await Location.hasServicesEnabledAsync())) {
          show("Enable location in Android settings");
          return;
        }
      }
      if (!mounted.current) return;
      if (next === "record") draw(null);
      quiet.current = 0;
      graph([]);
      locate(undefined);
      readout("");
      show("Waiting for signal");
      setTask(next);
      pause(AppState.currentState !== "active");
    } catch {
      show("Could not start sensors");
    } finally {
      ask(false);
    }
  }
  useEffect(() => {
    if (!task || paused || deadline || nativeActive) return;
    let closed = false,
      heartbeat = Date.now();
    const subscriptions: { remove: () => void }[] = [];
    function received(next: string) {
      heartbeat = Date.now();
      if (next !== "Check in") {
        show(next);
        return;
      }
      if (Date.now() < quiet.current) {
        show("Checked in");
        return;
      }
      closed = true;
      tick(30);
      check(Date.now() + 30000);
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Warning,
      ).catch(() => {});
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => {});
    }
    async function watch() {
      if (task === "motion") {
        const available = await Accelerometer.isAvailableAsync();
        const gyro = await Gyroscope.isAvailableAsync().catch(() => false);
        if (closed) return;
        if (!available) throw Error();
        const detector = liveMotion();
        let spin: number | undefined,
          spinTime = -Infinity,
          paint = -Infinity;
        if (gyro) {
          Gyroscope.setUpdateInterval(40);
          subscriptions.push(
            Gyroscope.addListener((v) => {
              spin = magnitude(v);
              spinTime = v.timestamp;
            }),
          );
        }
        Accelerometer.setUpdateInterval(40);
        subscriptions.push(
          Accelerometer.addListener((v) => {
            if (closed) return;
            const rate =
              Math.abs(v.timestamp - spinTime) < 0.25 ? spin : undefined;
            const at = v.timestamp * 1000;
            received(detector({ ...v, at }, rate));
            if (at - paint >= 95) {
              paint = at;
              const g = magnitude(v);
              graph((history) => [...history.slice(-99), g]);
              readout(
                g.toFixed(2) +
                  " g   ·   " +
                  (rate == null
                    ? "Gyro unavailable"
                    : rate.toFixed(2) + " rad/s"),
              );
            }
          }),
        );
      } else {
        const monitor = task === "follow" && track ? corridor(track) : null;
        let last = -Infinity;
        const subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 2500,
            distanceInterval: 0,
          },
          ({ coords, timestamp }) => {
            if (closed) return;
            const p = {
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
              at: timestamp,
            };
            const now = Date.now();
            const result = monitor?.(p, now);
            if (!reliable(p, now) || timestamp <= last) {
              readout("Waiting for an accurate fix");
              received("Weak GPS");
              return;
            }
            last = timestamp;
            if (task === "record") {
              draw((previous) => append(previous, p));
              received("Recording route");
            } else if (result && track) {
              locate(project(p, track.origin));
              received(result.status);
            }
            readout(
              "GPS ±" +
                Math.round(coords.accuracy!) +
                " m" +
                (result?.meters != null
                  ? "   ·   " + Math.round(result.meters) + " m from route"
                  : ""),
            );
          },
          () => {
            if (!closed) {
              show("Location unavailable");
              readout("");
              pause(true);
            }
          },
        );
        if (closed) subscription.remove();
        else subscriptions.push(subscription);
      }
    }
    void watch().catch(() => {
      if (!closed) {
        show("Sensor unavailable");
        pause(true);
      }
    });
    const watchdog = setInterval(() => {
      if (!closed && Date.now() - heartbeat > (motion ? 4000 : 15000)) {
        show("Signal lost");
        readout("");
        pause(true);
      }
    }, 1000);
    return () => {
      closed = true;
      clearInterval(watchdog);
      subscriptions.forEach((sub) => sub.remove());
    };
  }, [task, paused, deadline, track, motion, player, nativeActive]);
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(
      () => tick(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      250,
    );
    return () => clearInterval(timer);
  }, [deadline]);
  function stop(message: string) {
    check(0);
    setTask(undefined);
    pause(false);
    readout("");
    graph([]);
    locate(undefined);
    draw(null);
    show(message);
  }
  if (nativeActive) {
    if (nativePending || nativeExpired) {
      return (
        <GharCheckIn
          seconds={
            nativeExpired
              ? 0
              : monitoring.statusUnavailable
                ? null
                : nativeSeconds
          }
          detail={
            nativeExpired
              ? "Detection is paused. No message was sent."
              : motion
                ? "Your phone detected a possible fall."
                : "You’ve been away from your saved route."
          }
          error={backgroundError}
          busy={asking}
          safe={() =>
            void updateBackground(
              acknowledgeBackground,
              "Could not acknowledge the check-in. Try the notification.",
            )
          }
          stop={() =>
            void updateBackground(
              stopBackground,
              "Could not stop in the app. Use Stop in the Kavach notification.",
            )
          }
        />
      );
    }
    const labels = {
      idle: "Monitoring ended",
      starting: "Starting monitoring",
      monitoring: "Background monitoring active",
      "weak-gps": "Waiting for an accurate GPS fix",
      "off-route": "Away from the saved route",
      "check-in": "Are you okay?",
      expired: "Check-in expired",
      error: "Monitoring interrupted",
      ended: "Monitoring ended",
    };
    return (
      <ScrollView contentContainerStyle={{ padding: 19, gap: 14 }}>
        <View
          style={{
            backgroundColor: ink,
            borderRadius: 24,
            padding: 19,
            gap: 8,
          }}
        >
          <Text style={s.tag}>
            {motion ? "SAHARA" : "SAFEROUTE"} · BACKGROUND SESSION
          </Text>
          <Text
            style={[s.title, { color: "white" }]}
            accessibilityLiveRegion="polite"
          >
            {monitoring.statusUnavailable
              ? "Trying to restore status"
              : labels[nativeStatus.state]}
          </Text>
          {motion && nativeStatus.accelerationG != null && (
            <Text style={{ color: "white" }}>
              {nativeStatus.accelerationG.toFixed(2)} g
            </Text>
          )}
          {!motion && nativeStatus.accuracyMeters != null && (
            <Text style={{ color: "white" }}>
              GPS ±{Math.round(nativeStatus.accuracyMeters)} m
              {nativeStatus.distanceMeters == null
                ? ""
                : ` · ${Math.round(nativeStatus.distanceMeters)} m from route`}
            </Text>
          )}
        </View>
        <Text style={s.body}>
          Monitoring can continue with the screen locked for up to four hours.
          Stop here or from the notification.
        </Text>
        <Text style={s.note}>On-device test · No messages sent</Text>
        {!!backgroundError && (
          <Text style={s.body} accessibilityRole="alert">
            {backgroundError}
          </Text>
        )}
        <Action
          label="Stop background monitoring"
          disabled={asking}
          press={() =>
            void updateBackground(
              stopBackground,
              "Could not stop in the app. Use Stop in the Kavach notification.",
            )
          }
        />
      </ScrollView>
    );
  }

  if (deadline > 0) {
    return (
      <GharCheckIn
        seconds={seconds}
        detail={
          seconds === 0
            ? "No message was sent."
            : motion
              ? "Your phone detected a possible fall."
              : "You’ve been away from your saved route."
        }
        error=""
        busy={false}
        safe={() => {
          quiet.current = Date.now() + 300000;
          check(0);
          show("Checked in");
        }}
        stop={() => stop("Session ended")}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 19, gap: 14 }}>
      <View
        style={{ backgroundColor: ink, borderRadius: 24, padding: 19, gap: 8 }}
      >
        <Text style={s.tag}>
          {motion ? "SAHARA   /   MOTION" : "SAFEROUTE   /   GPS"} ·{" "}
          {task && !paused && !deadline ? "ACTIVE" : "ON DEVICE"}
        </Text>
        <Text style={[s.title, { color: "white" }]}>
          {deadline
            ? "Check-in"
            : task && paused
              ? "Paused · " + status
              : status}
        </Text>
        <Svg width="100%" height={135} viewBox="0 0 300 130">
          <Path
            d="M0 32H300 M0 65H300 M0 98H300 M75 0V130 M150 0V130 M225 0V130"
            stroke="#3d3768"
          />
          {dots.length > 1 && (
            <Polyline
              points={dots.map((p) => p.join(",")).join(" ")}
              stroke="#71edc8"
              strokeWidth={3}
              fill="none"
              strokeLinejoin="round"
            />
          )}
          {marker && (
            <Circle
              cx={marker[0]}
              cy={marker[1]}
              r={5}
              stroke={purple}
              fill="white"
              strokeWidth={2}
            />
          )}
        </Svg>
        <Text style={{ color: "white", fontFamily: "Manrope_700Bold" }}>
          {metric ||
            (motion
              ? "Acceleration  ·  Rotation"
              : line
                ? line.points.length + " route points"
                : "No route in memory")}
        </Text>
      </View>
      <>
        <Text style={s.body}>
          {motion
            ? "Move or rotate the phone gently to see the signal. An impact, tilt and sustained stillness can trigger a check-in. This experimental detector can miss falls and raise false alarms."
            : recording
              ? "Record at least 4 accurate points and move 100 m from your start. Saving replaces the previous route."
              : track
                ? "Follow the saved line. Staying more than 150 m away, plus GPS uncertainty, for 60 seconds triggers a check-in. Traffic is unavailable."
                : "Record your usual route outdoors, then follow it on a later trip. The line stays in memory until you clear it or leave this view."}
        </Text>
        <Text style={s.note}>
          {background && !task ? "Background test" : "Foreground only"} · No
          messages sent
        </Text>
        {!task ? (
          <>
            {!!backgroundError && (
              <Text style={s.body} accessibilityRole="alert">
                {backgroundError}
              </Text>
            )}
            {monitoring.snapshot?.state === "error" && (
              <Text style={s.body} accessibilityRole="alert">
                Android stopped background monitoring. Start again when you are
                ready.
              </Text>
            )}
            {monitoring.available && (motion || !!track) && (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{
                  checked: background,
                  disabled:
                    asking ||
                    !monitoring.snapshot ||
                    monitoring.statusUnavailable,
                }}
                disabled={
                  asking || !monitoring.snapshot || monitoring.statusUnavailable
                }
                onPress={() => setBackground(!background)}
                style={{
                  backgroundColor: "#f0edff",
                  borderRadius: 16,
                  padding: 14,
                  gap: 6,
                }}
              >
                <Text style={s.note}>
                  {background ? "✓ " : "○ "}Keep monitoring in the background
                </Text>
                <Text style={s.body}>
                  Up to four hours, including while locked. Uses extra battery.
                  Android shows a notification with a Stop button. Keep this
                  screen open until monitoring starts.
                </Text>
              </Pressable>
            )}
            {motion ? (
              <Action
                label={
                  background ? "Start background motion" : "Start phone sensors"
                }
                press={() => begin("motion")}
                disabled={asking}
              />
            ) : (
              <>
                {track && (
                  <Action
                    label={
                      background
                        ? "Follow route in background"
                        : "Follow saved route"
                    }
                    press={() => begin("follow")}
                    disabled={asking}
                  />
                )}
                <Action
                  label={
                    track ? "Record replacement route" : "Record GPS route"
                  }
                  press={() => begin("record")}
                  disabled={asking}
                  light={!!track}
                />
                {track && (
                  <Action
                    label="Forget route"
                    light
                    disabled={asking}
                    press={() => {
                      save(null);
                      show("Route cleared");
                    }}
                  />
                )}
              </>
            )}
            <Action
              label="Back to replay"
              light
              disabled={asking}
              press={back}
            />
          </>
        ) : (
          <>
            {recording && (
              <Action
                label="Save route on this screen"
                disabled={!usable(draft)}
                press={() => {
                  save(draft);
                  stop("Route ready");
                }}
              />
            )}
            <Action
              label={paused ? "Resume" : "Pause"}
              light
              press={() => {
                pause(!paused);
                show("Waiting for signal");
                readout("");
              }}
            />
            <Action
              label={recording ? "Discard recording" : "End session"}
              press={() => stop("Session ended")}
            />
          </>
        )}
      </>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 24, fontFamily: "Manrope_800ExtraBold", color: ink },
  body: {
    fontSize: 15,
    lineHeight: 23,
    color: "#55536d",
    fontFamily: "Manrope_500Medium",
  },
  tag: { fontSize: 12, fontFamily: "Manrope_800ExtraBold", color: "#78ebca" },
  note: { fontSize: 13, fontFamily: "Manrope_700Bold", color: purple },
});
