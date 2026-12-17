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

export default function ReceiptVerifyScreen() {
  const { accentColor } = useDriverAuth();
  const [stationName, setStationName] = useState('');
  const [fuelType, setFuelType] = useState<'PMS' | 'AGO'>('PMS');
  const [amountNgn, setAmountNgn] = useState('');
  const [liters, setLiters] = useState('');
  const [odometerKm, setOdometerKm] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [odometerPhoto, setOdometerPhoto] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const capturePhoto = async (target: 'receipt' | 'odometer', fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera Permission', 'Please allow camera access to snap receipts.');
          return;
        }
      }
      const launcher = fromCamera
        ? ImagePicker.launchCameraAsync
        : ImagePicker.launchImageLibraryAsync;

      const res = await launcher({
        mediaTypes: ['images'],
        quality: 0.45,
        base64: true,
      });

      if (!res.canceled && res.assets?.[0]?.base64) {
        const dataUrl = `data:image/jpeg;base64,${res.assets[0].base64}`;
        if (target === 'receipt') setReceiptPhoto(dataUrl);
        else setOdometerPhoto(dataUrl);
      }
    } catch (err: any) {
      Alert.alert('Photo Error', err?.message || 'Could not capture photo.');
    }
  };

  const handleSubmit = async () => {
    const amt = Number(amountNgn.replace(/,/g, ''));
    if (!amt || amt < 500) {
      Alert.alert('Invalid Amount', 'Please enter a valid refuel amount (at least ₦500).');
      return;
    }
    if (!receiptPhoto && !odometerPhoto) {
      Alert.alert('Photo Required', 'Please snap at least the pump receipt or odometer photo.');
      return;
    }

    try {
      setSubmitting(true);
      let latitude: number | undefined;
      let longitude: number | undefined;
      try {
        const locPerm = await Location.requestForegroundPermissionsAsync();
        if (locPerm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
        }
      } catch {
        // GPS is best-effort
      }

      const res = await driverApi.submitReceipt({
        stationName: stationName.trim() || 'Partner Filling Station',
        fuelType,
        amountNgn: amt,
        liters: liters ? Number(liters) : undefined,
        odometerKm: odometerKm ? Number(odometerKm) : undefined,
        receiptPhoto: receiptPhoto || undefined,
        odometerPhoto: odometerPhoto || undefined,
        latitude,
        longitude,
        notes: notes.trim() || undefined,
      });

      Alert.alert('Success', res.message);
      setStationName('');
      setAmountNgn('');
      setLiters('');
      setOdometerKm('');
      setNotes('');
      setReceiptPhoto(null);
      setOdometerPhoto(null);
    } catch (err: any) {
      Alert.alert('Submission Failed', err?.message || 'Could not verify receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.eyebrow, { color: accentColor }]}>EARN +20 LOYALTY POINTS</Text>
        <Text style={styles.title}>Verify Fuel Receipt</Text>
        <Text style={styles.sub}>
          Snap your filling station receipt and dashboard odometer right after fueling to verify the
          card swipe and earn year-end reward points.
        </Text>

        {/* Fuel Type Toggle */}
        <Text style={styles.label}>Fuel Type</Text>
        <View style={styles.toggleRow}>
          {(['PMS', 'AGO'] as const).map((ft) => (
            <TouchableOpacity
              key={ft}
              onPress={() => setFuelType(ft)}
              style={[
                styles.toggleBtn,
                fuelType === ft && { borderColor: accentColor, backgroundColor: '#fff7ed' },
              ]}
            >
              <Text
                style={[
                  styles.toggleText,
                  fuelType === ft && { color: accentColor, fontWeight: '700' },
                ]}
              >
                {ft === 'PMS' ? 'PMS (Petrol)' : 'AGO (Diesel)'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Filling Station Name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. TotalEnergies Lekki Phase 1"
          placeholderTextColor="#94a3b8"
          value={stationName}
          onChangeText={setStationName}
        />

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Amount Paid (₦) *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 45000"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={amountNgn}
              onChangeText={setAmountNgn}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Litres Dispensed</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 48.5"
              placeholderTextColor="#94a3b8"
              keyboardType="decimal-pad"
              value={liters}
              onChangeText={setLiters}
            />
          </View>
        </View>

        <Text style={styles.label}>Current Odometer (km)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 128450"
          placeholderTextColor="#94a3b8"
          keyboardType="numeric"
          value={odometerKm}
          onChangeText={setOdometerKm}
        />

        {/* Photo Capture Section */}
        <Text style={[styles.label, { marginTop: 14 }]}>1. Pump Receipt Photo *</Text>
        <View style={styles.photoRow}>
          <TouchableOpacity
            style={styles.photoBtn}
            onPress={() => capturePhoto('receipt', true)}
          >
            <Ionicons name="camera-outline" size={20} color="#0f172a" />
            <Text style={styles.photoBtnText}>Snap Receipt</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.photoBtn}
            onPress={() => capturePhoto('receipt', false)}
          >
            <Ionicons name="images-outline" size={20} color="#0f172a" />
            <Text style={styles.photoBtnText}>Gallery</Text>
          </TouchableOpacity>
        </View>
        {receiptPhoto ? <Image source={{ uri: receiptPhoto }} style={styles.preview} /> : null}

        <Text style={[styles.label, { marginTop: 14 }]}>2. Dashboard Odometer Photo (Optional)</Text>
        <View style={styles.photoRow}>
          <TouchableOpacity
            style={styles.photoBtn}
            onPress={() => capturePhoto('odometer', true)}
          >
            <Ionicons name="speedometer-outline" size={20} color="#0f172a" />
            <Text style={styles.photoBtnText}>Snap Odometer</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.photoBtn}
            onPress={() => capturePhoto('odometer', false)}
          >
            <Ionicons name="images-outline" size={20} color="#0f172a" />
            <Text style={styles.photoBtnText}>Gallery</Text>
          </TouchableOpacity>
        </View>
        {odometerPhoto ? <Image source={{ uri: odometerPhoto }} style={styles.preview} /> : null}

        <Text style={[styles.label, { marginTop: 14 }]}>Notes (Optional)</Text>
        <TextInput
          style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
          placeholder="Any station issue or pump note..."
          placeholderTextColor="#94a3b8"
          multiline
          value={notes}
          onChangeText={setNotes}
        />

        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: accentColor }, submitting && { opacity: 0.7 }]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitText}>Submit &amp; Claim +20 Points</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 2 },
  sub: { fontSize: 13, color: '#64748b', marginTop: 4, marginBottom: 18, lineHeight: 19 },
  label: { fontSize: 12.5, fontWeight: '600', color: '#334155', marginBottom: 6, marginTop: 10 },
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
  row2: { flexDirection: 'row', gap: 10 },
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
  photoRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  photoBtnText: { fontSize: 13.5, fontWeight: '600', color: '#0f172a' },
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
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  submitText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
});
