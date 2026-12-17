import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useDriverAuth } from '../context/DriverAuthContext';
import { driverApi, type DriverHomeResponse } from '../services/api';

export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const { driver, isLite, accentColor, signOut } = useDriverAuth();
  const [home, setHome] = useState<DriverHomeResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRefreshing(true);
      const data = await driverApi.getHome();
      setHome(data);
    } catch {
      // non-blocking
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const veh = home?.vehicle;
  const loyalty = home?.loyalty;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        {/* Top Greeting */}
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.eyebrow, { color: accentColor }]}>
              {isLite ? 'FLEETOS LITE DRIVER' : 'FLEETOS DRIVER'}
            </Text>
            <Text style={styles.greeting}>Hi, {driver?.firstName || driver?.fullName}</Text>
            <Text style={styles.company}>{driver?.companyName}</Text>
          </View>
          <TouchableOpacity onPress={signOut} style={styles.logoutBtn}>
            <Ionicons name="log-out-outline" size={20} color="#475569" />
          </TouchableOpacity>
        </View>

        {/* Annual Loyalty Points Banner */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => navigation.navigate('Rewards')}
          style={[styles.loyaltyCard, { backgroundColor: '#0f172a' }]}
        >
          <View style={styles.loyaltyTop}>
            <View>
              <Text style={styles.loyaltyLabel}>{home?.year || new Date().getFullYear()} REWARDS WALLET</Text>
              <Text style={styles.loyaltyPoints}>
                {(loyalty?.annualPoints ?? 0).toLocaleString()} pts
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.tierText, { color: isLite ? '#5eead4' : '#fdba74' }]}>
                {loyalty?.tier || 'Bronze'} Tier
              </Text>
              <Text style={styles.tierSub}>
                {loyalty?.nextTier
                  ? `${Math.max(0, (loyalty.nextThreshold || 500) - (loyalty.annualPoints || 0))} pts to ${loyalty.nextTier}`
                  : 'Top Year-End Tier Unlocked'}
              </Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${loyalty?.progressPct ?? 0}%`, backgroundColor: accentColor },
              ]}
            />
          </View>
        </TouchableOpacity>

        {/* Quick Actions Grid */}
        <Text style={styles.sectionTitle}>Earn Points &amp; Daily Actions</Text>
        <View style={styles.grid}>
          {!isLite && (
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => navigation.navigate('Receipt')}
            >
              <Ionicons name="receipt-outline" size={24} color={accentColor} />
              <Text style={styles.actionTitle}>Verify Fuel Receipt</Text>
              <Text style={[styles.actionPoints, { color: accentColor }]}>+20 pts per refuel</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => navigation.navigate('Prices')}
          >
            <Ionicons name="pricetag-outline" size={24} color="#0d9488" />
            <Text style={styles.actionTitle}>Report Pump Price</Text>
            <Text style={[styles.actionPoints, { color: '#0d9488' }]}>+15 pts per station</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            onPress={() => navigation.navigate('Safety')}
          >
            <Ionicons name="checkmark-done-outline" size={24} color="#2563eb" />
            <Text style={styles.actionTitle}>Pre-Trip Check</Text>
            <Text style={[styles.actionPoints, { color: '#2563eb' }]}>
              {home?.preTripDoneToday ? 'Done today ✓' : '+10 pts daily'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}
            onPress={() => navigation.navigate('Safety', { openSos: true })}
          >
            <Ionicons name="warning-outline" size={24} color="#dc2626" />
            <Text style={[styles.actionTitle, { color: '#991b1b' }]}>Breakdown / Tow SOS</Text>
            <Text style={[styles.actionPoints, { color: '#dc2626' }]}>Instant GPS dispatch</Text>
          </TouchableOpacity>
        </View>

        {/* Assigned Vehicle Card */}
        <Text style={styles.sectionTitle}>Assigned Vehicle</Text>
        <View style={styles.vehicleCard}>
          {veh ? (
            <>
              <View style={styles.vehicleHeader}>
                <View>
                  <Text style={styles.plate}>{veh.plateNumber}</Text>
                  <Text style={styles.vehicleMeta}>
                    {[veh.make, veh.model, veh.year].filter(Boolean).join(' ') || 'Company Vehicle'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.fuelBig}>
                    {veh.fuelLevelPct != null ? `${Math.round(veh.fuelLevelPct)}%` : '—'}
                  </Text>
                  <Text style={styles.fuelSub}>Tank Level</Text>
                </View>
              </View>

              <View style={styles.metricsRow}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Odometer</Text>
                  <Text style={styles.metricValue}>
                    {Math.round(veh.currentMileage || 0).toLocaleString()} km
                  </Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>Speed Limit</Text>
                  <Text style={styles.metricValue}>{veh.speedLimit} km/h</Text>
                </View>
                {!isLite && veh.card ? (
                  <View style={styles.metricBox}>
                    <Text style={styles.metricLabel}>Card Balance</Text>
                    <Text style={styles.metricValue}>
                      ₦{Math.round(veh.card.balance || 0).toLocaleString()}
                    </Text>
                  </View>
                ) : null}
              </View>
            </>
          ) : (
            <Text style={styles.emptyText}>No vehicle assigned yet. Contact your Fleet Manager.</Text>
          )}
        </View>

        {/* Recent Verified Receipts */}
        {home?.recentReceipts && home.recentReceipts.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Recent Verified Receipts</Text>
            <View style={styles.listCard}>
              {home.recentReceipts.map((r) => (
                <View key={r.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>{r.stationName}</Text>
                    <Text style={styles.listSub}>
                      {r.fuelType} · ₦{Math.round(r.amountNgn).toLocaleString()}
                    </Text>
                  </View>
                  <Text style={[styles.listPts, { color: '#059669' }]}>
                    {r.pointsAwarded > 0 ? `+${r.pointsAwarded} pts` : 'Logged'}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 32 },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  greeting: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 2 },
  company: { fontSize: 13, color: '#64748b', marginTop: 1 },
  logoutBtn: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loyaltyCard: { borderRadius: 16, padding: 18, marginBottom: 20 },
  loyaltyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  loyaltyLabel: { fontSize: 10.5, fontWeight: '700', color: '#94a3b8', letterSpacing: 0.8 },
  loyaltyPoints: { fontSize: 28, fontWeight: '800', color: '#ffffff', marginTop: 4 },
  tierText: { fontSize: 15, fontWeight: '700' },
  tierSub: { fontSize: 11.5, color: '#cbd5e1', marginTop: 2 },
  progressTrack: {
    height: 7,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 99,
    marginTop: 14,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 99 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 10,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  actionCard: {
    width: '48.3%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  actionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginTop: 10 },
  actionPoints: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  vehicleCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  vehicleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  plate: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  vehicleMeta: { fontSize: 12.5, color: '#64748b', marginTop: 2 },
  fuelBig: { fontSize: 22, fontWeight: '800', color: '#0d9488' },
  fuelSub: { fontSize: 11, color: '#64748b' },
  metricsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
    gap: 12,
  },
  metricBox: { flex: 1 },
  metricLabel: { fontSize: 11, color: '#64748b' },
  metricValue: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginTop: 2 },
  emptyText: { fontSize: 13, color: '#64748b' },
  listCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 14,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  listTitle: { fontSize: 13.5, fontWeight: '700', color: '#0f172a' },
  listSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  listPts: { fontSize: 12.5, fontWeight: '700' },
});
