import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar, setStatusBarStyle } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { auth } from './firebase-config';
import { onAuthStateChanged } from 'firebase/auth';
import * as Notifications from 'expo-notifications';
import { getCurrentUser } from './services/authService';
import { configureNotificationHandling, registerForPushNotifications } from './services/pushNotificationService';
import { colors, usesFestiveTheme } from './constants/theme';
import { watchThemeExpiry } from './utils/themeExpiry';
import { ROLES, USER_STATUS, NATIONAL_WOMENS_BOARD, NATIONAL_YOUTH_BOARD, NATIONAL_SUNDAY_SCHOOL_BOARD } from './constants/config';
import { UserContext } from './context/UserContext';
import { NotificationsProvider, useNotifications } from './context/NotificationsContext';
import NotificationToastHost from './components/NotificationToastHost';
import { tabBadge } from './utils/badge';
import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import HomeScreen from './screens/HomeScreen';
import GivingScreen from './screens/GivingScreen';
import ProfileScreen from './screens/ProfileScreen';
import MediaScreen from './screens/MediaScreen';
import DistrictsScreen from './screens/DistrictsScreen';

import EventsScreen from './screens/EventsScreen';
import PrayerWallScreen from './screens/PrayerWallScreen';
import AdminScreen from './screens/AdminScreen';
import NationalBoardScreen from './screens/NationalBoardScreen';
import DocumentsScreen from './screens/DocumentsScreen';
import MyEventsScreen from './screens/MyEventsScreen';
import MyPrayerRequestsScreen from './screens/MyPrayerRequestsScreen';
import NotificationsScreen from './screens/NotificationsScreen';
import StoreScreen from './screens/StoreScreen';
import MyOrdersScreen from './screens/MyOrdersScreen';
import AdminMerchItemsScreen from './screens/AdminMerchItemsScreen';
import AdminEventsScreen from './screens/AdminEventsScreen';
import RegisterAttendeeScreen from './screens/RegisterAttendeeScreen';
import MyAttendeesScreen from './screens/MyAttendeesScreen';
import AdminBroadcastScreen from './screens/AdminBroadcastScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Lets the push-tap handler below navigate from outside the navigator tree.
const navigationRef = createNavigationContainerRef();

// React Navigation paints its own grey behind screens (visible as a flash while
// screens slide), so the festive theme tells it to use white. Undefined keeps
// the library default, i.e. the original theme is untouched.
const navigationTheme = usesFestiveTheme
  ? {
      ...DefaultTheme,
      colors: {
        ...DefaultTheme.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.textPrimary,
        border: colors.border,
        notification: colors.red,
      },
    }
  : undefined;

// Most festive screens open with an evergreen header, so the status bar draws
// white. These open on a white area instead and need dark content.
const WHITE_TOP_SCREENS = new Set(['PrayerWall', 'SignIn', 'Register']);

const syncStatusBar = () => {
  if (!usesFestiveTheme) return;
  setStatusBarStyle(WHITE_TOP_SCREENS.has(navigationRef.getCurrentRoute()?.name) ? 'dark' : 'light');
};

configureNotificationHandling();

const TAB_ICONS = { Home: '🏠', Media: '📺', Giving: '💝', Districts: '🗺', PrayerWall: '🙏', Profile: '👤', SignIn: '🔑' };

const tabBarScreenOptions = (insets) => ({ route }) => ({
  headerShown: false,
  tabBarActiveTintColor: colors.accent,
  tabBarInactiveTintColor: colors.textSecondary,
  tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
  tabBarBadgeStyle: { backgroundColor: colors.red, color: colors.white, fontSize: 11, fontWeight: '800' },
  tabBarStyle: {
    borderTopWidth: 1,
    borderTopColor: colors.tabBarBorder,
    backgroundColor: colors.tabBar,
    paddingBottom: insets.bottom || 8,
    paddingTop: 8,
    height: 60 + (insets.bottom || 0),
  },
  tabBarIcon: () => (
    <Text style={{ fontSize: 18 }}>{TAB_ICONS[route.name] || '📱'}</Text>
  ),
});

