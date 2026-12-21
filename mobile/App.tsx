import { useBackgroundMonitoring } from "./src/backgroundMonitoring";
import { Phone } from "./src/Phone";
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
  Platform,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  useFonts,
  Manrope_500Medium,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Check from "lucide-react-native/icons/check";
import Crosshair from "lucide-react-native/icons/crosshair";
import Route from "lucide-react-native/icons/route";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Play from "lucide-react-native/icons/play";
import Pause from "lucide-react-native/icons/pause";
import PhoneCall from "lucide-react-native/icons/phone-call";
import Car from "lucide-react-native/icons/car";
import Navigation from "lucide-react-native/icons/navigation";
import MapPin from "lucide-react-native/icons/map-pin";
import Radio from "lucide-react-native/icons/radio";
import CircleCheck from "lucide-react-native/icons/circle-check";
import WifiOff from "lucide-react-native/icons/wifi-off";
import LockKeyhole from "lucide-react-native/icons/lock-keyhole";
import X from "lucide-react-native/icons/x";
import { Modes, MotionTime, Pulse, Civic } from "./src/Views";
import { motions } from "./src/motion";
import { backend, cloud, signIn } from "./src/api";
import { Linking, TextInput } from "react-native";
import { City, violet } from "./src/City";
import { distance, route, scenarios, Scenario } from "./src/route";
import { useTrip } from "./src/useTrip";
import {
  ContactRow,
  GharCheckIn,
  GharHeader,
  GharHome,
  GharTrip,
  ghar,
  type Radius,
} from "./src/Ghar";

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
  const [device, enable] = useState(false);
  const monitoring = useBackgroundMonitoring();
  const { width, height } = useWindowDimensions();
  const wide = width >= 810 && Platform.OS !== "web";
  const android = Platform.OS === "android";
  const [radius, changeRadius] = useState<Radius>(2);
  const [menu, showMenu] = useState(false);
  const [contacts, showContacts] = useState(false);
  const [picker, pick] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [review, ask] = useState(false);
  const [info, explain] = useState(false);
  const [signed, auth] = useState(false);
  const [user, name] = useState(""),
    [password, pass] = useState(""),
    [failed, fail] = useState(false);
  const civic = t.mode === "Civic";
  const endLabel = t.motion ? "End session" : "End trip";
  const scene = t.motion ? t.sample : labels[t.scenario];
  const gharRoute = (android || Platform.OS === "web") && !t.motion && !civic;
  const desktopHome = Platform.OS === "web" && !t.active && width >= 900;
  const trafficKm =
    t.scenario === "Traffic" && t.fix.point[1] > route[4][1]
      ? distance(t.fix.point, route.slice(3, 6)) / 1000
      : null;
  const published = t.incident?.state === "PUBLISHED";
  const title = t.active
    ? t.finished
      ? "Replay complete"
      : t.paused
        ? t.interrupted.current
          ? "Monitoring interrupted"
          : "Replay paused"
        : t.status
    : t.motion
      ? "Motion check"
      : "Evening commute";
  const end = () => {
    setZoom(1);
    void t.stop();
  };
  if (device || monitoring.snapshot?.active)
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: android ? ghar.paper : "white" }}
      >
        <StatusBar style="dark" />
        {android ? (
          <GharHeader />
        ) : (
          <View style={s.header}>
            <Text style={s.brand}>Kavach</Text>
            <Text style={s.tag}>Phone sensors</Text>
          </View>
        )}
        <Phone
          motion={
            monitoring.snapshot?.active
              ? monitoring.snapshot.mode === "motion"
              : t.motion
          }
          back={() => enable(false)}
          monitoring={monitoring}
        />
      </SafeAreaView>
    );
  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: gharRoute ? ghar.paper : "#fff",
        ...(Platform.OS === "web" && !gharRoute ? s.webPanel : {}),
      }}
    >
      <StatusBar style="dark" />
      {gharRoute ? (
        <View
          style={[
            { flex: 1 },
            Platform.OS === "web" && s.webPanel,
            desktopHome && s.webHome,
          ]}
        >
          <GharHeader
            menu={() => showMenu(true)}
            mode={Platform.OS === "web" ? backend : undefined}
          />
          {t.active ? (
            <GharTrip
              point={t.fix.point}
              nextPoint={t.nextPoint}
              radius={radius}
              changeRadius={changeRadius}
              trafficKm={trafficKm}
              hasTraffic={t.scenario === "Traffic"}
              status={t.scenario === "Unknown" ? "Traffic unknown" : title}
              end={end}
              busy={t.busy}
              finished={t.finished}
              error={t.error}
            />
          ) : (
            <GharHome
              desktop={desktopHome}
              scenarioLabel={scene}
              start={() => (t.consent ? void t.start() : ask(true))}
              scenario={() => pick(true)}
              sahara={() => t.select("Sahara")}
              contacts={() => showContacts(true)}
              busy={t.busy}
              error={t.error}
            />
          )}
        </View>
      ) : (
        <>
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
              <Text style={s.tag}>{backend}</Text>
            </Pressable>
          </View>
          {!t.active && !t.incident && (
            <Modes mode={t.mode} select={t.select} />
          )}
          {Platform.OS === "android" &&
            !civic &&
            !t.active &&
            !t.busy &&
            !t.incident && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  t.allow(false);
                  enable(true);
                }}
                style={{
                  marginHorizontal: 16,
                  marginBottom: 10,
                  borderRadius: 14,
                  paddingVertical: 13,
                  alignItems: "center",
                  backgroundColor: ink,
                }}
              >
                <Text style={{ fontFamily: bold, color: "white" }}>
                  {t.motion ? "Use phone sensors" : "Use phone GPS"} →
                </Text>
              </Pressable>
            )}
          {civic ? (
            <Civic />
          ) : (
            <View style={[s.root, wide && { flexDirection: "row" }]}>
              <View
                style={{
                  flex: wide ? 1 : undefined,
                  height: wide
                    ? "100%"
                    : Platform.OS === "web"
                      ? Math.min(300, Math.max(150, height * 0.32))
                      : Math.max(150, height - (t.active ? 510 : 548)),
                  backgroundColor: "#ecebe6",
                }}
              >
                {t.motion ? (
                  <Pulse
                    samples={t.samples}
                    clock={t.clock}
                    running={t.playing}
                  />
                ) : (
                  <>
                    <City
                      point={t.fix.point}
                      nextPoint={t.nextPoint}
                      zoom={zoom}
                    />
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
                  </>
                )}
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
                    <Text style={s.eyebrow}>
                      {t.motion ? "SAHARA" : "SAFEROUTE"}
                    </Text>
                    <Text style={s.small}>
                      {t.motion ? "On device" : "Bengaluru"} · Replay
                    </Text>
                  </View>
                  <Text accessibilityLiveRegion="polite" style={s.title}>
                    {title}
                  </Text>
                  {t.motion ? (
                    <Text style={s.body}>
                      Replay only · Phone readings stay on device
                    </Text>
                  ) : (
                    <View style={s.row}>
                      <MapPin size={15} color={muted} />
                      <Text style={s.body}>Indiranagar</Text>
                      <ArrowRight size={16} color={muted} />
                      <Text style={s.body}>Home</Text>
                    </View>
                  )}
                </View>
                <Pressable
                  disabled={t.active}
                  accessibilityRole="button"
                  accessibilityLabel={"Scenario: " + scene}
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
                    <Text style={s.label}>{scene}</Text>
                  </View>
                  {t.active ? (
                    <Text style={s.tag}>
                      {t.motion ? <MotionTime clock={t.clock} /> : t.fix.at}s
                    </Text>
                  ) : (
                    <ChevronDown size={19} color={muted} />
                  )}
                </Pressable>
                <View style={s.row}>
                  <View style={s.avatar}>
                    <Text style={[s.label, { color: "#894527" }]}>
                      {backend === "Demo mode" ? "AR" : "KV"}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.small}>Trusted contact</Text>
                    <Text style={s.label}>{t.contact}</Text>
                  </View>
                  <View style={s.row}>
                    <ShieldCheck size={18} color="#16765e" />
                    <Text style={[s.small, { color: "#16765e" }]}>
                      {cloud ? "Test email" : "Demo only"}
                    </Text>
                  </View>
                </View>
                {!!t.error && (
                  <View>
                    <Text style={s.error}>{t.error}</Text>
                    <Pressable
                      style={s.tap}
                      onPress={() =>
                        void Linking.openURL("tel:").catch(() => {})
                      }
                    >
                      <Text style={s.tag}>Open phone dialler</Text>
                    </Pressable>
                  </View>
                )}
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
                          onPress={() => {
                            t.interrupted.current = false;
                            t.pause(!t.paused);
                          }}
                        >
                          {t.paused ? <Play {...icon} /> : <Pause {...icon} />}
                          <Text style={s.tag}>
                            {t.paused ? "Resume" : "Pause"}
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        disabled={t.busy}
                        style={s.tap}
                        onPress={end}
                      >
                        <Text style={s.label}>
                          {t.finished ? "Back to setup" : endLabel}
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
                        {cloud
                          ? "Allow real test emails to the team inbox"
                          : t.motion
                            ? "Allow motion replay and sensor indicator"
                            : "Allow simulated check-ins for this trip"}
                      </Text>
                    </Pressable>
                    <Button
                      disabled={t.busy}
                      onPress={() => (t.consent ? t.start() : ask(true))}
                    >
                      <Navigation size={19} color="white" />
                      <Text style={s.cta}>
                        {t.motion ? "Start motion check" : "Start trip"}
                      </Text>
                    </Button>
                  </>
                )}
                <View style={{ ...s.row, justifyContent: "center", gap: 6 }}>
                  <LockKeyhole size={13} color={muted} />
                  <Text style={s.small}>
                    {cloud
                      ? "AWS test · sends real email"
                      : "No live tracking or real alerts"}
                  </Text>
                </View>
              </ScrollView>
            </View>
          )}
        </>
      )}
      {menu && (
        <Overlay close={() => showMenu(false)}>
          <Text style={s.heading}>Kavach</Text>
          {t.active ? (
            <>
              {!t.finished && (
                <Button
                  onPress={() => {
                    showMenu(false);
                    void t.help();
                  }}
                  color={rose}
                  disabled={t.busy}
                >
                  <Text style={s.cta}>Get help</Text>
                </Button>
              )}
              {!t.finished && (
                <Button
                  onPress={() => {
                    t.interrupted.current = false;
                    t.pause(!t.paused);
                    showMenu(false);
                  }}
                  color={ghar.green}
                >
                  <Text style={s.cta}>
                    {t.paused ? "Resume trip" : "Pause trip"}
                  </Text>
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                onPress={() => {
                  showMenu(false);
                  t.allow(false);
                  enable(true);
                }}
                color={ghar.green}
              >
                <Text style={s.cta}>Use phone GPS</Text>
              </Button>
              <Button
                onPress={() => {
                  showMenu(false);
                  t.select("Civic");
                }}
                color={ghar.green}
              >
                <Text style={s.cta}>Civic</Text>
              </Button>
              <Pressable
                accessibilityRole="button"
                style={s.tap}
                onPress={() => {
                  showMenu(false);
                  explain(true);
                }}
              >
                <Text style={s.label}>About this demo</Text>
              </Pressable>
            </>
          )}
          <Pressable
            accessibilityRole="button"
            style={s.tap}
            onPress={() => showMenu(false)}
          >
            <Text style={s.label}>Close</Text>
          </Pressable>
        </Overlay>
      )}
      {contacts && (
        <Overlay close={() => showContacts(false)}>
          <Text style={s.heading}>Trusted contact</Text>
          <ContactRow name={t.contact} />
          <Text style={s.body}>
            {cloud
              ? "Test alerts are sent to the team inbox."
              : "No messages are sent during the commute replay."}
          </Text>
          <Button onPress={() => showContacts(false)} color={ghar.green}>
            <Text style={s.cta}>Close</Text>
          </Button>
        </Overlay>
      )}
      {cloud && !signed && (
        <Overlay close={() => {}}>
          <Text style={s.heading}>Kavach · AWS test</Text>
          <Text style={s.body}>
            Sign in with the Cognito demo account. Test alerts send real email
            to the configured team inbox.
          </Text>
          <TextInput
            style={s.option}
            autoCapitalize="none"
            placeholder="Username"
            value={user}
            onChangeText={name}
          />
          <TextInput
            style={s.option}
            secureTextEntry
            placeholder="Password"
            value={password}
            onChangeText={pass}
          />
          {failed && (
            <Text style={s.error}>
              Sign-in failed. Check the demo credentials.
            </Text>
          )}
          <Button
            onPress={() =>
              void signIn(user, password)
                .then(() => auth(true))
                .catch(() => fail(true))
                .finally(() => pass(""))
            }
          >
            <Text style={s.cta}>Sign in</Text>
          </Button>
        </Overlay>
      )}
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
          {t.motion
            ? motions.map((m) => (
                <Pressable
                  accessibilityRole="button"
                  key={m}
                  style={[
                    s.option,
                    m === t.sample && { backgroundColor: soft },
                  ]}
                  onPress={() => {
                    t.setSample(m);
                    pick(false);
                  }}
                >
                  <Text style={s.label}>{m}</Text>
                </Pressable>
              ))
            : scenarios.map((key) => (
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
            {civic
              ? "Civic only shows fictional weekly groups."
              : t.motion
                ? "Sahara replays fictional motion. With consent, Android shows your phone’s acceleration while the replay runs. It cannot detect real falls."
                : "SafeRoute replays a fictional commute. No location is collected."}
            {!civic &&
              (cloud
                ? " Test alerts send real email to the configured team inbox."
                : " Check-ins time out after 30 seconds. No messages are sent.")}
          </Text>
          <Text style={s.body}>
            Keep this app open. You can end the trip at any time. This demo
            cannot call for emergency help.
          </Text>
          {review && (
            <Button
              color={gharRoute ? ghar.green : violet}
              onPress={() => {
                t.allow(true);
                ask(false);
                if (gharRoute) void t.start(true);
              }}
            >
              <Text style={s.cta}>
                {t.motion ? "Allow for this session" : "Allow for this trip"}
              </Text>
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
      {gharRoute && t.pending && (
        <Modal animationType="fade" onRequestClose={() => {}}>
          <SafeAreaView
            style={[
              { flex: 1, backgroundColor: ghar.paper },
              Platform.OS === "web" && s.webPanel,
            ]}
          >
            <StatusBar style="dark" />
            <GharHeader />
            <GharCheckIn
              seconds={t.error ? null : t.seconds}
              detail={
                cloud
                  ? `You’re off route. A test email will go to ${t.contact}.`
                  : "You’ve been off route for a minute."
              }
              safe={() => void t.safe()}
              stop={end}
              help={() => void t.help()}
              busy={t.busy}
              error={t.error}
              retry={t.retry}
            />
          </SafeAreaView>
        </Modal>
      )}
      {t.incident && !(gharRoute && t.pending) && (
        <Overlay close={() => {}}>
          <Text style={s.eyebrow}>
            {cloud && t.pending
              ? "AWS TEST · REMOTE TIMER ARMED"
              : "DEMO CHECK-IN"}
          </Text>
          <Text accessibilityRole="header" style={s.title}>
            {t.pending
              ? "Are you okay?"
              : published
                ? cloud
                  ? "Email accepted by SNS"
                  : "Alert simulated"
                : "Alert unconfirmed"}
          </Text>
          {t.pending ? (
            <>
              <Text style={s.body}>
                {t.motion
                  ? "Possible fall in the replay."
                  : "You’re off the usual route."}{" "}
                {cloud ? "Test email" : "Simulated alert"} to {t.contact} in
              </Text>
              <Text style={s.timer}>{t.error ? "—" : t.seconds + "s"}</Text>
              {t.retry && <Text style={s.error}>Retrying cancellation…</Text>}
              {!!t.error && (
                <View>
                  <Text style={s.error}>{t.error}</Text>
                  <Pressable
                    style={s.tap}
                    onPress={() => void Linking.openURL("tel:").catch(() => {})}
                  >
                    <Text style={s.tag}>Open phone dialler</Text>
                  </Pressable>
                </View>
              )}
              <Button disabled={t.busy} onPress={t.safe}>
                <Text style={s.cta}>I'm safe</Text>
              </Button>
              <Button
                disabled={t.busy || t.retry}
                color={rose}
                onPress={t.help}
              >
                <Text style={s.cta}>Get help</Text>
              </Button>
              <Pressable
                accessibilityRole="button"
                style={s.tap}
                disabled={t.busy}
                onPress={end}
              >
                <Text style={s.label}>{endLabel}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={s.body}>
                {cloud
                  ? published
                    ? "Receipt is unconfirmed. The test email cannot be recalled."
                    : t.incident.state === "FAILED"
                      ? "Alert not armed. Check the service."
                      : "Delivery is uncertain. Check the test inbox."
                  : "This was a simulation. No messages were sent."}{" "}
                No emergency service was contacted.
              </Text>
              {t.error ? <Text style={s.error}>{t.error}</Text> : null}
              <Button onPress={t.active ? end : t.dismiss}>
                <Text style={s.cta}>{t.active ? endLabel : "Close"}</Text>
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
  webPanel: { width: "100%", maxWidth: 720, alignSelf: "center" },
  webHome: { maxWidth: 1160, paddingVertical: 16, paddingHorizontal: 18 },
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
