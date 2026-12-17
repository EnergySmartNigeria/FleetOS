import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useDriverAuth } from '../context/DriverAuthContext';
import { driverApi, type DriverRewardsResponse } from '../services/api';

export default function RewardsScreen() {
  const { accentColor } = useDriverAuth();
  const [data, setData] = useState<DriverRewardsResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await driverApi.getRewards();
      setData(res);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        <Text style={[styles.eyebrow, { color: accentColor }]}>
          {data?.year || new Date().getFullYear()} DRIVER LOYALTY PROGRAM
        </Text>
        <Text style={styles.title}>Year-End Rewards</Text>

        {/* Points Hero */}
        <View style={styles.heroCard}>
          <Text style={styles.heroPoints}>{(data?.annualPoints ?? 0).toLocaleString()} pts</Text>
          <Text style={styles.heroTier}>{data?.tier || 'Bronze'} Tier</Text>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${data?.progressPct ?? 0}%`, backgroundColor: accentColor },
              ]}
            />
          </View>
          <Text style={styles.heroHint}>
            {data?.nextTier
              ? `Earn ${Math.max(0, (data.nextThreshold || 500) - (data.annualPoints || 0))} more points to reach ${data.nextTier} Tier for bigger year-end rewards.`
              : 'You reached Platinum — eligible for top End-of-Year Driver Rewards!'}
          </Text>
        </View>

        {/* How to Earn */}
        <Text style={styles.sectionTitle}>How to Earn Points</Text>
        <View style={styles.card}>
          <View style={styles.ruleRow}>
            <Text style={styles.ruleName}>Verified Fuel Receipt + Odometer</Text>
            <Text style={[styles.rulePts, { color: accentColor }]}>+20 pts</Text>
          </View>
          <View style={styles.ruleRow}>
            <Text style={styles.ruleName}>Station Pump Price Report</Text>
            <Text style={[styles.rulePts, { color: '#0d9488' }]}>+15 pts</Text>
          </View>
          <View style={[styles.ruleRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.ruleName}>Daily Pre-Trip Inspection</Text>
            <Text style={[styles.rulePts, { color: '#2563eb' }]}>+10 pts</Text>
          </View>
        </View>

        {/* Company Leaderboard */}
        <Text style={styles.sectionTitle}>Company Leaderboard</Text>
        <View style={styles.card}>
          {!data?.leaderboard || data.leaderboard.length === 0 ? (
            <Text style={styles.empty}>No points recorded yet — submit a receipt or price to take #1!</Text>
          ) : (
            data.leaderboard.map((row) => (
              <View
                key={row.driverId}
                style={[styles.ruleRow, row.isMe && { backgroundColor: '#f8fafc', marginHorizontal: -14, paddingHorizontal: 14 }]}
              >
                <Text style={styles.ruleName}>
                  #{row.rank}  {row.driverName} {row.isMe ? '(You)' : ''}
                </Text>
                <Text style={styles.rulePts}>{row.points.toLocaleString()} pts</Text>
              </View>
            ))
          )}
        </View>

        {/* Points Ledger */}
        <Text style={styles.sectionTitle}>Points History</Text>
        <View style={styles.card}>
          {!data?.ledger || data.ledger.length === 0 ? (
            <Text style={styles.empty}>Your earned points will appear here immediately.</Text>
          ) : (
            data.ledger.map((item) => (
              <View key={item.id} style={styles.ruleRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.ledgerDesc}>{item.description}</Text>
                  <Text style={styles.ledgerDate}>
                    {new Date(item.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <Text style={[styles.rulePts, { color: '#059669' }]}>+{item.points}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 18, paddingBottom: 36 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 2, marginBottom: 14 },
  heroCard: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  heroPoints: { fontSize: 32, fontWeight: '800', color: '#ffffff' },
  heroTier: { fontSize: 15, fontWeight: '700', color: '#5eead4', marginTop: 2 },
  track: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 99,
    marginTop: 14,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 99 },
  heroHint: { fontSize: 12, color: '#cbd5e1', marginTop: 10, lineHeight: 17 },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 6,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 16,
  },
  ruleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  ruleName: { fontSize: 13.5, fontWeight: '600', color: '#0f172a' },
  rulePts: { fontSize: 13.5, fontWeight: '800', color: '#0f172a' },
  ledgerDesc: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  ledgerDate: { fontSize: 11.5, color: '#64748b', marginTop: 2 },
  empty: { paddingVertical: 16, fontSize: 13, color: '#64748b' },
});
