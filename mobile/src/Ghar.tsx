import { ReactNode } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import CarFront from "lucide-react-native/icons/car-front";
import Check from "lucide-react-native/icons/check";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import House from "lucide-react-native/icons/house";
import MapPin from "lucide-react-native/icons/map-pin";
import Menu from "lucide-react-native/icons/menu";
import Play from "lucide-react-native/icons/play";
import Route from "lucide-react-native/icons/route";
import Shield from "lucide-react-native/icons/shield";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Square from "lucide-react-native/icons/square";
import UsersRound from "lucide-react-native/icons/users-round";
import Svg, { Circle } from "react-native-svg";
import { City } from "./City";
import type { Point } from "./route";

export const ghar = {
  paper: "#fcf0df",
  ink: "#43182d",
  green: "#104c45",
  orange: "#bd4b13",
  muted: "#705650",
  sand: "#f5e4cb",
};
export type Radius = 1 | 2 | 5;

export function GharHeader({
  menu,
  mode,
}: {
  menu?: () => void;
  mode?: string;
}) {
  return (
    <View style={s.header}>
      <View style={s.row}>
        <ShieldCheck color={ghar.orange} strokeWidth={2.8} size={29} />
        <Text style={s.brand}>Kavach</Text>
      </View>
      {menu && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Menu"
          hitSlop={8}
          onPress={menu}
          style={[s.menu, s.row]}
        >
          {mode && <Text style={s.mode}>{mode}</Text>}
          <Menu color={ghar.ink} size={24} />
        </Pressable>
      )}
    </View>
  );
}

