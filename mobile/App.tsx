import { useState, ReactNode } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet as S,
  Modal,
  ScrollView,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  useFonts,
  Manrope_500Medium,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import {
  ArrowRight,
  ShieldCheck,
  Check,
  Crosshair,
  Route,
  ChevronDown,
  Play,
  Pause,
  PhoneCall,
  Car,
  Navigation,
  MapPin,
  Radio,
  CircleCheck,
  WifiOff,
  LockKeyhole,
  X,
} from "lucide-react-native";
import { City, violet } from "./src/City";
import { scenarios, Scenario } from "./src/route";
import { useTrip } from "./src/useTrip";

const ink = "#201e38",
  muted = "#656579",
  soft = "#f2f0ff",
  rose = "#bb374e";
const bold = "Manrope_800ExtraBold",
  medium = "Manrope_500Medium",
  semi = "Manrope_700Bold";
const icon = { size: 19, color: violet, strokeWidth: 2 };
const labels: Record<Scenario, string> = {
  Usual: "Usual route",
  Traffic: "Traffic diversion",
  Detour: "Unexpected detour",
  Unknown: "Unknown traffic",
  "Weak GPS": "Weak GPS",
};
const details: Record<Scenario, string> = {
  Usual: "Stay on the saved route all the way home.",
  Traffic: "Take the dotted alternate and rejoin the route.",
  Detour: "Leave the route on a clear road to trigger a check-in.",
  Unknown: "Leave the route with no traffic information.",
  "Weak GPS": "Replay unreliable fixes without raising an alert.",
};
function Button({
  onPress,
  children,
  color = violet,
  disabled = false,
}: {
  onPress: () => void;
  children: ReactNode;
  color?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        {
          backgroundColor: color,
          opacity: disabled ? 0.48 : pressed ? 0.78 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}
function Overlay({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={s.dim}>
        <ScrollView
          style={s.dialog}
          contentContainerStyle={{ gap: 16, padding: 24 }}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
function Home() {
  const t = useTrip();
  const { width, height } = useWindowDimensions();
  const wide = width >= 810;
  const [picker, pick] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [review, ask] = useState(false);
  const [info, explain] = useState(false);
  const published = t.incident?.state === "PUBLISHED";
  const title = t.active
    ? t.finished
      ? "Replay complete"
      : t.paused
        ? "Replay paused"
        : t.status
    : "Evening commute";
  const end = () => {
    setZoom(1);
    void t.stop();
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar style="dark" />
      <View style={[s.root, wide && { flexDirection: "row" }]}>
        <View
          style={{
            flex: wide ? 1 : undefined,
            height: wide ? "100%" : Math.max(244, height - 423),
            backgroundColor: "#ecebe6",
          }}
        >
          <View style={s.header}>
            <View style={s.row}>
              <View style={s.logo}>
                <ShieldCheck color="white" size={24} />
              </View>
              <Text style={s.brand}>Kavach</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => explain(true)}
              style={s.demo}
            >
              <Radio {...icon} size={16} />
              <Text style={s.tag}>Demo mode</Text>
            </Pressable>
          </View>
          <City point={t.fix.point} zoom={zoom} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              zoom === 1 ? "Follow position" : "Show entire route"
            }
            onPress={() => setZoom(zoom === 1 ? 1.6 : 1)}
            style={[s.locate, { bottom: wide ? 26 : 34 }]}
          >
            <Crosshair color={zoom === 1 ? ink : violet} size={21} />
          </Pressable>
        </View>
        <ScrollView
          style={[
            s.sheet,
            wide && {
              width: 416,
              flexBasis: 416,
              flexGrow: 0,
              borderRadius: 0,
              marginTop: 0,
            },
          ]}
          contentContainerStyle={{
            paddingHorizontal: wide ? 30 : 22,
            paddingVertical: 22,
            gap: 18,
            flexGrow: 1,
            justifyContent: "center",
          }}
        >
          <View style={{ gap: 6 }}>
            <View style={s.between}>
              <Text style={s.eyebrow}>SAFEROUTE</Text>
              <Text style={s.small}>Bengaluru · Replay</Text>
            </View>
            <Text accessibilityLiveRegion="polite" style={s.title}>
              {title}
            </Text>
            <View style={s.row}>
              <MapPin size={15} color={muted} />
              <Text style={s.body}>Indiranagar</Text>
              <ArrowRight size={16} color={muted} />
              <Text style={s.body}>Home</Text>
            </View>
          </View>
          <Pressable
            disabled={t.active}
            accessibilityRole="button"
            accessibilityLabel={"Scenario: " + labels[t.scenario]}
            onPress={() => pick(true)}
            style={s.route}
          >
            <View style={s.row}>
              {t.scenario === "Traffic" ? (
                <Car {...icon} />
              ) : t.scenario === "Weak GPS" ? (
                <WifiOff {...icon} />
              ) : (
                <Route {...icon} />
              )}
              <Text style={s.label}>{labels[t.scenario]}</Text>
            </View>
            {t.active ? (
              <Text style={s.tag}>{t.fix.at}s</Text>
            ) : (
              <ChevronDown size={19} color={muted} />
            )}
          </Pressable>
          <View style={s.row}>
            <View style={s.avatar}>
              <Text style={[s.label, { color: "#894527" }]}>AR</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.small}>Trusted contact</Text>
              <Text style={s.label}>{t.contact}</Text>
            </View>
            <View style={s.row}>
              <ShieldCheck size={18} color="#16765e" />
              <Text style={[s.small, { color: "#16765e" }]}>Demo only</Text>
            </View>
          </View>
          {!!t.error && <Text style={s.error}>{t.error}</Text>}
          {t.active ? (
            <View style={{ gap: 12 }}>
              {!t.finished && (
                <Button onPress={t.help} color={rose} disabled={t.busy}>
                  <PhoneCall size={20} color="white" />
                  <Text style={s.cta}>Get help</Text>
                </Button>
              )}
              <View style={s.between}>
                {!t.finished && (
                  <Pressable
                    accessibilityRole="button"
                    style={s.tap}
                    onPress={() => t.pause(!t.paused)}
                  >
                    {t.paused ? <Play {...icon} /> : <Pause {...icon} />}
                    <Text style={s.tag}>{t.paused ? "Resume" : "Pause"}</Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={t.busy}
                  style={s.tap}
                  onPress={end}
                >
                  <Text style={s.label}>
                    {t.finished ? "Back to setup" : "End trip"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: t.consent }}
                onPress={() => t.allow(!t.consent)}
                style={s.row}
              >
                <View
                  style={[
                    s.check,
                    t.consent && {
                      backgroundColor: violet,
                      borderColor: violet,
                    },
                  ]}
                >
                  {t.consent && <Check color="white" size={16} />}
                </View>
                <Text style={[s.body, { flex: 1, fontSize: 13 }]}>
                  Allow simulated check-ins for this trip
                </Text>
              </Pressable>
              <Button
                disabled={t.busy}
                onPress={() => (t.consent ? t.start() : ask(true))}
              >
                <Navigation size={19} color="white" />
                <Text style={s.cta}>Start trip</Text>
              </Button>
            </>
          )}
          <View style={{ ...s.row, justifyContent: "center", gap: 6 }}>
            <LockKeyhole size={13} color={muted} />
            <Text style={s.small}>No live tracking or real alerts</Text>
          </View>
        </ScrollView>
      </View>
      {picker && (
        <Overlay close={() => pick(false)}>
          <View style={s.between}>
            <Text style={s.heading}>Replay scenario</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => pick(false)}
              hitSlop={10}
            >
              <X color={ink} />
            </Pressable>
          </View>
          {scenarios.map((key) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: key === t.scenario }}
              key={key}
              style={[
                s.option,
                key === t.scenario && { backgroundColor: soft },
              ]}
              onPress={() => {
                t.choose(key);
                pick(false);
              }}
            >
              <View style={s.between}>
                <Text style={s.label}>{labels[key]}</Text>
                {key === t.scenario && <CircleCheck {...icon} />}
              </View>
              <Text style={s.body}>{details[key]}</Text>
            </Pressable>
          ))}
        </Overlay>
      )}
      {(review || info) && (
        <Overlay
          close={() => {
            ask(false);
            explain(false);
          }}
        >
          <ShieldCheck size={38} color={violet} />
          <Text style={s.heading}>
            {review ? "Allow check-ins?" : "About this demo"}
          </Text>
          <Text style={s.body}>
            Kavach replays a fictional commute. If you stray from the route,
            you’ll have 30 seconds to respond before a simulated alert to{" "}
            {t.contact}. No location is collected and no messages are sent.
          </Text>
          <Text style={s.body}>
            Keep this app open. You can end the trip at any time. This demo
            cannot call for emergency help.
          </Text>
          {review && (
            <Button
              onPress={() => {
                t.allow(true);
                ask(false);
              }}
            >
              <Text style={s.cta}>Allow for this trip</Text>
            </Button>
          )}
          <Pressable
            accessibilityRole="button"
            style={s.tap}
            onPress={() => {
              ask(false);
              explain(false);
            }}
          >
            <Text style={s.label}>{review ? "Cancel" : "Close"}</Text>
          </Pressable>
        </Overlay>
      )}
      {t.incident && (
        <Overlay close={() => {}}>
          <Text style={s.eyebrow}>DEMO CHECK-IN</Text>
          <Text accessibilityRole="header" style={s.title}>
            {t.pending
              ? "Are you okay?"
              : published
                ? "Alert simulated"
                : "Alert unconfirmed"}
          </Text>
          {t.pending ? (
            <>
              <Text style={s.body}>
                You’re off the usual route. A mock alert to {t.contact} will
                trigger in
              </Text>
              <Text style={s.timer}>{t.seconds}s</Text>
              {!!t.error && <Text style={s.error}>{t.error}</Text>}
              <Button disabled={t.busy} onPress={t.safe}>
                <Text style={s.cta}>I'm safe</Text>
              </Button>
              <Button disabled={t.busy} color={rose} onPress={t.help}>
                <Text style={s.cta}>Get help</Text>
              </Button>
              <Pressable
                accessibilityRole="button"
                style={s.tap}
                disabled={t.busy}
                onPress={end}
              >
                <Text style={s.label}>End trip</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={s.body}>
                This was a simulation. No message was sent to {t.contact} or
                emergency services.
              </Text>
              <Button onPress={t.active ? end : t.dismiss}>
                <Text style={s.cta}>{t.active ? "End trip" : "Close"}</Text>
              </Button>
            </>
          )}
        </Overlay>
      )}
    </SafeAreaView>
  );
}
export default function App() {
  const [ready, err] = useFonts({
    Manrope_500Medium,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  return (
    <SafeAreaProvider>
      {ready || err ? (
        <Home />
      ) : (
        <ActivityIndicator style={{ flex: 1 }} color={violet} />
      )}
    </SafeAreaProvider>
  );
}
const row = { flexDirection: "row", alignItems: "center", gap: 10 } as const;
const s = S.create({
  root: { flex: 1, backgroundColor: "#ecebe6" },
  row,
  between: { ...row, justifyContent: "space-between" },
  header: {
    ...row,
    justifyContent: "space-between",
    paddingHorizontal: 21,
    paddingVertical: 13,
    backgroundColor: "white",
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: violet,
    justifyContent: "center",
    alignItems: "center",
  },
  brand: { fontFamily: bold, fontSize: 23, letterSpacing: -1, color: ink },
  demo: {
    ...row,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 22,
    gap: 6,
    backgroundColor: soft,
  },
  tag: { fontSize: 13, fontFamily: semi, color: violet },
  sheet: {
    backgroundColor: "white",
    marginTop: -20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    flex: 1,
  },
  locate: {
    position: "absolute",
    right: 18,
    borderRadius: 26,
    width: 44,
    height: 44,
    backgroundColor: "white",
    elevation: 4,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 3px 10px #23203b20",
  },
  title: { fontFamily: bold, color: ink, fontSize: 29, letterSpacing: -1 },
  eyebrow: {
    fontFamily: bold,
    color: violet,
    fontSize: 12,
    letterSpacing: 1.7,
  },
  heading: { fontSize: 22, fontFamily: bold, color: ink },
  small: { fontSize: 12, fontFamily: medium, color: muted },
  body: { fontSize: 14, lineHeight: 21, fontFamily: medium, color: muted },
  label: { fontSize: 15, fontFamily: semi, color: ink },
  route: {
    ...row,
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#e3e1f1",
    borderRadius: 14,
    padding: 15,
    backgroundColor: "#faf9ff",
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffe0c8",
    height: 44,
    width: 44,
    borderRadius: 24,
  },
  check: {
    height: 21,
    width: 21,
    borderRadius: 6,
    borderWidth: 1.6,
    borderColor: "#aba9be",
    alignItems: "center",
    justifyContent: "center",
  },
  button: { ...row, justifyContent: "center", borderRadius: 17, minHeight: 56 },
  cta: { fontFamily: bold, color: "white", fontSize: 17 },
  tap: { ...row, minHeight: 44, justifyContent: "center" },
  dim: {
    flex: 1,
    backgroundColor: "#13102688",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  dialog: {
    width: "100%",
    maxWidth: 410,
    backgroundColor: "white",
    borderRadius: 25,
    flexGrow: 0,
  },
  option: { borderRadius: 14, padding: 12, gap: 5 },
  timer: { fontSize: 52, color: violet, fontFamily: bold, textAlign: "center" },
  error: { fontFamily: semi, color: rose },
});
