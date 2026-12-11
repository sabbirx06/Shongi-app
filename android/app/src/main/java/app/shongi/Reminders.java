package app.shongi;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

public final class Reminders extends BroadcastReceiver {
    static final Pattern ID = Pattern.compile("[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}");
    static final String MEDICINE = "medicines";
    static final String CARE = "care";
    private static final String FIRE = "app.shongi.REMIND";
    private record Occurrence(String id, String day, String key, Instant at) {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("reminders", Context.MODE_PRIVATE);
    }

    static boolean notifications(Context context) {
        return (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            && context.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    static boolean exact(Context context) {
        return Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static void replace(Context context, JSONObject message) throws org.json.JSONException {
        String owner = message.getString("owner");
        if (!ID.matcher(owner).matches()) throw new IllegalArgumentException("Invalid owner");
        JSONArray medicines = message.getJSONArray("medicines");
        JSONArray logs = message.getJSONArray("logs");
        if (medicines.length() > 1000 || logs.length() > 1000) throw new IllegalArgumentException("Schedule too large");
        SharedPreferences config = prefs(context);
        SharedPreferences.Editor editor = config.edit().putString("owner", owner).putString("schedule", message.toString());
        if (!owner.equals(config.getString("owner", ""))) {
            editor.remove("seen");
            context.getSystemService(NotificationManager.class).cancelAll();
        }
        editor.apply();
        replan(context, false);
    }

    static void clear(Context context) {
        prefs(context).edit().clear().apply();
        context.getSystemService(AlarmManager.class).cancel(alarm(context));
        context.getSystemService(NotificationManager.class).cancelAll();
    }

    private static PendingIntent alarm(Context context) {
        return PendingIntent.getBroadcast(context, 0, new Intent(context, Reminders.class).setAction(FIRE),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void replan(Context context, boolean fire) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent intent = alarm(context);
        alarms.cancel(intent);
        SharedPreferences config = prefs(context);
        String data = config.getString("schedule", "");
        if (data.isEmpty()) return;

        Instant now = Instant.now();
        Set<String> seen = new HashSet<>(config.getStringSet("seen", Set.of()));
        seen.removeIf(key -> key.compareTo(now.atZone(ZoneId.of("UTC")).toLocalDate().minusDays(3).toString()) < 0);
        try {
            JSONObject schedule = new JSONObject(data);
            boolean english = schedule.optString("language").equals("en");
            long next = Long.MAX_VALUE;
            for (Occurrence dose : occurrences(schedule, now)) {
                if (seen.contains(dose.key)) continue;
                if (fire && !dose.at.isAfter(now)) {
                    notify(context, MEDICINE, dose.key, "reminder/" + dose.id + "/" + dose.day,
                        context.getString(english ? R.string.medicine_en : R.string.medicine_bn));
                    seen.add(dose.key);
                } else {
                    next = Math.min(next, Math.max(dose.at.toEpochMilli(), now.toEpochMilli() + 250));
                }
            }
            config.edit().putStringSet("seen", seen).apply();
            if (next != Long.MAX_VALUE) {
                if (exact(context)) {
                    try {
                        alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, intent);
                        return;
                    } catch (SecurityException ignored) {
                        // The permission can change between the check and scheduling.
                    }
                }
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, intent);
            }
        } catch (org.json.JSONException ignored) {
            clear(context);
        }
    }

    private static List<Occurrence> occurrences(JSONObject schedule, Instant now) throws org.json.JSONException {
        JSONArray medicines = schedule.getJSONArray("medicines");
        JSONArray logs = schedule.getJSONArray("logs");
        ArrayList<Occurrence> doses = new ArrayList<>();
        for (int index = 0; index < medicines.length(); index++) {
            JSONObject med = medicines.getJSONObject(index);
            String id = med.getString("id");
            if (!ID.matcher(id).matches()) continue;
            try {
                ZoneId zone = ZoneId.of(med.getString("zone"));
                LocalDate today = now.atZone(zone).toLocalDate();
                LocalDate first = LocalDate.parse(med.getString("first_day"));
                LocalDate last = med.isNull("last_day") ? LocalDate.MAX : LocalDate.parse(med.getString("last_day"));
                LocalDate tomorrow = today.plusDays(1);
                List<LocalDate> days = new ArrayList<>(List.of(today.minusDays(1), today, tomorrow));
                if (first.isAfter(tomorrow)) days.add(first);
                for (LocalDate day : days) {
                    if (day.isBefore(first) || day.isAfter(last)) continue;
                    Instant at = day.atTime(LocalTime.parse(med.getString("local_time"))).atZone(zone).toInstant();
                    JSONObject logged = logFor(logs, id, day.toString());
                    if (logged != null && !logged.isNull("taken_at")) continue;
                    String snooze = logged == null || logged.isNull("snooze_until") ? "" : logged.getString("snooze_until");
                    if (!snooze.isEmpty()) at = Instant.parse(snooze);
                    if (!at.isBefore(now.minusSeconds(12 * 60 * 60))) doses.add(new Occurrence(id, day.toString(), day + ":" + id + ":" + snooze, at));
                }
            } catch (java.time.DateTimeException ignored) {
                // Skip malformed or unknown time zone values supplied by the web app.
            }
        }
        return doses;
    }

    private static JSONObject logFor(JSONArray logs, String id, String day) throws org.json.JSONException {
        for (int i = 0; i < logs.length(); i++) {
            JSONObject row = logs.getJSONObject(i);
            if (row.optString("medicine_id").equals(id) && row.optString("day").equals(day)) return row;
        }
        return null;
    }

    static void channels(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(MEDICINE, context.getString(R.string.medicine_channel), NotificationManager.IMPORTANCE_HIGH));
        manager.createNotificationChannel(new NotificationChannel(CARE, context.getString(R.string.family_channel), NotificationManager.IMPORTANCE_HIGH));
    }

    static void notify(Context context, String channel, String tag, String target, String body) {
        if (!notifications(context)) return;
        channels(context);
        Intent tap = new Intent(context, MainActivity.class).setAction(Intent.ACTION_VIEW)
            .setData(android.net.Uri.parse(BuildConfig.APP_URL + "#" + target));
        PendingIntent open = PendingIntent.getActivity(context, 0, tap, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification alert = new Notification.Builder(context, channel).setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.open_reminder)).setContentText(body)
            .setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build();
        context.getSystemService(NotificationManager.class).notify(tag, 1, alert);
    }

    @Override public void onReceive(Context context, Intent intent) {
        replan(context, FIRE.equals(intent.getAction()));
    }
}
