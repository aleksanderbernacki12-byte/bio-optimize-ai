import { View, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Body from "react-native-body-highlighter";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../../App";

type Props = NativeStackScreenProps<RootStackParamList, "BodyMapTest">;

export default function BodyMapTestScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.center}>
        <Body
          data={[]}
          side="front"
          gender="male"
          scale={1.5}
          border="#00E5C7"
          colors={["#00E5C7", "#00b8a0"]}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0f" },
  center:    { flex: 1, alignItems: "center", justifyContent: "center" },
});
