import * as Notifications from "expo-notifications";

const BLOOD_TEST_REMINDER_ID = "blood-test-reminder";
const ACTIVITY_REMINDER_ID = "activity-reminder";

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
  const suffix = abnormalLabels.length > 3 ? ` +${abnormalLabels.length - 3} till` : "";

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${count} avvikande ${count === 1 ? "värde" : "värden"} hittade`,
      body: `${preview}${suffix} ligger utanför referensintervallet.`,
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
      title: "Dags för ett nytt blodprov!",
      body: "Det är 3 månader sedan din senaste mätning. Boka en tid för uppföljning.",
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
      title: "Glöm inte logga aktiviteten idag!",
      body: "HRV, sömn och steg hjälper AI Coaching ge dig bättre råd.",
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
