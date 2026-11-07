import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const androidManifest = "android/app/src/main/AndroidManifest.xml";
if (existsSync(androidManifest)) {
  let xml = readFileSync(androidManifest, "utf8");
  const permissions = [
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_BACKGROUND_LOCATION",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_LOCATION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.SCHEDULE_EXACT_ALARM"
  ];
  for (const permission of permissions) {
    const tag = `<uses-permission android:name="${permission}" />`;
    if (!xml.includes(permission)) xml = xml.replace("</manifest>", `  ${tag}\\n</manifest>`);
  }

  const receiverName = "com.capgo.capacitor_background_geolocation.EvoGpsStopReceiver";
  if (!xml.includes(receiverName)) {
    const receiver = `  <application`;
    if (!xml.includes(receiver)) throw new Error("Could not find Android application tag to register EVO GPS stop receiver");
    xml = xml.replace(receiver, `  <application`);
    const close = xml.indexOf("</application>");
    if (close < 0) throw new Error("Could not find Android application closing tag");
    xml = xml.slice(0, close) + `    <receiver android:name="com.capgo.capacitor_background_geolocation.EvoGpsStopReceiver" android:enabled="true" android:exported="false" />\\n` + xml.slice(close);
  }
  writeFileSync(androidManifest, xml);
}

// Patch the exact native plugin source copied into the Android build by Capacitor.
// Fail loudly if the upstream implementation changes; never ship a silently partial patch.
const pluginRoot = "node_modules/@capgo/background-geolocation/android/src/main/java/com/capgo/capacitor_background_geolocation";
const servicePath = join(pluginRoot, "BackgroundGeolocationService.java");
const storePath = join(pluginRoot, "LocationStore.java");
if (existsSync(servicePath) && existsSync(storePath)) {
  let service = readFileSync(servicePath, "utf8");
  const startMarker = "EVO_GPS_17H_STOP_SCHEDULED";
  if (!service.includes(startMarker)) {
    const anchor = "        nativePostUrl = LocationStore.getUrl(context);\\n        promoteToForeground";
    if (!service.includes(anchor)) {
      throw new Error("Unsupported @capgo/background-geolocation Android service source; EVO 17:00 stop patch was not applied");
    }
    service = service.replace(
      anchor,
      `        // ${startMarker}: arm an OS alarm so stopping does not depend on WebView timers.\\n        if (!EvoGpsStopScheduler.schedule(context)) {\\n            LocationStore.clear(context);\\n            stopSelf();\\n            return START_NOT_STICKY;\\n        }\\n` + anchor
    );
    writeFileSync(servicePath, service);
  }

  const schedulerPath = join(pluginRoot, "EvoGpsStopScheduler.java");
  const scheduler = `package com.capgo.capacitor_background_geolocation;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

final class EvoGpsStopScheduler {
    private static final String ACTION_STOP = "com.evonetwork.gps.STOP_AT_1700";
    private static final int REQUEST_CODE = 1700;
    private static final ZoneId ZONE = ZoneId.of("Europe/Belgrade");

    private EvoGpsStopScheduler() {}

    static boolean schedule(Context context) {
        ZonedDateTime now = ZonedDateTime.now(ZONE);
        int minuteOfDay = now.getHour() * 60 + now.getMinute();
        if (minuteOfDay < 8 * 60 || minuteOfDay >= 17 * 60) {
            cancel(context);
            return false;
        }
        ZonedDateTime stopAt = now.toLocalDate().atTime(17, 0).atZone(ZONE);
        long triggerAt = stopAt.toInstant().toEpochMilli();
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return false;
        PendingIntent pending = stopIntent(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending);
        } else {
            alarms.set(AlarmManager.RTC_WAKEUP, triggerAt, pending);
        }
        return true;
    }

    static void cancel(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(stopIntent(context));
    }

    static PendingIntent stopIntent(Context context) {
        Intent intent = new Intent(context, EvoGpsStopReceiver.class).setAction(ACTION_STOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(context, REQUEST_CODE, intent, flags);
    }
}
`;
  if (!existsSync(schedulerPath) || readFileSync(schedulerPath, "utf8") !== scheduler) {
    mkdirSync(dirname(schedulerPath), { recursive: true });
    writeFileSync(schedulerPath, scheduler);
  }

  const receiverPath = join(pluginRoot, "EvoGpsStopReceiver.java");
  const receiver = `package com.capgo.capacitor_background_geolocation;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class EvoGpsStopReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        // Remove persisted native-delivery config first so START_STICKY cannot resume tracking.
        LocationStore.clear(context);
        EvoGpsStopScheduler.cancel(context);
        context.stopService(new Intent(context, BackgroundGeolocationService.class));
    }
}
`;
  if (!existsSync(receiverPath) || readFileSync(receiverPath, "utf8") !== receiver) {
    mkdirSync(dirname(receiverPath), { recursive: true });
    writeFileSync(receiverPath, receiver);
  }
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
    const insert = missingPrivacy.map(([key, value]) => `  <key>${key}</key>\\n  <string>${value}</string>`).join("\\n") + "\\n";
    const rootClose = xml.lastIndexOf("</dict>");
    if (rootClose < 0) throw new Error("Could not find root Info.plist dictionary closing tag");
    xml = xml.slice(0, rootClose) + insert + xml.slice(rootClose);
  }

  const modesMatch = xml.match(/<key>UIBackgroundModes<\\/key>\\s*<array>([\\s\\S]*?)<\\/array>/);
  if (!modesMatch) {
    const rootClose = xml.lastIndexOf("</dict>");
    if (rootClose < 0) throw new Error("Could not find root Info.plist dictionary closing tag");
    xml = xml.slice(0, rootClose) + "  <key>UIBackgroundModes</key>\\n  <array>\\n    <string>location</string>\\n  </array>\\n" + xml.slice(rootClose);
  } else if (!modesMatch[1].includes("<string>location</string>")) {
    const replacement = modesMatch[0].replace("</array>", "    <string>location</string>\\n  </array>");
    xml = xml.replace(modesMatch[0], replacement);
  }
  writeFileSync(plist, xml);
}
