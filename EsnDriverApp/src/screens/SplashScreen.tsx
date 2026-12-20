import React, { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface SplashScreenProps {
  onFinish: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const riseAnim = useRef(new Animated.Value(10)).current;
  const logoScale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 950,
        useNativeDriver: true,
      }),
      Animated.timing(riseAnim, {
        toValue: 0,
        duration: 950,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 65,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(onFinish, 7000);
    return () => clearTimeout(timer);
  }, [fadeAnim, riseAnim, logoScale, onFinish]);

  return (
    <Pressable style={styles.flex} onPress={onFinish}>
      {/* Disney+-style velvety vertical gradient in ESN Logo Palette (no arch) */}
      <LinearGradient
        colors={['#120504', '#2c0a07', '#7a1c0b', '#c93a0e']}
        locations={[0, 0.44, 0.78, 1]}
        style={styles.container}
      >
        <View style={styles.centerGlow} />

        <Animated.View
          style={[
            styles.logoBlock,
            {
              opacity: fadeAnim,
              transform: [{ translateY: riseAnim }, { scale: logoScale }],
            },
          ]}
        >
          <Image
            source={require('../../assets/esn.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.subWord}>DRIVER</Text>
        </Animated.View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  centerGlow: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(251, 146, 60, 0.14)',
  },
  logoBlock: {
    alignItems: 'center',
  },
  logoImage: {
    width: 196,
    height: 88,
  },
  subWord: {
    marginTop: 14,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 4.5,
    color: 'rgba(254, 240, 138, 0.88)',
  },
});
