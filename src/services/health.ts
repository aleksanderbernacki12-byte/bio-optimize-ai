import { Platform } from "react-native";
import { supabase } from "./supabase/client";

export type HealthSnapshot = {
  hrv: number | null;
  resting_heart_rate: number | null;
  sleep_hours: number | null;
  steps: number | null;
  active_calories: number | null;
};

// ── iOS: react-native-health (HealthKit) ─────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let HK: any = null;

if (Platform.OS === "ios") {
  try {
    HK = require("react-native-health").default;
  } catch {
    // Native module not linked (Expo Go)
  }
}

// ── Android: react-native-health-connect (Health Connect) ────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let HC: any = null;

if (Platform.OS === "android") {
  try {
    HC = require("react-native-health-connect");
  } catch {
    // Native module not linked (Expo Go)
  }
}

export const healthAvailable =
  (Platform.OS === "ios" && HK !== null) ||
  (Platform.OS === "android" && HC !== null);

// ── iOS helpers ───────────────────────────────────────────────────────────────

const IOS_READ_PERMISSIONS = [
  "HeartRateVariability",
  "RestingHeartRate",
  "StepCount",
  "ActiveEnergyBurned",
  "SleepAnalysis",
];

// HKHealthStore.isHealthDataAvailable() — false on every iPad. Guard with its
// own timeout so a hung native callback can't block bootstrap.
function isHealthKitAvailable(): Promise<boolean> {
  if (!HK?.isAvailable) return Promise.resolve(false);
  const started = Date.now();
  return new Promise((resolve) => {
    const finish = (result: boolean) => {
      console.log(`[boot] healthkit available=${result} in ${Date.now() - started}ms`);
      resolve(result);
    };
    const timer = setTimeout(() => finish(false), 3_000);
    HK.isAvailable((err: string | null, available: boolean) => {
      clearTimeout(timer);
      finish(!err && available);
    });
  });
}

function initHealthKit(): Promise<boolean> {
  console.log("[boot] healthkit initHealthKit called");
  return new Promise((resolve) => {
    HK.initHealthKit(
      { permissions: { read: IOS_READ_PERMISSIONS, write: [] } },
      (err: string | null) => resolve(!err)
    );
  });
}

function promisify<T>(
  method: (opts: object, cb: (err: string | null, result: T) => void) => void,
  opts: object
): Promise<T | null> {
  return new Promise((resolve) =>
    method(opts, (err, result) => resolve(err ? null : result))
  );
}

async function fetchTodayHealthIOS(): Promise<HealthSnapshot | null> {
  if (!HK) return null;

  try {
    // Skip entirely on devices without HealthKit (all iPads) — never touch
    // initHealthKit there, since the native call can hang in compatibility mode.
    const hkAvailable = await isHealthKitAvailable();
    if (!hkAvailable) return null;

    const ok = await initHealthKit();
    if (!ok) return null;

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    // Sleep can span midnight — look back from 20:00 yesterday
    const sleepStart = new Date(now);
    sleepStart.setDate(sleepStart.getDate() - 1);
    sleepStart.setHours(20, 0, 0, 0);

    const dayRange = {
      startDate: startOfDay.toISOString(),
      endDate: now.toISOString(),
    };
    const sleepRange = {
      startDate: sleepStart.toISOString(),
      endDate: now.toISOString(),
    };

    const [hrvSamples, restingHR, stepData, calorieSamples, sleepSamples] =
      await Promise.all([
        promisify<Array<{ value: number }>>(
          HK.getHeartRateVariabilitySamples.bind(HK),
          { ...dayRange, ascending: false, limit: 20 }
        ),
        promisify<{ value: number }>(
          HK.getRestingHeartRate.bind(HK),
          dayRange
        ),
        promisify<{ value: number }>(HK.getStepCount.bind(HK), dayRange),
        promisify<Array<{ value: number }>>(
          HK.getActiveEnergyBurned.bind(HK),
          dayRange
        ),
        promisify<Array<{ value: string; startDate: string; endDate: string }>>(
          HK.getSleepSamples.bind(HK),
          sleepRange
        ),
      ]);

    const hrv =
      hrvSamples && hrvSamples.length > 0
        ? Math.round(
            hrvSamples.reduce((s, r) => s + r.value, 0) / hrvSamples.length
          )
        : null;

    const resting_heart_rate = restingHR?.value
      ? Math.round(restingHR.value)
      : null;

    const steps = stepData?.value ? Math.round(stepData.value) : null;

    const active_calories =
      calorieSamples && calorieSamples.length > 0
        ? Math.round(calorieSamples.reduce((s, r) => s + r.value, 0))
        : null;

    let sleep_hours: number | null = null;
    if (sleepSamples && sleepSamples.length > 0) {
      const asleepMs = sleepSamples
        .filter((s) => ["ASLEEP", "CORE", "DEEP", "REM"].includes(s.value))
        .reduce((sum, s) => {
          return (
            sum +
            (new Date(s.endDate).getTime() - new Date(s.startDate).getTime())
          );
        }, 0);
      if (asleepMs > 0) {
        sleep_hours = Math.round((asleepMs / 3_600_000) * 10) / 10;
      }
    }

    return { hrv, resting_heart_rate, sleep_hours, steps, active_calories };
  } catch {
    return null;
  }
}

