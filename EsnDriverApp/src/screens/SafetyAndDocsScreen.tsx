import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useDriverAuth } from '../context/DriverAuthContext';
import { driverApi } from '../services/api';

const CHECKLIST_ITEMS = [
  { key: 'tires', label: 'Tires & Spare Tire OK' },
  { key: 'brakes', label: 'Brakes & Handbrake Responsive' },
  { key: 'lights', label: 'Headlights, Brake & Signal Lights' },
  { key: 'fluids', label: 'Engine Oil & Coolant Levels' },
  { key: 'safetyKit', label: 'Fire Extinguisher & C-Caution' },
];

const FAULT_TYPES = ['Engine Breakdown', 'Flat Tire', 'Battery / Electrical', 'Overheating', 'Accident', 'Out of Fuel'];

export default function SafetyAndDocsScreen() {
  const { driver, accentColor } = useDriverAuth();
  const [checks, setChecks] = useState<Record<string, boolean>>({
    tires: true,
    brakes: true,
    lights: true,
    fluids: true,
    safetyKit: true,
  });
  const [defectNotes, setDefectNotes] = useState('');
  const [savingPreTrip, setSavingPreTrip] = useState(false);

  const [faultType, setFaultType] = useState('Engine Breakdown');
  const [sosNotes, setSosNotes] = useState('');
  const [sendingSos, setSendingSos] = useState(false);

  const toggleCheck = (key: string) => {
    setChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePreTrip = async () => {
    try {
      setSavingPreTrip(true);
      const hasDefect = Object.values(checks).some((v) => !v) || defectNotes.trim().length > 0;
      const res = await driverApi.submitPreTrip({
        checklist: checks,
        hasDefect,
        defectNotes: defectNotes.trim() || undefined,
      });
      Alert.alert('Pre-Trip Logged', res.message);
      setDefectNotes('');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not submit pre-trip check.');
    } finally {
      setSavingPreTrip(false);
    }
  };

  const handleSos = async () => {
    try {
      setSendingSos(true);
      let latitude: number | undefined;
      let longitude: number | undefined;
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
        }
      } catch {
        // non-blocking
      }

      const res = await driverApi.submitSos({
        faultType,
        severity: faultType === 'Accident' ? 'CRITICAL' : 'HIGH',
        description: sosNotes.trim() || undefined,
        latitude,
        longitude,
      });
      Alert.alert('SOS Dispatched', res.message);
      setSosNotes('');
    } catch (err: any) {
      Alert.alert('SOS Error', err?.message || 'Could not dispatch SOS.');
    } finally {
      setSendingSos(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* 1. Breakdown & Tow Truck SOS */}
        <View style={styles.sosCard}>
          <Text style={styles.sosEyebrow}>ROADSIDE EMERGENCY</Text>
          <Text style={styles.sosTitle}>Breakdown &amp; Tow Truck SOS</Text>
          <Text style={styles.sosSub}>
            Sends your live GPS coordinates &amp; vehicle plate directly to your Fleet Manager and
            ESN Tow/Mechanic dispatch.
          </Text>

          <View style={styles.faultWrap}>
            {FAULT_TYPES.map((ft) => (
              <TouchableOpacity
                key={ft}
                onPress={() => setFaultType(ft)}
                style={[
                  styles.faultBtn,
                  faultType === ft && { borderColor: '#dc2626', backgroundColor: '#fee2e2' },
                ]}
              >
                <Text style={[styles.faultText, faultType === ft && { color: '#991b1b', fontWeight: '700' }]}>
                  {ft}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            style={styles.input}
            placeholder="Describe what happened or landmark..."
            placeholderTextColor="#94a3b8"
            value={sosNotes}
            onChangeText={setSosNotes}
          />

          <TouchableOpacity
            style={[styles.sosBtn, sendingSos && { opacity: 0.7 }]}
            onPress={handleSos}
            disabled={sendingSos}
          >
            {sendingSos ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.sosBtnText}>Send Emergency SOS + Live GPS</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* 2. Daily Pre-Trip Check */}
        <View style={styles.card}>
          <Text style={[styles.eyebrow, { color: accentColor }]}>EARN +10 POINTS DAILY</Text>
          <Text style={styles.cardTitle}>30-Second Pre-Trip Check</Text>
          {CHECKLIST_ITEMS.map((item) => {
            const ok = Boolean(checks[item.key]);
            return (
              <TouchableOpacity
                key={item.key}
                style={styles.checkRow}
                onPress={() => toggleCheck(item.key)}
              >
                <Ionicons
                  name={ok ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={ok ? '#059669' : '#94a3b8'}
                />
                <Text style={styles.checkLabel}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
          <TextInput
            style={[styles.input, { marginTop: 10 }]}
            placeholder="Any defect or issue to flag? (optional)"
            placeholderTextColor="#94a3b8"
            value={defectNotes}
            onChangeText={setDefectNotes}
          />
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: accentColor }, savingPreTrip && { opacity: 0.7 }]}
            onPress={handlePreTrip}
            disabled={savingPreTrip}
          >
            {savingPreTrip ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryBtnText}>Submit Pre-Trip Check (+10 pts)</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* 3. Checkpoint Document Wallet */}
        <View style={styles.card}>
          <Text style={styles.eyebrow}>OFFLINE CHECKPOINT WALLET</Text>
          <Text style={styles.cardTitle}>Driver Credentials</Text>
          <View style={styles.docRow}>
            <Text style={styles.docLabel}>Driver Name</Text>
            <Text style={styles.docVal}>{driver?.fullName}</Text>
          </View>
          <View style={styles.docRow}>
            <Text style={styles.docLabel}>License Number</Text>
            <Text style={styles.docVal}>{driver?.licenseNumber || 'On file'}</Text>
          </View>
          <View style={styles.docRow}>
            <Text style={styles.docLabel}>License Expiry</Text>
            <Text style={styles.docVal}>{driver?.licenseExpiry || 'Active'}</Text>
          </View>
          <View style={[styles.docRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.docLabel}>Region / Hub</Text>
            <Text style={styles.docVal}>{driver?.region || 'Lagos'}</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36, gap: 16 },
  sosCard: {
    backgroundColor: '#fff5f5',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 16,
    padding: 16,
  },
  sosEyebrow: { fontSize: 10.5, fontWeight: '700', color: '#dc2626', letterSpacing: 1 },
  sosTitle: { fontSize: 18, fontWeight: '800', color: '#7f1d1d', marginTop: 2 },
  sosSub: { fontSize: 12.5, color: '#991b1b', marginTop: 4, marginBottom: 12, lineHeight: 18 },
  faultWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  faultBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#ffffff',
  },
  faultText: { fontSize: 12, color: '#7f1d1d', fontWeight: '600' },
  sosBtn: {
    marginTop: 12,
    backgroundColor: '#dc2626',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  sosBtnText: { color: '#ffffff', fontSize: 14.5, fontWeight: '700' },
  card: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 16,
  },
  eyebrow: { fontSize: 10.5, fontWeight: '700', color: '#64748b', letterSpacing: 1 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a', marginTop: 2, marginBottom: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  checkLabel: { fontSize: 13.5, color: '#1e293b', fontWeight: '500' },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  primaryBtn: {
    marginTop: 14,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  docRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  docLabel: { fontSize: 13, color: '#64748b' },
  docVal: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
});