// Full tabs for authenticated members, leaders and admins
function AppTabs() {
  const insets = useSafeAreaInsets();
  // The Home tab carries the unread count, so it shows on every tab.
  const { unreadCount } = useNotifications();
  return (
    <Tab.Navigator screenOptions={tabBarScreenOptions(insets)}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Home', tabBarBadge: tabBadge(unreadCount) }} />
      <Tab.Screen name="Media" component={MediaScreen} options={{ tabBarLabel: 'Media' }} />
      <Tab.Screen name="Giving" component={GivingScreen} options={{ tabBarLabel: 'Give' }} />
      <Tab.Screen name="Districts" component={DistrictsScreen} options={{ tabBarLabel: 'Districts' }} />
      <Tab.Screen name="PrayerWall" component={PrayerWallScreen} options={{ tabBarLabel: 'Prayer' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
}

// Limited tabs for visitors — public content only
const SignInPromptScreen = ({ navigation }) => {
  const { onLogout } = React.useContext(UserContext);
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background, padding: 32 }}>
      <Text style={{ fontSize: 40, marginBottom: 16 }}>🔑</Text>
      <Text style={{ fontSize: 20, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, textAlign: 'center' }}>Sign In for Full Access</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary, textAlign: 'center', marginBottom: 32 }}>
        Create an account or sign in to access the Prayer Wall, Districts, and your Profile.
      </Text>
      <TouchableOpacity
        onPress={() => onLogout()}
        style={{ backgroundColor: colors.blue, borderRadius: 8, paddingVertical: 14, paddingHorizontal: 40, marginBottom: 12 }}
      >
        <Text style={{ color: colors.white, fontWeight: '700', fontSize: 15 }}>Sign In</Text>
      </TouchableOpacity>
    </View>
  );
};

