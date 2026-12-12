# Android Push Notifications Setup and Verification

This guide covers Firebase Cloud Messaging (FCM HTTP v1) configuration and physical-device verification for Android push notifications ([#134](https://github.com/kinetix-app/app/issues/134)).

## 1. Firebase Project Configuration (One-time Owner Action)

1. In the [Firebase Console](https://console.firebase.google.com/), create or open the Kinetix project.
2. Add an **Android app** with package name **`cat.udl.kinetix`**.
3. Download **`google-services.json`** and place it at `app/google-services.json` (ignored by Git).
   - During `pnpm android` (`expo run:android`), `plugins/withAndroidFirebasePush.js` automatically injects `google_app_id`, `gcm_defaultSenderId`, `google_api_key`, and `project_id` into Android resources.
   - Alternatively, you can set `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`, `EXPO_PUBLIC_FIREBASE_API_KEY`, and `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` in `app/.env.local`.
4. In Firebase Console → **Project settings → Service accounts**, click **Generate new private key** to download the service-account JSON for **FCM HTTP v1**.
5. Set `FCM_SERVICE_ACCOUNT_JSON` in `app-rest/.env` (single-line JSON string). Never place service-account keys in `app/`.

## 2. Rebuild and Run on a Physical Android Device

1. Connect a physical Android device with USB debugging enabled (`adb devices`) on the same LAN as your computer.
2. Start the backend bound to LAN so the phone can reach it:
   ```sh
   cd app-rest
   make migrate
   API_BIND_ADDRESS=0.0.0.0 make dev
   ```
3. In `app/.env.local`, set `EXPO_PUBLIC_API_URL=http://<YOUR_MAC_LAN_IP>:8000`, then build and install the development client:
   ```sh
   cd app
   pnpm android --device
   ```

## 3. Acceptance Checks

1. **Permission explanation & denial resilience:**
   - Sign in on Android. Verify the in-app explanation modal (_Stay updated with Kinetix_) appears before the OS permission dialog.
   - Tap **Not now** (or deny the OS dialog) and verify all tabs and features work normally.
2. **Registration & foreground/background/closed delivery:**
   - Open **Profile → Notifications**, enable notifications, and confirm the row reads _Enabled on this device_ (`GET /api/v1/me/push-devices` lists the device).
   - Trigger a test notification from **Profile → Send test notification** or from a terminal:
     ```sh
     curl -u "<email>:<password>" -X POST http://127.0.0.1:8000/api/v1/me/push-devices/test \
       -H "Content-Type: application/json" \
       -d '{"title":"Kinetix check","body":"Delivered via FCM v1"}'
     ```
   - Verify the notification arrives with Kinetix in the **foreground**, **background** (Home pressed), and **closed** (swiped away from Recents).
3. **Sign-out unregistration:**
   - Tap **Profile → Sign out**.
   - Run the `curl` test command above for that account again: verify `attempted: 0` (or only other signed-in devices) and confirm the signed-out phone no longer receives notifications for that account.
