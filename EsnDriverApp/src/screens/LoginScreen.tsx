import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useDriverAuth } from '../context/DriverAuthContext';

export default function LoginScreen() {
  const { signIn } = useDriverAuth();
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!identifier.trim() || !pin.trim()) {
      setError('Enter your registered email or phone number and PIN.');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await signIn(identifier.trim(), pin.trim());
    } catch (err: any) {
      setError(err?.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>ENERGY SMART NIGERIA</Text>
          <Text style={styles.title}>FleetOS Driver</Text>
          <Text style={styles.subtitle}>
            Verify fueling receipts, report pump prices, complete pre-trip checks, and earn
            year-end loyalty rewards.
          </Text>
        </View>

        <View style={styles.card}>
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Email or Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. driver@company.com or 08012345678"
            placeholderTextColor="#94a3b8"
            autoCapitalize="none"
            keyboardType="email-address"
            value={identifier}
            onChangeText={setIdentifier}
            editable={!loading}
          />

          <Text style={[styles.label, { marginTop: 14 }]}>Driver PIN / Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Last 6 digits of phone or assigned PIN"
            placeholderTextColor="#94a3b8"
            secureTextEntry
            value={pin}
            onChangeText={setPin}
            editable={!loading}
          />

          <TouchableOpacity
            style={[styles.button, loading && { opacity: 0.7 }]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.buttonText}>Sign In</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>
          Accounts are provisioned by your Fleet Manager. Need help? Contact ESN Support.
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f6f5f2' },
  container: { flex: 1, justifyContent: 'center', padding: 24 },
  header: { marginBottom: 24 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#ea580c',
    marginBottom: 6,
  },
  title: { fontSize: 30, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#52525b', lineHeight: 20 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e4e4e7',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: { color: '#b91c1c', fontSize: 13, fontWeight: '600' },
  label: { fontSize: 12.5, fontWeight: '600', color: '#27272a', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d8',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  button: {
    marginTop: 20,
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  footer: {
    marginTop: 22,
    textAlign: 'center',
    fontSize: 12,
    color: '#71717a',
    lineHeight: 18,
  },
});
