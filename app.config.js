import 'dotenv/config'; 

export default {
  "expo": {
    "name": "Alarme Onibus",
    "slug": "app-alarme-onibus",
    "scheme": "busalert",
    "extra": {
      "eas": {
        "projectId": "6de82cd7-7410-4287-8af3-cf493f3a723d"
      }
    },
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "light",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#ffffff"
    },
    "assetBundlePatterns": [
      "**/*"
    ],
    "ios": {
      "supportsTablet": true
    },
    "android": {
      "package": "com.vinicius.alarmeonibus",
      "permissions": [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
        "FOREGROUND_SERVICE",
        "FOREGROUND_SERVICE_LOCATION",
        "POST_NOTIFICATIONS",
        "VIBRATE"
      ],
      "config": {
        "googleMaps": {
          "apiKey": process.env.GOOGLE_MAPS_API_KEY
        }
      },
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#ffffff"
      }
    },
    "plugins": [
      [
        "expo-location",
        {
          "locationAlwaysAndWhenInUsePermission": "Permita que o app use o GPS em segundo plano para o alarme tocar mesmo com a tela do celular desligada no bolso.",
          "isAndroidBackgroundLocationEnabled": true // 📍 ESSA LINHA SALVA O APP NO ANDROID 14
        }
      ]
    ]
  }
}