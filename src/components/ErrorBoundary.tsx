import { Component } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { hasError: true, message };
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={{ flex: 1, backgroundColor: "#0a0a0f", alignItems: "center", justifyContent: "center", padding: 32 }}>
        <Text style={{ color: "#00E5C7", fontSize: 22, fontWeight: "700", marginBottom: 12, textAlign: "center" }}>
          Something went wrong
        </Text>
        <Text style={{ color: "#8a8b91", fontSize: 14, textAlign: "center", lineHeight: 22, marginBottom: 32 }}>
          {this.state.message}
        </Text>
        <TouchableOpacity
          onPress={() => this.setState({ hasError: false, message: "" })}
          style={{
            height: 48,
            paddingHorizontal: 28,
            borderRadius: 999,
            backgroundColor: "#00E5C7",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#00211d", fontSize: 15, fontWeight: "700" }}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }
}