// ── Android helpers ───────────────────────────────────────────────────────────

// Health Connect sleep stage numbers for "actually asleep" states
const ASLEEP_STAGES = new Set([
  2, // SLEEPING (generic)
  4, // LIGHT
  5, // DEEP
  6, // REM
]);

async function fetchTodayHealthAndroid(): Promise<HealthSnapshot | null> {
  if (!HC) return null;

  try {
    const initialized = await HC.initialize();
    if (!initialized) return null;

    const granted = await HC.requestPermission([
      { accessType: "read", recordType: "HeartRateVariabilityRmssd" },
      { accessType: "read", recordType: "RestingHeartRate" },
      { accessType: "read", recordType: "Steps" },
      { accessType: "read", recordType: "ActiveCaloriesBurned" },
      { accessType: "read", recordType: "SleepSession" },
    ]);

    if (!granted.length) return null;

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);

    const sleepStart = new Date(now);
    sleepStart.setDate(sleepStart.getDate() - 1);
    sleepStart.setHours(20, 0, 0, 0);

    const dayRange = {
      operator: "between" as const,
      startTime: startOfDay.toISOString(),
      endTime: now.toISOString(),
    };
    const sleepRange = {
      operator: "between" as const,
      startTime: sleepStart.toISOString(),
      endTime: now.toISOString(),
    };

    const [hrvResult, rhResult, stepsResult, caloriesResult, sleepResult] =
      await Promise.all([
        HC.readRecords("HeartRateVariabilityRmssd", {
          timeRangeFilter: dayRange,
        }),
        HC.readRecords("RestingHeartRate", { timeRangeFilter: dayRange }),
        HC.readRecords("Steps", { timeRangeFilter: dayRange }),
        HC.readRecords("ActiveCaloriesBurned", { timeRangeFilter: dayRange }),
        HC.readRecords("SleepSession", { timeRangeFilter: sleepRange }),
      ]);

    const hrvRecords = hrvResult?.records ?? [];
    const hrv =
      hrvRecords.length > 0
        ? Math.round(
            hrvRecords.reduce(
              (s: number, r: { heartRateVariabilityMillis: number }) =>
                s + r.heartRateVariabilityMillis,
              0
            ) / hrvRecords.length
          )
        : null;

    const rhRecords = rhResult?.records ?? [];
    const resting_heart_rate =
      rhRecords.length > 0
        ? Math.round(rhRecords[rhRecords.length - 1].beatsPerMinute)
        : null;

    const stepsRecords = stepsResult?.records ?? [];
    const steps =
      stepsRecords.length > 0
        ? stepsRecords.reduce((s: number, r: { count: number }) => s + r.count, 0)
        : null;

    const calorieRecords = caloriesResult?.records ?? [];
    const active_calories =
      calorieRecords.length > 0
        ? Math.round(
            calorieRecords.reduce(
              (s: number, r: { energy: { value: number; unit: string } }) => {
                const { value, unit } = r.energy;
                const kcal =
                  unit === "kilocalories" ? value
                  : unit === "calories" ? value / 1000
                  : unit === "joules" ? value / 4184
                  : value / 4.184; // kilojoules
                return s + kcal;
              },
              0
            )
          )
        : null;

    const sleepRecords = sleepResult?.records ?? [];
    let sleep_hours: number | null = null;
    if (sleepRecords.length > 0) {
      let asleepMs = 0;
      for (const session of sleepRecords) {
        if (session.stages?.length > 0) {
          for (const stage of session.stages) {
            if (ASLEEP_STAGES.has(stage.stage)) {
              asleepMs +=
                new Date(stage.endTime).getTime() -
                new Date(stage.startTime).getTime();
            }
          }
        } else {
          // No stage breakdown — treat whole session as asleep
          asleepMs +=
            new Date(session.endTime).getTime() -
            new Date(session.startTime).getTime();
        }
      }
      if (asleepMs > 0) {
        sleep_hours = Math.round((asleepMs / 3_600_000) * 10) / 10;
      }
    }

    return { hrv, resting_heart_rate, sleep_hours, steps, active_calories };
  } catch {
    return null;
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchTodayHealth(): Promise<HealthSnapshot | null> {
  if (Platform.OS === "android") return fetchTodayHealthAndroid();
  return fetchTodayHealthIOS();
}

export async function autoSyncTodayHealth(userId: string): Promise<void> {
  if (!healthAvailable) return;

  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const { data: existing } = await supabase
      .from("activity_logs")
      .select("id")
      .eq("user_id", userId)
      .gte("recorded_at", todayStart.toISOString())
      .limit(1)
      .maybeSingle();

    if (existing) return;

    const snapshot = await fetchTodayHealth();
    if (!snapshot) return;

    const hasData = Object.values(snapshot).some((v) => v !== null);
    if (!hasData) return;

    await supabase.from("activity_logs").insert({
      user_id: userId,
      hrv: snapshot.hrv,
      resting_heart_rate: snapshot.resting_heart_rate,
      sleep_hours: snapshot.sleep_hours,
      steps: snapshot.steps,
      active_calories: snapshot.active_calories,
      recorded_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("[autoSyncTodayHealth]", err);
  }
}
