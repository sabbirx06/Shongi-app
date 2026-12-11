package app.shongi;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public final class CareMessagingService extends FirebaseMessagingService {
    @Override public void onMessageReceived(RemoteMessage message) {
        String id = message.getData().get("id");
        String parent = message.getData().get("parent");
        if (id == null || parent == null || !Reminders.ID.matcher(id).matches() || !Reminders.ID.matcher(parent).matches()) return;
        Reminders.notify(this, Reminders.CARE, "care-" + id, "family/" + parent + "/" + id, getString(R.string.care_alert));
    }
}
