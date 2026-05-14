import * as Notifications from "expo-notifications";
import i18n from "../i18n";

const BLOOD_TEST_REMINDER_ID = "blood-test-reminder";
const ACTIVITY_REMINDER_ID = "activity-reminder";

const t = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(key, { ns: "translation", ...opts });

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function hasPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted";
}

export async function requestNotificationPermissions(): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "granted") return;
  await Notifications.requestPermissionsAsync();
}

export async function notifyAbnormalValues(
  abnormalLabels: string[]
): Promise<void> {
  if (!(await hasPermission())) return;

  const count = abnormalLabels.length;
  const preview = abnormalLabels.slice(0, 3).join(", ");
  const suffix = count > 3 ? t("notifyAbnormalSuffix", { count: count - 3 }) : "";

  await Notifications.scheduleNotificationAsync({
    content: {
      title: t("notifyAbnormalTitle", { count }),
      body: t("notifyAbnormalBody", { preview, suffix }),
      data: { screen: "Coaching" },
    },
    trigger: null,
  });
}

export async function scheduleBloodTestReminder(): Promise<void> {
  if (!(await hasPermission())) return;

  await Notifications.cancelScheduledNotificationAsync(BLOOD_TEST_REMINDER_ID).catch(() => {});

  const fireDate = new Date();
  fireDate.setDate(fireDate.getDate() + 90);

  await Notifications.scheduleNotificationAsync({
    identifier: BLOOD_TEST_REMINDER_ID,
    content: {
      title: t("notifyBloodTestTitle"),
      body: t("notifyBloodTestBody"),
      data: { screen: "Dashboard" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireDate,
    },
  });
}

export async function scheduleActivityReminder(): Promise<void> {
  if (!(await hasPermission())) return;

  await Notifications.cancelScheduledNotificationAsync(ACTIVITY_REMINDER_ID).catch(() => {});

  await Notifications.scheduleNotificationAsync({
    identifier: ACTIVITY_REMINDER_ID,
    content: {
      title: t("notifyActivityTitle"),
      body: t("notifyActivityBody"),
      data: { screen: "Activity" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 20,
      minute: 0,
    },
  });
}

export async function cancelActivityReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(ACTIVITY_REMINDER_ID).catch(() => {});
}

export async function isActivityReminderScheduled(): Promise<boolean> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.some((n) => n.identifier === ACTIVITY_REMINDER_ID);
}
