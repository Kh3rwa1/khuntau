package com.skyward.ascent;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The evening reminder, kept on the phone: no server, no network, no ids. The page writes the plan (what waits on which
 * evening, in the player's language: remindPlan() in index.html) every time the game is left, always starting tomorrow,
 * so nobody who played today is reminded today. A few evenings, further and further apart, then silence.
 */
public class Remind extends BroadcastReceiver {
    static final String STORE = "remind", PLAN = "plan", CHANNEL = "evening", FIRE = "com.skyward.ascent.REMIND";

    @Override
    public void onReceive(Context c, Intent i) {
        // the alarm's own time, or the phone restarted / the app was updated (both forget alarms)
        if (FIRE.equals(i.getAction())) show(c);
        next(c);
    }

    static boolean allowed(Context c) {
        return ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled();
    }

    /** [{"at": ms, "title": "...", "text": "..."}], oldest first. */
    static void plan(Context c, String json) {
        try { new JSONArray(json); } catch (Exception e) { return; }
        c.getSharedPreferences(STORE, 0).edit().putString(PLAN, json).apply();
        next(c);
    }

    static JSONArray read(Context c) {
        try { return new JSONArray(c.getSharedPreferences(STORE, 0).getString(PLAN, "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    static void next(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Remind.class).setAction(FIRE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        JSONArray a = read(c);
        long now = System.currentTimeMillis();
        for (int k = 0; k < a.length(); k++) {
            long at = a.optJSONObject(k) == null ? 0 : a.optJSONObject(k).optLong("at");
            if (at > now) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); return; } // not to the minute: needs no permission, costs no battery
        }
    }

    /** The newest line whose time has come, if it is still the same evening (a phone switched off for days shows nothing old). */
    static void show(Context c) {
        JSONArray a = read(c);
        long now = System.currentTimeMillis();
        JSONObject line = null;
        for (int k = 0; k < a.length(); k++) {
            JSONObject o = a.optJSONObject(k);
            if (o != null && o.optLong("at") <= now && now - o.optLong("at") < 5 * 3600000L) line = o;
        }
        if (line == null || !allowed(c)) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Evening reminder", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, CHANNEL);
        } else b = new Notification.Builder(c);
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("https://" + MainActivity.HOST + "/?src=rem")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String text = line.optString("text");
        nm.notify(1, b.setSmallIcon(R.drawable.ic_note).setColor(0xFFB5391B).setContentTitle(line.optString("title", "Sohrai")).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
        Log.i(MainActivity.TAG, "reminder shown");
    }
}
