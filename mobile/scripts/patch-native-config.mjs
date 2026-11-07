import { existsSync, readFileSync, writeFileSync } from "node:fs";

const androidManifest = "android/app/src/main/AndroidManifest.xml";
if (existsSync(androidManifest)) {
  let xml = readFileSync(androidManifest, "utf8");
  const permissions = [
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_LOCATION",
    "android.permission.POST_NOTIFICATIONS"
  ];
  for (const permission of permissions) {
    const tag = `<uses-permission android:name="${permission}" />`;
    if (!xml.includes(permission)) xml = xml.replace("</manifest>", `  ${tag}\n</manifest>`);
  }
  writeFileSync(androidManifest, xml);
}

const plist = "ios/App/App/Info.plist";
if (existsSync(plist)) {
  let xml = readFileSync(plist, "utf8");
  const keys = [
    ["NSLocationWhenInUseUsageDescription", "EVO përdor lokacionin për raportimin e vendndodhjes së punës."],
    ["NSLocationAlwaysAndWhenInUseUsageDescription", "EVO ndan lokacionin e punës edhe kur aplikacioni është në prapavijë, me pëlqimin tënd."],
    ["NSLocationAlwaysUsageDescription", "EVO ndan lokacionin e punës edhe kur aplikacioni është në prapavijë, me pëlqimin tënd."]
  ];
  for (const [key, value] of keys) {
    if (!xml.includes(`<key>${key}</key>`)) {
      xml = xml.replace("</dict>", `  <key>${key}</key>\n  <string>${value}</string>\n</dict>`);
    }
  }
  if (!xml.includes("<key>UIBackgroundModes</key>")) {
    xml = xml.replace("</dict>", "  <key>UIBackgroundModes</key>\n  <array>\n    <string>location</string>\n  </array>\n</dict>");
  } else if (!xml.includes("<string>location</string>")) {
    xml = xml.replace("</array>", "    <string>location</string>\n  </array>");
  }
  writeFileSync(plist, xml);
}
