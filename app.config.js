export default {
  "expo": {
    "name": "NoPonto",
    "slug": "app-alarme-onibus",
    "scheme": "busalert",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "light",
    "splash": {
      "image": "./assets/splash-icon.png",
      "resizeMode": "contain",
      "backgroundColor": "#0B0F19"
    },
    "assetBundlePatterns": [
      "**/*"
    ],
    "ios": {
      "supportsTablet": true
    },
    "android": {
      "package": "com.vinicius.alarmeonibus",
      "allowBackup": false,
      "permissions": [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "FOREGROUND_SERVICE",
        "FOREGROUND_SERVICE_LOCATION",
        "VIBRATE",
        "WAKE_LOCK",
        "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"
      ],
      "blockedPermissions": [
        "com.android.vending.BILLING",
        "android.permission.RECORD_AUDIO",
        "android.permission.ACCESS_BACKGROUND_LOCATION"
      ],
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#0B0F19"
      }
    },
    "plugins": [
      "@react-native-community/datetimepicker",
      "@maplibre/maplibre-react-native",
      ["expo-av", { "microphonePermission": false }],
      [
        "expo-location",
        {
          "locationAlwaysAndWhenInUsePermission": "Permita que o app use o GPS em segundo plano para o alarme tocar mesmo com a tela do celular desligada no bolso.",
          "isAndroidBackgroundLocationEnabled": false,
          "isAndroidForegroundServiceEnabled": true
        }
      ],
      [
        "expo-notifications",
        {
          "icon": "./assets/notification-icon.png",
          "color": "#2563EB",
          "sounds": ["./assets/alarme.mp3"]
        }
      ]
    ],
    "extra": {
      "eas": {
        "projectId": "6de82cd7-7410-4287-8af3-cf493f3a723d"
      }
    }
  }
}