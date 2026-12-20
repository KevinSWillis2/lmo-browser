import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.sh1tp0st3r.app",
  appName: "Sh1tP0$t3r",
  webDir: "public",
  server: {
    androidScheme: "https",
    // After you host the Node proxy, point native shells at it:
    // url: "https://your-sh1tp0st3r-host.example",
    // cleartext: false,
  },
  ios: {
    contentInset: "automatic",
    preferredContentMode: "mobile",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
