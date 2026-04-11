import { useEffect, useState, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TextInput, ActivityIndicator, Vibration, Alert, TouchableOpacity, PermissionsAndroid, Platform, Animated, Easing, Dimensions, KeyboardAvoidingView, Linking } from 'react-native';
import MapView, { Marker, Circle } from 'react-native-maps';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SQLite from 'expo-sqlite';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics'; 
import { MaterialIcons } from '@expo/vector-icons';

import { getDistanceInMeters } from './src/utils/distance';
import BottomPanel from './src/components/buttomPanel'; 

const db = SQLite.openDatabaseSync('alarmeOnibusFinal.db');

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAP_EXPANDED_PIXELS = SCREEN_HEIGHT * 0.85; 
const MAP_COLLAPSED_PIXELS = SCREEN_HEIGHT * 0.40; 
const ANIMATION_DURATION = 400; 

const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#263c3f" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#6b9a76" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9ca5b3" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#746855" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#1f2835" }] },
  { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#f3d19c" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2f3948" }] },
  { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#17263c" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#515c6d" }] },
  { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#17263c" }] }
];

export interface Destination {
  id: number;
  title: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  sound_enabled: number;
  vibration_enabled: number;
  is_active: number;
  contact_phone?: string;    
  contact_message?: string;  
}

const LOCATION_TASK_NAME = 'background-location-task';

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) return;
});

export default function App() {
  const [isAppReady, setIsAppReady] = useState(false);
  const [title, setTitle] = useState('');
  
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const [isModalVisible, setIsModalVisible] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const [triggeredAlarms, setTriggeredAlarms] = useState<number[]>([]);

  const [isHighAccuracy, setIsHighAccuracy] = useState(true);

  const [radius, setRadius] = useState(500);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [selectedLocation, setSelectedLocation] = useState<{latitude: number, longitude: number} | null>(null);
  
  const [isPanelExpanded, setIsPanelExpanded] = useState(true);
  const mapAnimatedHeight = useRef(new Animated.Value(MAP_COLLAPSED_PIXELS)).current;
  const mapRef = useRef<MapView>(null);

  const currentHour = new Date().getHours();
  const isNightTime = currentHour >= 18 || currentHour < 6;

  const forceMapLoad = () => {
    const fallbackLocation = { coords: { latitude: -23.5225, longitude: -46.8354 } } as Location.LocationObject;
    setLocation(fallbackLocation);
    if (!selectedLocation) setSelectedLocation({ latitude: fallbackLocation.coords.latitude, longitude: fallbackLocation.coords.longitude });
    setIsAppReady(true);
  };

  const centerOnMe = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); 
    if (location && mapRef.current) {
      mapRef.current.animateToRegion({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015
      }, 1000);
    }
  };

  const handleSearchAddress = async () => {
    if (searchQuery.trim() === '') return;
    setIsSearching(true);
    try {
      const result = await Location.geocodeAsync(searchQuery);
      if (result.length > 0) {
        const { latitude, longitude } = result[0];
        setSelectedLocation({ latitude, longitude });
        mapRef.current?.animateToRegion({ latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 1000);
        setSearchQuery('');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); 
      } else {
        Alert.alert("Erro", "Endereço não encontrado.");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); 
      }
    } catch (error) {
      Alert.alert("Erro", "Houve um problema ao buscar o endereço.");
    } finally {
      setIsSearching(false);
    }
  };

  async function playAlarmSound() {
    try {
      const { sound } = await Audio.Sound.createAsync(require('./assets/alarme.mp3'), { shouldPlay: true, isLooping: true });
      soundRef.current = sound;
      await soundRef.current.playAsync();
    } catch (error) {
      Vibration.vibrate([500, 500, 500], true);
    }
  }

  async function stopAlarmSound() {
    if (soundRef.current) {
      await soundRef.current.stopAsync();
      await soundRef.current.unloadAsync();
      soundRef.current = null;
    }
    Vibration.cancel();
  }

