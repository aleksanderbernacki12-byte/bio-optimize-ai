import { Platform } from "react-native";
import { supabase } from "./supabase/client";

// ─── TODO: Fill in before App Store / Play Store submission ──────────────────
// Get these from revenueCat.com → Project → API Keys
export const RC_API_KEY_IOS = "REPLACE_WITH_REVENUECAT_IOS_PUBLIC_API_KEY";
export const RC_API_KEY_ANDROID = "REPLACE_WITH_REVENUECAT_ANDROID_PUBLIC_API_KEY";

// Must match the entitlement identifier in your RevenueCat dashboard
const ENTITLEMENT_ID = "premium";
// ─────────────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let RC: any = null;

try {
  RC = require("react-native-purchases").default;
} catch {
  // Not available (Expo Go or web)
}

const isConfigured = (): boolean => {
  const key = Platform.OS === "ios" ? RC_API_KEY_IOS : RC_API_KEY_ANDROID;
  return RC !== null && !key.startsWith("REPLACE_");
};

export const purchasesAvailable = RC !== null;

export function configurePurchases(): void {
  if (!isConfigured()) return;
  try {
    const apiKey = Platform.OS === "ios" ? RC_API_KEY_IOS : RC_API_KEY_ANDROID;
    RC.configure({ apiKey });
  } catch {
    // Non-fatal — SDK may already be configured
  }
}

export async function identifyPurchaseUser(userId: string): Promise<void> {
  if (!isConfigured()) return;
  try {
    await RC.logIn(userId);
  } catch {
    // Non-fatal
  }
}

export type PurchasePlan = "monthly" | "annual";

export type PremiumPackages = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  monthly: any | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  annual: any | null;
};

export async function fetchPremiumPackages(): Promise<PremiumPackages> {
  if (!isConfigured()) return { monthly: null, annual: null };
  try {
    const offerings = await RC.getOfferings();
    const current = offerings?.current;
    if (!current) return { monthly: null, annual: null };
    return {
      monthly: current.monthly ?? null,
      annual: current.annual ?? null,
    };
  } catch {
    return { monthly: null, annual: null };
  }
}

export type PurchaseResult = "success" | "cancelled" | "error";

export async function purchasePlan(
  plan: PurchasePlan,
  packages: PremiumPackages
): Promise<PurchaseResult> {
  if (!isConfigured()) return "error";
  const pkg = plan === "annual" ? packages.annual : packages.monthly;
  if (!pkg) return "error";
  try {
    const { customerInfo } = await RC.purchasePackage(pkg);
    const isPremium = !!customerInfo?.entitlements?.active?.[ENTITLEMENT_ID];
    if (isPremium) {
      await syncPremiumToSupabase(true);
      return "success";
    }
    return "error";
  } catch (e: unknown) {
    if (e && typeof e === "object" && "userCancelled" in e && (e as { userCancelled: boolean }).userCancelled) {
      return "cancelled";
    }
    return "error";
  }
}

export async function restorePurchases(): Promise<boolean> {
  if (!isConfigured()) return false;
  try {
    const customerInfo = await RC.restorePurchases();
    const isPremium = !!customerInfo?.entitlements?.active?.[ENTITLEMENT_ID];
    if (isPremium) await syncPremiumToSupabase(true);
    return isPremium;
  } catch {
    return false;
  }
}

async function syncPremiumToSupabase(value: boolean): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("user_profiles")
      .update({ is_premium: value })
      .eq("id", user.id);
  } catch {
    // Best-effort
  }
}
