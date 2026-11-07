import { existsSync, readFileSync, writeFileSync } from "node:fs";

const androidManifest = "android/app/src/main/AndroidManifest.xml";
if (existsSync(androidManifest)) {
  let xml = readFileSync(androidManifest, "utf8");
  const permissions = [
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_BACKGROUND_LOCATION",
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
  const privacyKeys = [
    ["NSLocationWhenInUseUsageDescription", "EVO përdor lokacionin për raportimin e vendndodhjes së punës."],
    ["NSLocationAlwaysAndWhenInUseUsageDescription", "EVO ndan lokacionin e punës edhe kur aplikacioni është në prapavijë, me pëlqimin tënd."],
    ["NSLocationAlwaysUsageDescription", "EVO ndan lokacionin e punës edhe kur aplikacioni është në prapavijë, me pëlqimin tënd."]
  ];
  const missingPrivacy = privacyKeys.filter(([key]) => !xml.includes(`<key>${key}</key>`));
  if (missingPrivacy.length) {
    const insert = missingPrivacy.map(([key, value]) => `  <key>${key}</key>\n  <string>${value}</string>`).join("\n") + "\n";
    const rootClose = xml.lastIndexOf("</dict>");
    if (rootClose < 0) throw new Error("Could not find root Info.plist dictionary closing tag");
    xml = xml.slice(0, rootClose) + insert + xml.slice(rootClose);
  }

  const modesMatch = xml.match(/<key>UIBackgroundModes<\/key>\s*<array>([\s\S]*?)<\/array>/);
  if (!modesMatch) {
    const rootClose = xml.lastIndexOf("</dict>");
    if (rootClose < 0) throw new Error("Could not find root Info.plist dictionary closing tag");
    xml = xml.slice(0, rootClose) + "  <key>UIBackgroundModes</key>\n  <array>\n    <string>location</string>\n  </array>\n" + xml.slice(rootClose);
  } else if (!modesMatch[1].includes("<string>location</string>")) {
    const replacement = modesMatch[0].replace("</array>", "    <string>location</string>\n  </array>");
    xml = xml.replace(modesMatch[0], replacement);
  }
  writeFileSync(plist, xml);
}