export function GharButton({
  children,
  press,
  disabled,
  outline,
}: {
  children: ReactNode;
  press: () => void;
  disabled?: boolean;
  outline?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={press}
      style={({ pressed }) => [
        s.button,
        outline && s.outline,
        (disabled || pressed) && { opacity: 0.62 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function GharHome({
  desktop,
  start,
  scenario,
  sahara,
  contacts,
  busy,
  scenarioLabel,
  error,
}: {
  desktop: boolean;
  start: () => void;
  scenario: () => void;
  sahara: () => void;
  contacts: () => void;
  busy: boolean;
  scenarioLabel: string;
  error: string;
}) {
  const { width, height } = useWindowDimensions();
  const web = Platform.OS === "web";
  const artWidth = Math.min(582, width * 0.47, Math.max(340, height - 185));
  const artwork = (
    <Image
      accessible={false}
      source={require("../assets/ghar-home.png")}
      style={[
        s.art,
        desktop
          ? { width: artWidth, height: artWidth * (822 / 900) }
          : web
            ? {
                height: Math.min(
                  440,
                  (width - 34) * (822 / 900),
                  Math.max(135, height - 415),
                ),
              }
            : { flexGrow: 1, height: Math.min(346, height * 0.38) },
      ]}
      resizeMode={web ? "contain" : "cover"}
      fadeDuration={0}
    />
  );
  const controls = (
    <>
      <Text
        accessibilityRole="header"
        style={[s.title, desktop && s.desktopTitle]}
      >
        Good evening,{"\n"}Ananya
      </Text>
      {!desktop && artwork}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Scenario: " + scenarioLabel}
        onPress={scenario}
        style={s.routeCard}
      >
        <Route color={ghar.orange} size={25} />
        <View style={{ flex: 1 }}>
          <Text style={s.cardTitle}>Heading home</Text>
          <Text style={s.body}>Indiranagar to Domlur</Text>
          {web && <Text style={s.scenario}>{scenarioLabel}</Text>}
        </View>
        <ChevronRight color={ghar.ink} size={18} />
      </Pressable>
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <GharButton press={start} disabled={busy}>
        <Play color={ghar.paper} fill={ghar.paper} size={19} />
        <Text style={s.cta}>Start trip</Text>
      </GharButton>
    </>
  );
  return (
    <>
      <ScrollView
        contentContainerStyle={[
          s.content,
          { flexGrow: 1 },
          web && { justifyContent: "center" },
          desktop && s.desktopContent,
        ]}
        style={{ flex: 1 }}
      >
        {desktop ? (
          <>
            <View style={s.desktopControls}>{controls}</View>
            {artwork}
          </>
        ) : (
          controls
        )}
      </ScrollView>
      <View style={s.tabs}>
        <View
          style={[s.tab, { backgroundColor: "#e7e5cb" }]}
          accessible
          accessibilityLabel="Home, selected"
        >
          <House size={21} color={ghar.green} />
          <Text style={[s.tabLabel, { color: ghar.green }]}>Home</Text>
        </View>
        <Pressable style={s.tab} accessibilityRole="button" onPress={sahara}>
          <Shield size={21} color={ghar.ink} />
          <Text style={s.tabLabel}>Sahara</Text>
        </Pressable>
        <Pressable style={s.tab} accessibilityRole="button" onPress={contacts}>
          <UsersRound size={21} color={ghar.ink} />
          <Text style={s.tabLabel}>Contacts</Text>
        </Pressable>
      </View>
    </>
  );
}

export function GharTrip({
  point,
  nextPoint,
  radius,
  changeRadius,
  trafficKm,
  hasTraffic,
  status,
  end,
  busy,
  finished,
  error,
}: {
  point: Point;
  nextPoint?: Point;
  radius: Radius;
  changeRadius: (radius: Radius) => void;
  trafficKm: number | null;
  hasTraffic: boolean;
  status: string;
  end: () => void;
  busy: boolean;
  finished: boolean;
  error: string;
}) {
  const { height } = useWindowDimensions();
  const within = trafficKm !== null && trafficKm <= radius;
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[s.content, { flexGrow: 1 }]}
    >
      <Text accessibilityRole="header" style={s.title}>
        Heading home
      </Text>
      <View style={[s.map, { minHeight: Math.min(410, height * 0.49) }]}>
        <City
          point={point}
          nextPoint={nextPoint}
          zoom={1}
          appearance="ghar"
          radius={radius}
          congestion={within}
        />
      </View>
      <View style={[s.traffic, !within && { backgroundColor: "#e8e9d3" }]}>
        <CarFront size={24} color={within ? ghar.orange : ghar.green} />
        <Text accessibilityLiveRegion="polite" style={[s.body, s.trafficLabel]}>
          {within
            ? `Heavy traffic ${Math.max(0.1, trafficKm).toFixed(1)} km ahead`
            : status === "Traffic unknown" || status === "Weak GPS"
              ? "Traffic unavailable"
              : `No congestion ahead within ${radius} km`}
        </Text>
      </View>
      <View
        style={[s.row, { justifyContent: "space-between", flexWrap: "wrap" }]}
      >
        <Text style={s.body}>Alert radius</Text>
        <View style={s.segments}>
          {([1, 2, 5] as const).map((km) => (
            <Pressable
              key={km}
              accessibilityRole="radio"
              accessibilityState={{ checked: radius === km }}
              onPress={() => changeRadius(km)}
              style={[
                s.segment,
                radius === km && { backgroundColor: ghar.green },
              ]}
            >
              <Text
                style={[s.segmentLabel, radius === km && { color: ghar.paper }]}
              >
                {km} km
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text style={s.caption} accessibilityLiveRegion="polite">
        Route replay · {finished ? "Trip complete" : status}
        {hasTraffic && !within && trafficKm !== null
          ? " · Congestion outside alert radius"
          : ""}
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <GharButton press={end} disabled={busy}>
        <Square fill={ghar.paper} color={ghar.paper} size={16} />
        <Text style={s.cta}>{finished ? "Back to home" : "End trip"}</Text>
      </GharButton>
    </ScrollView>
  );
}

export function GharCheckIn({
  seconds,
  detail,
  safe,
  stop,
  busy,
  error,
  retry,
  help,
}: {
  seconds: number | null;
  detail: string;
  safe: () => void;
  stop: () => void;
  busy: boolean;
  error: string;
  retry?: boolean;
  help?: () => void;
}) {
  const { height } = useWindowDimensions();
  const progress = Math.max(0, Math.min(1, (seconds ?? 0) / 30));
  const circumference = 2 * Math.PI * 76;
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[s.content, s.checkContent]}
    >
      <Image
        accessible={false}
        source={require("../assets/ghar-checkin.png")}
        style={[s.art, { height: Math.min(232, height * 0.27) }]}
        resizeMode="cover"
        fadeDuration={0}
      />
      <Text
        accessibilityRole="header"
        style={[s.title, { textAlign: "center" }]}
      >
        {seconds === 0 ? "Check-in expired" : "Are you okay?"}
      </Text>
      <Text style={[s.body, { textAlign: "center" }]}>{detail}</Text>
      <View
        style={s.ring}
        accessible
        accessibilityLabel={
          seconds === null ? "Countdown unavailable" : `${seconds} seconds left`
        }
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 170 170"
          style={StyleSheet.absoluteFill}
        >
          <Circle
            cx={85}
            cy={85}
            r={76}
            stroke="#ecd8b8"
            strokeWidth={9}
            fill="none"
          />
          {progress > 0 && (
            <Circle
              cx={85}
              cy={85}
              r={76}
              stroke="#cf5917"
              strokeWidth={9}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
              rotation={-90}
              originX={85}
              originY={85}
            />
          )}
        </Svg>
        <Text style={s.count}>
          {seconds === null ? "—" : `0:${String(seconds).padStart(2, "0")}`}
        </Text>
      </View>
      {!!retry && <Text style={s.caption}>Retrying cancellation…</Text>}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <View style={{ gap: 9, marginTop: "auto" }}>
        <GharButton press={safe} disabled={busy}>
          <Check color={ghar.paper} size={24} />
          <Text style={s.cta}>I’m safe</Text>
        </GharButton>
        <GharButton press={stop} disabled={busy} outline>
          <Text style={s.secondary}>Stop monitoring</Text>
        </GharButton>
        {help && (
          <Pressable
            accessibilityRole="button"
            disabled={busy || retry}
            onPress={help}
            style={s.help}
          >
            <Text style={s.secondary}>Get help</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

export function ContactRow({ name }: { name: string }) {
  return (
    <View style={s.routeCard}>
      <MapPin size={19} color={ghar.orange} />
      <Text style={s.body}>{name}</Text>
    </View>
  );
}

const row = { flexDirection: "row", alignItems: "center", gap: 8 } as const;
const serif = {
  fontFamily: "serif",
  fontWeight: "700",
  color: ghar.ink,
} as const;
const s = StyleSheet.create({
  row,
  mode: {
    fontFamily: "Manrope_700Bold",
    color: ghar.green,
    fontSize: 13,
    backgroundColor: "#e7e5cb",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginRight: 8,
  },
  desktopContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 42,
  },
  desktopControls: { flex: 1, maxWidth: 435, gap: 20 },
  desktopTitle: {
    fontSize: 54,
    lineHeight: 58,
    letterSpacing: -1.6,
    marginBottom: 12,
  },
  scenario: {
    color: ghar.green,
    fontFamily: "Manrope_700Bold",
    fontSize: 13,
    marginTop: 4,
  },
  header: {
    ...row,
    justifyContent: "space-between",
    paddingHorizontal: 19,
    minHeight: 53,
  },
  menu: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { ...serif, fontSize: 26 },
  content: { paddingHorizontal: 17, paddingTop: 7, paddingBottom: 14, gap: 11 },
  title: {
    ...serif,
    fontSize: 37,
    lineHeight: 40,
    letterSpacing: -1.15,
    marginHorizontal: 3,
  },
  art: { width: "100%", borderRadius: 12 },
  routeCard: {
    ...row,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 13,
    backgroundColor: ghar.sand,
    borderRadius: 13,
  },
  cardTitle: { ...serif, fontSize: 25, letterSpacing: -0.6 },
  body: { color: ghar.ink, fontFamily: "Manrope_500Medium", fontSize: 15 },
  button: {
    ...row,
    justifyContent: "center",
    minHeight: 51,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: ghar.green,
  },
  outline: {
    backgroundColor: "transparent",
    borderColor: ghar.ink,
    borderWidth: 1,
  },
  cta: { color: ghar.paper, fontSize: 19, fontFamily: "Manrope_800ExtraBold" },
  secondary: {
    color: ghar.ink,
    fontSize: 15,
    fontFamily: "Manrope_800ExtraBold",
  },
  help: { alignItems: "center", minHeight: 42, justifyContent: "center" },
  tabs: {
    ...row,
    justifyContent: "space-around",
    borderTopColor: "#ebddc5",
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  tab: {
    flex: 1,
    minHeight: 49,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabLabel: { color: ghar.ink, fontSize: 12, fontFamily: "Manrope_700Bold" },
  map: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 13,
    backgroundColor: ghar.sand,
  },
  traffic: {
    ...row,
    borderRadius: 12,
    backgroundColor: "#fcdaba",
    minHeight: 50,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  trafficLabel: { flex: 1, fontFamily: "Manrope_800ExtraBold" },
  segments: {
    ...row,
    gap: 0,
    borderRadius: 16,
    borderColor: "#cdbba7",
    borderWidth: 1,
    overflow: "hidden",
  },
  segment: {
    minWidth: 59,
    minHeight: 42,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 14,
  },
  segmentLabel: {
    color: ghar.ink,
    fontFamily: "Manrope_700Bold",
    fontSize: 14,
  },
  caption: { color: ghar.muted, fontFamily: "Manrope_700Bold", fontSize: 12 },
  error: { color: "#9f2d26", fontFamily: "Manrope_700Bold" },
  checkContent: { flexGrow: 1, gap: 10 },
  ring: {
    width: 166,
    height: 166,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 4,
  },
  count: { ...serif, fontSize: 53, fontVariant: ["tabular-nums"] },
});