function VisitorTabs() {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator screenOptions={tabBarScreenOptions(insets)}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Home' }} />
      <Tab.Screen name="Media" component={MediaScreen} options={{ tabBarLabel: 'Media' }} />
      <Tab.Screen name="Giving" component={GivingScreen} options={{ tabBarLabel: 'Give' }} />
      <Tab.Screen name="SignIn" component={SignInPromptScreen} options={{ tabBarLabel: 'Sign In' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [navReady, setNavReady] = useState(false);
  const lastNotificationResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (authUser) => {
      try {
        if (authUser) {
          const userProfile = await getCurrentUser();
          // If status changed since last login, block app access but do NOT
          // call signOut here — doing so mid-registration closes the Firestore
          // connection and leaves in-flight setDoc/addDoc awaits permanently stuck.
          // Explicit signOut happens in loginUser (status check) and handleRegister.
          if (userProfile && userProfile.status !== USER_STATUS.APPROVED) {
            setUser(null);
          } else {
            setUser(userProfile);
          }
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  // Visitors have no account to notify, so only signed-in members register.
  const canReceivePush = !!user?.uid && user.role !== ROLES.VISITOR;

  useEffect(() => {
    if (canReceivePush) registerForPushNotifications(user.uid);
  }, [canReceivePush, user?.uid]);

  // Tapping a push (from the lock screen, or the one that launched the app)
  // opens the notifications list. Held until the navigator and the member's
  // screens exist, so a cold start doesn't tap into nothing.
  useEffect(() => {
    if (!lastNotificationResponse || !navReady || !canReceivePush) return;
    if (lastNotificationResponse.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      navigationRef.navigate('Notifications');
    }
    Notifications.clearLastNotificationResponse();
  }, [lastNotificationResponse, navReady, canReceivePush]);

  // The theme is chosen once per launch. When the festive period ends while the
  // app sits in the background, reload on return so the original theme comes
  // back by itself instead of waiting for the OS to close the app.
  useEffect(() => watchThemeExpiry(), []);

  const handleLogin = useCallback((userData) => setUser(userData), []);
  const handleLogout = useCallback(() => setUser(null), []);

  if (loading) {
    return (
      <View style={styles.splash}>
        {usesFestiveTheme && <StatusBar style="light" />}
        <Image source={require('./assets/splash.png')} style={styles.splashCoin} resizeMode="contain" accessibilityLabel="PPC emblem" />
        <ActivityIndicator size="small" color={colors.white} style={{ marginTop: -24 }} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      {usesFestiveTheme && <StatusBar style="light" />}
      <UserContext.Provider value={{ user, onLogin: handleLogin, onLogout: handleLogout }}>
        <NotificationsProvider>
          <NavigationContainer
            ref={navigationRef}
            theme={navigationTheme}
            onReady={() => { setNavReady(true); syncStatusBar(); }}
            onStateChange={syncStatusBar}
          >
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              {user && user.role !== ROLES.VISITOR && (
                <Stack.Screen name="Tabs" component={AppTabs} />
              )}
              {user?.role === ROLES.VISITOR && (
                <Stack.Screen name="VisitorTabs" component={VisitorTabs} />
              )}
              {!user && <Stack.Screen name="Login" component={LoginScreen} />}
              {!user && <Stack.Screen name="Register" component={RegisterScreen} />}
              {user && <Stack.Screen name="Events" component={EventsScreen} />}
              {(user?.role === ROLES.ADMIN || user?.role === ROLES.LEADER) && <Stack.Screen name="Admin" component={AdminScreen} />}
              {(user?.role === ROLES.ADMIN || user?.role === ROLES.LEADER) && <Stack.Screen name="Documents" component={DocumentsScreen} />}
              {user?.role === ROLES.ADMIN && <Stack.Screen name="AdminMerchItems" component={AdminMerchItemsScreen} />}
              {user?.role === ROLES.ADMIN && <Stack.Screen name="AdminEvents" component={AdminEventsScreen} />}
              {(user?.role === ROLES.ADMIN || user?.role === ROLES.LEADER) && <Stack.Screen name="RegisterAttendee" component={RegisterAttendeeScreen} />}
              {(user?.role === ROLES.ADMIN || user?.role === ROLES.LEADER) && <Stack.Screen name="MyAttendees" component={MyAttendeesScreen} />}
              {user?.role === ROLES.ADMIN && <Stack.Screen name="AdminBroadcast" component={AdminBroadcastScreen} />}
              {user && <Stack.Screen name="NationalBoard" component={NationalBoardScreen} />}
              {user && (
                <Stack.Screen
                  name="NationalWomensBoard"
                  component={NationalBoardScreen}
                  initialParams={{ title: "National Women's Board", board: NATIONAL_WOMENS_BOARD }}
                />
              )}
              {user && (
                <Stack.Screen
                  name="NationalYouthBoard"
                  component={NationalBoardScreen}
                  initialParams={{ title: 'National Youth Board', board: NATIONAL_YOUTH_BOARD }}
                />
              )}
              {user && (
                <Stack.Screen
                  name="NationalSundaySchoolBoard"
                  component={NationalBoardScreen}
                  initialParams={{ title: 'National Sunday School Board', board: NATIONAL_SUNDAY_SCHOOL_BOARD }}
                />
              )}
              {user && user.role !== ROLES.VISITOR && <Stack.Screen name="MyEvents" component={MyEventsScreen} />}
              {user && user.role !== ROLES.VISITOR && <Stack.Screen name="MyPrayerRequests" component={MyPrayerRequestsScreen} />}
              {user && user.role !== ROLES.VISITOR && <Stack.Screen name="Notifications" component={NotificationsScreen} />}
              {user && user.role !== ROLES.VISITOR && <Stack.Screen name="Store" component={StoreScreen} />}
              {user && user.role !== ROLES.VISITOR && <Stack.Screen name="MyOrders" component={MyOrdersScreen} />}
            </Stack.Navigator>
          </NavigationContainer>
          <NotificationToastHost navigationRef={navigationRef} />
        </NotificationsProvider>
      </UserContext.Provider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.splash,
  },
  splashCoin: { width: 320, height: 320 },
});
