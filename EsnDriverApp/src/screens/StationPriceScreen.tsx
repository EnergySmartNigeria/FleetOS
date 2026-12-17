import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useDriverAuth } from '../context/DriverAuthContext';
import { driverApi } from '../services/api';

const BRANDS = ['TotalEnergies', 'NNPC', 'Mobil', 'Conoil', 'MRS', 'Oando', 'Ardova', 'Rainoil'];

export default function StationPriceScreen() {
  const { driver } = useDriverAuth();
  const [brand, setBrand] = useState('TotalEnergies');
  const [stationName, setStationName] = useState('');
  const [fuelType, setFuelType] = useState<'PMS' | 'AGO'>('PMS');
  const [pricePerLiter, setPricePerLiter] = useState('');
  const [pumpPhoto, setPumpPhoto] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const snapBoard = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera Permission', 'Please allow camera access to snap the pump price board.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.45,
      base64: true,
    });
    if (!res.canceled && res.assets?.[0]?.base64) {
      setPumpPhoto(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  };

  const handleSubmit = async () => {
    const price = Number(pricePerLiter.replace(/,/g, ''));
    if (!stationName.trim()) {
      Alert.alert('Station Name', 'Enter the filling station name or area (e.g. Total Ikeja).');
      return;
    }
    if (!price || price < 200 || price > 5000) {
      Alert.alert('Invalid Price', 'Enter a valid price per litre (₦200 – ₦5,000).');
      return;
    }

    try {
      setSubmitting(true);
      let latitude: number | undefined;
      let longitude: number | undefined;
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
        }
      } catch {
        // non-blocking
      }

      const res = await driverApi.submitStationPrice({
        stationName: stationName.trim(),
        brand,
        region: driver?.region || 'Lagos',
        fuelType,
        pricePerLiter: price,
        pumpPhoto: pumpPhoto || undefined,
        latitude,
        longitude,
      });

      Alert.alert('Price Reported', res.message);
      setStationName('');
      setPricePerLiter('');
      setPumpPhoto(null);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to submit station price.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>EARN +15 LOYALTY POINTS</Text>
        <Text style={styles.title}>Report Station Pump Price</Text>
        <Text style={styles.sub}>
          Share the current PMS or AGO pump price at any filling station you visit. Every verified
          station report earns +15 points toward your year-end reward.
        </Text>

        <Text style={styles.label}>Station Brand</Text>
        <View style={styles.brandGrid}>
          {BRANDS.map((b) => (
            <TouchableOpacity
              key={b}
              onPress={() => setBrand(b)}
              style={[
                styles.brandBtn,
                brand === b && { borderColor: '#0d9488', backgroundColor: '#f0fdfa' },
              ]}
            >
              <Text style={[styles.brandText, brand === b && { color: '#0f766e', fontWeight: '700' }]}>
                {b}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Station Location / Branch *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. NNPC Mega Station, Ojota"
          placeholderTextColor="#94a3b8"
          value={stationName}
          onChangeText={setStationName}
        />

        <Text style={styles.label}>Fuel Product</Text>
        <View style={styles.toggleRow}>
          {(['PMS', 'AGO'] as const).map((ft) => (
            <TouchableOpacity
              key={ft}
              onPress={() => setFuelType(ft)}
              style={[
                styles.toggleBtn,
                fuelType === ft && { borderColor: '#0d9488', backgroundColor: '#f0fdfa' },
              ]}
            >
              <Text style={[styles.toggleText, fuelType === ft && { color: '#0f766e', fontWeight: '700' }]}>
                {ft === 'PMS' ? 'PMS (Petrol)' : 'AGO (Diesel)'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Pump Price per Litre (₦) *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 925"
          placeholderTextColor="#94a3b8"
          keyboardType="decimal-pad"
          value={pricePerLiter}
          onChangeText={setPricePerLiter}
        />

        <Text style={styles.label}>Pump Display / Price Board Photo (Recommended)</Text>
        <TouchableOpacity style={styles.cameraBtn} onPress={snapBoard}>
          <Ionicons name="camera-outline" size={20} color="#0f172a" />
          <Text style={styles.cameraText}>Snap Pump Price Board</Text>
        </TouchableOpacity>
        {pumpPhoto ? <Image source={{ uri: pumpPhoto }} style={styles.preview} /> : null}

        <TouchableOpacity
          style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitText}>Submit Price &amp; Claim +15 Points</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: '#0d9488' },
  title: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 2 },
  sub: { fontSize: 13, color: '#64748b', marginTop: 4, marginBottom: 16, lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: '600', color: '#334155', marginBottom: 6, marginTop: 12 },
  brandGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  brandBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  brandText: { fontSize: 12.5, color: '#475569', fontWeight: '600' },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: '#0f172a',
  },
  toggleRow: { flexDirection: 'row', gap: 10 },
  toggleBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  toggleText: { fontSize: 13.5, color: '#475569', fontWeight: '600' },
  cameraBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  cameraText: { fontSize: 13.5, fontWeight: '600', color: '#0f172a' },
  preview: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  submitBtn: {
    marginTop: 22,
    backgroundColor: '#0d9488',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  submitText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
});
