import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.evonetwork.gps",
  appName: "EVO GPS",
  webDir: "dist",
  bundledWebRuntime: false,
  ios: {
    contentInset: "automatic"
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
