import { View, Text } from "react-native";
import { useNetworkStatus } from "../hooks/useNetworkStatus";

export default function OfflineBanner() {
  const isOnline = useNetworkStatus();
  if (isOnline) return null;

  return (
    <View className="bg-yellow-500/20 border-b border-yellow-500/40 px-4 py-2 items-center">
      <Text className="text-yellow-400 text-xs font-semibold">
        Ingen internetanslutning — visar cachad data
      </Text>
    </View>
  );
}