const sendWhatsApp = (phone: string, message: string) => {
    if (!phone) return;
    const cleanPhone = phone.replace(/\D/g, ''); 
    const url = `whatsapp://send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    
    // 📍 TIRAMOS O "canOpenURL" E MANDAMOS ABRIR DIRETO
    Linking.openURL(url).catch(() => {
      Alert.alert("Aviso", "Não foi possível abrir o WhatsApp. Verifique se ele está instalado.");
    });
  };

// 📍 NOVA FUNÇÃO PARA COMPARTILHAR O PONTO
  const handleShareLocation = (dest: Destination) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    // 📍 AGORA USAMOS O LINK DO SEU GITHUB!
    const link = `https://vinicius0098876.github.io/BusAlert/?title=${encodeURIComponent(dest.title)}&lat=${dest.latitude}&lng=${dest.longitude}&radius=${dest.radius_meters}`;
    
    const message = `📍 Salva esse ponto no seu Alarme de Ônibus:\n\n${link}`;
    
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`).catch(() => {
      Alert.alert("Aviso", "Ocorreu um erro ao tentar abrir o WhatsApp.");
    });
  };

  useEffect(() => {
    async function prepareApp() {
      try {
        db.execSync(`
          CREATE TABLE IF NOT EXISTS destinations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            radius_meters INTEGER NOT NULL,
            sound_enabled INTEGER DEFAULT 1,
            vibration_enabled INTEGER DEFAULT 1,
            is_active INTEGER DEFAULT 1,
            contact_phone TEXT,
            contact_message TEXT
          );
        `);
        
        try { db.execSync('ALTER TABLE destinations ADD COLUMN is_active INTEGER DEFAULT 1;'); } catch (e) { }
        try { db.execSync('ALTER TABLE destinations ADD COLUMN contact_phone TEXT;'); } catch (e) { }
        try { db.execSync('ALTER TABLE destinations ADD COLUMN contact_message TEXT;'); } catch (e) { }

        loadDestinations();

        if (Platform.OS === 'android' && Platform.Version >= 33) {
          const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            Alert.alert("Aviso", "Sem permissão de notificação, o alarme pode falhar se a tela desligar.");
          }
        }

        let servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) Alert.alert("GPS Desligado", "Ligue o GPS na barra de tarefas do seu celular.");

        let { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
        
        if (fgStatus === 'granted') {
          await Location.requestBackgroundPermissionsAsync();
          await Audio.setAudioModeAsync({ staysActiveInBackground: true, playsInSilentModeIOS: true });

          try {
            let fastLocation = await Location.getLastKnownPositionAsync(); 
            if (fastLocation) {
              setLocation(fastLocation);
              if (!selectedLocation) setSelectedLocation({ latitude: fastLocation.coords.latitude, longitude: fastLocation.coords.longitude });
            }
          } catch (e) { console.log("Aguardando satélite..."); }
        }
      } catch (e) {
        console.log("Erro geral:", e);
      } finally {
        setIsAppReady(true);
      }
    }

    prepareApp();
  }, []);

  // 📍 NOVO "OUVINTE" DE DEEP LINKS (FICA ESPERANDO UM LINK EXTERNO ABRIR O APP)
  useEffect(() => {
    const handleDeepLink = (event: { url: string }) => {
      let { url } = event;
      if (!url) return;

      if (url.includes("busalert://share")) {
        try {
          // Desmonta a URL recebida (Extrai os dados)
          const queryString = url.split('?')[1];
          if (!queryString) return;
          
          const params = queryString.split('&').reduce((acc, current) => {
            const [key, value] = current.split('=');
            acc[key] = decodeURIComponent(value);
            return acc;
          }, {} as Record<string, string>);

          const sharedTitle = params.title || "Ponto Recebido";
          const sharedLat = parseFloat(params.lat || "0");
          const sharedLng = parseFloat(params.lng || "0");
          const sharedRadius = parseInt(params.radius || "500", 10);

          if (sharedLat !== 0) {
            Alert.alert(
              "Novo Ponto Recebido! 📍",
              `Deseja salvar o alarme para "${sharedTitle}"?`,
              [
                { text: "Cancelar", style: "cancel" },
                { text: "Salvar", onPress: () => {
                  try {
                    db.runSync(
                      'INSERT INTO destinations (title, latitude, longitude, radius_meters, sound_enabled, vibration_enabled, is_active) VALUES (?, ?, ?, ?, 1, 1, 1)',
                      [sharedTitle, sharedLat, sharedLng, sharedRadius]
                    );
                    loadDestinations();
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  } catch (e) { console.log(e); }
                }}
              ]
            );
          }
        } catch (e) {
          console.log("Erro ao interceptar Link", e);
        }
      }
    };

    // Escuta caso o app já esteja aberto em segundo plano
    const subscription = Linking.addEventListener('url', handleDeepLink);

    // Escuta caso o app tenha sido aberto "do zero" pelo clique do link
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    return () => subscription.remove();
  }, []);


  useEffect(() => {
    let locationSub: Location.LocationSubscription | null = null;

    async function startDynamicTracking() {
      if (!isAppReady) return;

      let { status: fgStatus } = await Location.getForegroundPermissionsAsync();
      if (fgStatus !== 'granted') return;

      const accuracy = isHighAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced;
      const distanceInterval = isHighAccuracy ? 5 : 50; 
      const timeInterval = isHighAccuracy ? 3000 : 15000; 

      locationSub = await Location.watchPositionAsync(
        { accuracy, timeInterval, distanceInterval },
        (newLocation) => { setLocation(newLocation); }
      );

      let { status: bgStatus } = await Location.getBackgroundPermissionsAsync();
      if (bgStatus === 'granted') {
        const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
        if (isRegistered) {
          await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME); 
        }

        await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
          accuracy,
          distanceInterval,
          foregroundService: {
            notificationTitle: isHighAccuracy ? "Alarme: 🎯 Alta Precisão" : "Alarme: 🔋 Economia de Bateria",
            notificationBody: isHighAccuracy ? "Monitorando chegada ao destino..." : "Longe do destino. Modo cruzeiro ativo.",
          },
        });
      }
    }

    startDynamicTracking();

    return () => {
      if (locationSub) locationSub.remove();
    };
  }, [isHighAccuracy, isAppReady]); 

  useEffect(() => {
    if (location && destinations.length > 0) {
      
      let minDistanceToActiveAlarm = Infinity;

      destinations.forEach((item) => {
        if (item.is_active === 1 && !triggeredAlarms.includes(item.id)) {
          
          const dist = getDistanceInMeters(location.coords.latitude, location.coords.longitude, item.latitude, item.longitude);
          
          if (dist < minDistanceToActiveAlarm) {
            minDistanceToActiveAlarm = dist;
          }
          
          if (dist <= item.radius_meters) {
            setTriggeredAlarms((prev) => [...prev, item.id]);
            
            if (item.vibration_enabled === 1) Vibration.vibrate([1000, 1000], true);
            if (item.sound_enabled === 1) playAlarmSound(); 
            
            db.runSync('UPDATE destinations SET is_active = 0 WHERE id = ?', [item.id]);
            loadDestinations();

            const alertButtons: import('react-native').AlertButton[] = [
              { text: "Desligar Alarme", onPress: () => { stopAlarmSound(); } }
            ];
            
            if (item.contact_phone && item.contact_phone.trim() !== '') {
              alertButtons.push({
                text: "Avisar no WhatsApp",
                onPress: () => {
                  stopAlarmSound();
                  sendWhatsApp(item.contact_phone!, item.contact_message || `Já estou chegando em ${item.title}!`);
                }
              });
            }

            Alert.alert("ACORDA! 🚌", `Chegou em: ${item.title}`, alertButtons, { cancelable: false });
          }
        }
      });

      if (minDistanceToActiveAlarm !== Infinity) {
        if (minDistanceToActiveAlarm > 3000 && isHighAccuracy) {
          setIsHighAccuracy(false);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } else if (minDistanceToActiveAlarm <= 3000 && !isHighAccuracy) {
          setIsHighAccuracy(true);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      }
    }
  }, [location, destinations, triggeredAlarms]);

  const loadDestinations = () => {
    try {
      const result = db.getAllSync('SELECT * FROM destinations ORDER BY id DESC') as Destination[];
      setDestinations(result);
    } catch (error) { console.log("Erro ao carregar dados:", error); }
  };

  const handleSave = () => {
    if (title.trim() === '' || !selectedLocation) {
      Alert.alert("Aviso", "Escolha um local no mapa e digite um nome antes de salvar.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    
    try {
      db.runSync(
        'INSERT INTO destinations (title, latitude, longitude, radius_meters, sound_enabled, vibration_enabled, is_active, contact_phone, contact_message) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
        [title, selectedLocation.latitude, selectedLocation.longitude, radius, soundEnabled ? 1 : 0, vibrationEnabled ? 1 : 0, contactPhone, contactMessage]
      );
      setTitle('');
      setContactPhone('');     
      setContactMessage('');   
      loadDestinations();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); 
      setIsModalVisible(false); 
    } catch (error) { 
      Alert.alert("Erro ao Salvar", "Não foi possível salvar o ponto."); 
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleDelete = (id: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert("Excluir", "Deseja apagar este ponto?", [
      { text: "Não" },
      { text: "Sim", onPress: () => { 
        try { 
          db.runSync('DELETE FROM destinations WHERE id = ?', [id]); 
          loadDestinations(); 
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); 
        } 
        catch (error) {}
      }}
    ]);
  };

  const handleToggleActive = (id: number, currentStatus: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); 
    const newStatus = currentStatus === 1 ? 0 : 1; 
    try {
      db.runSync('UPDATE destinations SET is_active = ? WHERE id = ?', [newStatus, id]);
      if (newStatus === 1) setTriggeredAlarms((prev) => prev.filter((alarmId) => alarmId !== id));
      loadDestinations();
    } catch (error) {}
  };

  const togglePanel = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); 
    const nextExpanded = !isPanelExpanded;
    setIsPanelExpanded(nextExpanded);

    Animated.timing(mapAnimatedHeight, {
      toValue: nextExpanded ? MAP_COLLAPSED_PIXELS : MAP_EXPANDED_PIXELS,
      duration: ANIMATION_DURATION,
      easing: Easing.bezier(0.4, 0, 0.2, 1), 
      useNativeDriver: false, 
    }).start();
  };

  if (!isAppReady) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: isNightTime ? '#1a1a1a' : '#FFF' }]}>
        <ActivityIndicator size="large" color="#007BFF" />
        <Text style={{ marginTop: 10, color: isNightTime ? '#AAA' : '#666' }}>Iniciando GPS e Mapas...</Text>
      </View>
    );
  }

  const hasActiveDestination = destinations.some(d => d.is_active === 1);

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: isNightTime ? '#121212' : '#FFF' }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Animated.View style={[styles.mapContainer, { height: mapAnimatedHeight }]}>
        {location ? (
          <MapView
            ref={mapRef}
            style={styles.map}
            showsUserLocation={true}
            customMapStyle={isNightTime ? darkMapStyle : []} 
            initialRegion={{ latitude: location.coords.latitude, longitude: location.coords.longitude, latitudeDelta: 0.015, longitudeDelta: 0.015 }}
            onPress={(e) => {
              setSelectedLocation(e.nativeEvent.coordinate);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); 
            }}
          >
            {selectedLocation && (
              <>
                <Marker coordinate={selectedLocation} pinColor="orange" />
                <Circle center={selectedLocation} radius={radius} fillColor="rgba(255, 165, 0, 0.2)" strokeColor="rgba(255, 165, 0, 0.5)" />
              </>
            )}
            {destinations.map((dest) => (
              <View key={dest.id}>
                <Marker coordinate={{ latitude: dest.latitude, longitude: dest.longitude }} pinColor={dest.is_active === 1 ? "blue" : "gray"} />
                <Circle center={{ latitude: dest.latitude, longitude: dest.longitude }} radius={dest.radius_meters} fillColor={dest.is_active === 1 ? "rgba(0, 123, 255, 0.2)" : "rgba(128, 128, 128, 0.2)"} strokeColor={dest.is_active === 1 ? "rgba(0, 123, 255, 0.5)" : "rgba(128, 128, 128, 0.5)"} />
              </View>
            ))}
          </MapView>
        ) : (
          <View style={[styles.loadingMap, { backgroundColor: isNightTime ? '#242f3e' : '#E0E0E0' }]}>
            <ActivityIndicator size="large" color="#007BFF" />
            <Text style={{ marginTop: 10, color: isNightTime ? '#AAA' : '#666', fontWeight: 'bold' }}>Buscando satélites...</Text>
            <TouchableOpacity onPress={forceMapLoad} style={{ marginTop: 20, backgroundColor: '#FF3B30', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}>
              <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Pular e Abrir Mapa</Text>
            </TouchableOpacity>
          </View>
        )}

        {hasActiveDestination && (
          <View style={[styles.accuracyBadge, { backgroundColor: isNightTime ? '#333' : '#FFF' }]}>
            <MaterialIcons 
              name={isHighAccuracy ? "gps-fixed" : "battery-charging-full"} 
              size={18} 
              color={isHighAccuracy ? "#FF3B30" : "#34C759"} 
            />
            <Text style={[styles.accuracyBadgeText, { color: isHighAccuracy ? "#FF3B30" : "#34C759" }]}>
              {isHighAccuracy ? "Sinal GPS: Alta Precisão" : "Sinal GPS: Economia"}
            </Text>
          </View>
        )}

        {location && (
          <TouchableOpacity style={[styles.centerButton, { backgroundColor: isNightTime ? '#333' : '#FFF' }]} onPress={centerOnMe}>
            <MaterialIcons name="my-location" size={24} color={isNightTime ? "#4da6ff" : "#007BFF"} />
          </TouchableOpacity>
        )}

        <View style={[styles.searchBarContainer, { backgroundColor: isNightTime ? '#333' : '#FFF' }]}>
          <TextInput 
            style={[styles.searchInput, { color: isNightTime ? '#FFF' : '#000' }]} 
            placeholder="Pesquise ou toque no mapa..." 
            placeholderTextColor={isNightTime ? '#AAA' : '#888'}
            value={searchQuery} 
            onChangeText={setSearchQuery} 
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={{ paddingHorizontal: 10, justifyContent: 'center' }}>
              <MaterialIcons name="close" size={20} color={isNightTime ? "#AAA" : "#888"} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={handleSearchAddress} style={styles.searchButton}>
            {isSearching ? <ActivityIndicator color="#FFF" /> : <MaterialIcons name="search" size={24} color="#FFF" />}
          </TouchableOpacity>
        </View>
      </Animated.View>

      <BottomPanel 
        isNightTime={isNightTime}
        isPanelExpanded={isPanelExpanded}
        togglePanel={togglePanel}
        radius={radius}
        setRadius={setRadius}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
        vibrationEnabled={vibrationEnabled}
        setVibrationEnabled={setVibrationEnabled}
        title={title}
        setTitle={setTitle}
        contactPhone={contactPhone}             
        setContactPhone={setContactPhone}       
        contactMessage={contactMessage}         
        setContactMessage={setContactMessage}   
        handleSave={handleSave}
        destinations={destinations}
        handleToggleActive={handleToggleActive}
        handleDelete={handleDelete}
        handleShare={handleShareLocation}       // 📍 PASSANDO A FUNÇÃO DE COMPARTILHAR AQUI
        isModalVisible={isModalVisible}         
        setIsModalVisible={setIsModalVisible}   
      />

      <StatusBar style={isNightTime ? "light" : "dark"} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapContainer: { width: '100%' }, 
  map: { ...StyleSheet.absoluteFillObject },
  loadingMap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  searchBarContainer: { position: 'absolute', top: 50, left: 15, right: 15, flexDirection: 'row', borderRadius: 8, elevation: 5, padding: 5, alignItems: 'center' },
  searchInput: { flex: 1, height: 40, paddingHorizontal: 15 },
  searchButton: { backgroundColor: '#007BFF', width: 40, height: 40, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  centerButton: { position: 'absolute', bottom: 40, right: 15, padding: 10, borderRadius: 30, elevation: 5 }, 
  accuracyBadge: { position: 'absolute', top: 110, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84 },
  accuracyBadgeText: { marginLeft: 6, fontSize: 13, fontWeight: 'bold' }
});