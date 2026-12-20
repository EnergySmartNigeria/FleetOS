import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { DriverAuthProvider, useDriverAuth } from './src/context/DriverAuthContext';
import SplashScreen from './src/screens/SplashScreen';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import ReceiptVerifyScreen from './src/screens/ReceiptVerifyScreen';
import StationPriceScreen from './src/screens/StationPriceScreen';
import RewardsScreen from './src/screens/RewardsScreen';
import SafetyAndDocsScreen from './src/screens/SafetyAndDocsScreen';

const Tab = createBottomTabNavigator();

function RootNavigator() {
  const { driver, isRestoring, isLite, accentColor } = useDriverAuth();
  const [showSplash, setShowSplash] = useState(true);

  if (showSplash) {
    return (
      <>
        <StatusBar style="light" />
        <SplashScreen onFinish={() => setShowSplash(false)} />
      </>
    );
  }

  if (isRestoring) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f6f5f2' }}>
        <ActivityIndicator size="large" color="#ea580c" />
      </View>
    );
  }

  if (!driver) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: accentColor,
          tabBarInactiveTintColor: '#64748b',
          tabBarStyle: {
            borderTopColor: '#e2e8f0',
            backgroundColor: '#ffffff',
            height: 60,
            paddingBottom: 6,
            paddingTop: 4,
          },
          tabBarIcon: ({ color, size }) => {
            let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
            if (route.name === 'Home') iconName = 'home-outline';
            else if (route.name === 'Receipt') iconName = 'receipt-outline';
            else if (route.name === 'Prices') iconName = 'pricetag-outline';
            else if (route.name === 'Rewards') iconName = 'trophy-outline';
            else if (route.name === 'Safety') iconName = 'shield-checkmark-outline';
            return <Ionicons name={iconName} size={size} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} />
        {!isLite && (
          <Tab.Screen
            name="Receipt"
            component={ReceiptVerifyScreen}
            options={{ tabBarLabel: 'Receipt' }}
          />
        )}
        <Tab.Screen
          name="Prices"
          component={StationPriceScreen}
          options={{ tabBarLabel: 'Prices' }}
        />
        <Tab.Screen name="Rewards" component={RewardsScreen} />
        <Tab.Screen name="Safety" component={SafetyAndDocsScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <DriverAuthProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </DriverAuthProvider>
  );
}
