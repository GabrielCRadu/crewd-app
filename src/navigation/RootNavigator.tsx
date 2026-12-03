import { useState } from 'react';
import type { ComponentProps, ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  getFocusedRouteNameFromRoute,
} from '@react-navigation/native';
import type { NavigationState, Theme } from '@react-navigation/native';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import type { MaterialTopTabBarProps } from '@react-navigation/material-top-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import EventsNavigator from './EventsNavigator';
import FriendsMapScreen from '../screens/FriendsMapScreen';
import ChatsNavigator from './ChatsNavigator';
import ProfileNavigator from './ProfileNavigator';
import CompleteProfileScreen from '../screens/CompleteProfileScreen';
import EventReminders from '../components/EventReminders';
import FriendRequestPopup from '../components/FriendRequestPopup';
import InviteLinkHandler from '../components/InviteLinkHandler';
import GradientButton from '../components/GradientButton';
import Logo from '../components/Logo';
import LogoSplash from '../components/LogoSplash';
import { useAuth } from '../context/AuthContext';
import { ChatActivityProvider, useChatActivity } from '../context/ChatActivity';
import { navigationRef } from './navigationRef';
import { getPerson } from '../services/peopleService';
import { appearance, colors, onThemeChange } from '../theme/colors';
import { AuthNavigator, OnboardingNavigator } from './AuthNavigator';
import { tr } from '../i18n';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Tab-urile de jos se pot și trage stânga / dreapta (ca paginile): navigatorul „material top tabs”
 * cu bara pusă jos (`tabBarPosition="bottom"`) și bara noastră (MainTabBar), la fel ca înainte.
 */
const Tab = createMaterialTopTabNavigator();

/**
 * Tab-urile pe care nu se schimbă tab-ul trăgând. Hartă nu e aici: când degetul e pe hartă,
 * harta oprește singură tragerea paginii (react-native-maps cere asta pe Android), așa că
 * deasupra hărții (titlu, comutator) și sub ea (cardurile) poți trage, iar pe hartă o muți.
 */
const NO_SWIPE_TABS: string[] = [];

/** Tema navigării, după tema activă a aplicației (src/theme/colors.ts); se calculează la randare. */
function navigationTheme(): Theme {
  const baseTheme = appearance.isDark ? DarkTheme : DefaultTheme;
  return {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.text,
      border: colors.border,
    },
  };
}

/** Ecranele care se deschid peste tab-uri și ascund bara de jos (vezi docs/layout-guide.md). */
const FULLSCREEN_ROUTES = ['ChatRoom', 'EventDetails', 'RateEvent', 'PersonProfile', 'EditProfile', 'FriendsList', 'EventGroups', 'ProposeGroup', 'PersonFriends', 'DirectChat', 'GroupDetails', 'MemberProfile', 'PublicProfile', 'UserProfile', 'Settings', 'PrivacyPolicy', 'Terms'];

/** Evenimente · Hartă · Chat · Profil (Descoperă a fost scos: recomandările sunt grupulețele de la evenimente). Primul tab e cel implicit. */
const TABS: {
  name: string;
  title: string;
  component: ComponentType;
  icon: IconName;
  iconActive: IconName;
}[] = [
  { name: 'Events', title: 'Evenimente', component: EventsNavigator, icon: 'calendar-outline', iconActive: 'calendar' },
  { name: 'Map', title: 'Hartă', component: FriendsMapScreen, icon: 'location-outline', iconActive: 'location' },
  { name: 'Chats', title: 'Chat', component: ChatsNavigator, icon: 'chatbubble-outline', iconActive: 'chatbubble' },
  { name: 'Profile', title: 'Profil', component: ProfileNavigator, icon: 'person-outline', iconActive: 'person' },
];

/** Ultima stare a navigării (vezi `onStateChange`): se refolosește după schimbarea limbii. */
let savedNavigationState: NavigationState | undefined;

/** Navigarea din afara ecranelor (ex. notificarea de cerere de prietenie). */
// navigationRef e în src/navigation/navigationRef.ts (folosit și de logo-ul din bara de sus).

/** Deschide profilul unei persoane în tab-ul Profil (cu profilul tău dedesubt, pentru „înapoi”). */
function openPersonProfile(personId: string) {
  if (!navigationRef.isReady()) return;
  // Persoanele de test au profilul lor; conturile reale, profilul complet (UserProfile).
  if (getPerson(personId)) {
    navigationRef.navigate('Profile', { screen: 'PersonProfile', params: { personId }, initial: false });
  } else {
    navigationRef.navigate('Profile', { screen: 'UserProfile', params: { uid: personId }, initial: false });
  }
}

/** Fișa publică a cuiva (din codul lui QR). */
function openPublicProfile(username: string) {
  if (navigationRef.isReady()) {
    navigationRef.navigate('Profile', { screen: 'PublicProfile', params: { username }, initial: false });
  }
}

/** Deschide un eveniment (ex. din reamintire), cu lista de evenimente dedesubt pentru „înapoi”. */
function openEvent(eventId: string) {
  if (navigationRef.isReady()) {
    navigationRef.navigate('Events', { screen: 'EventDetails', params: { eventId }, initial: false });
  }
}

/** Deschide lista de prieteni (cererile primite sunt sus). */
function openFriendRequests() {
  if (navigationRef.isReady()) {
    navigationRef.navigate('Profile', { screen: 'FriendsList', initial: false });
  }
}

/**
 * Ecranele pe care stă butonul mic cu cererile de prietenie: cele principale, unde colțul din
 * dreapta sus e liber. (Pe Profil colțul e ocupat de codul QR și „Editează”.)
 */
const REQUESTS_PILL_ROUTES = ['EventsHome', 'Map', 'ChatsHome'];

/**
 * Alege ce vede utilizatorul după starea sesiunii (src/context/AuthContext.tsx):
 * se verifică sesiunea → login / creare cont → onboarding → tab-uri.
 */
export default function RootNavigator() {
  const { status, error, retry, signOut } = useAuth();
  // Ecranul curent (pornim pe Evenimente, primul tab), ca să știm unde arătăm butonul de cereri.
  const [routeName, setRouteName] = useState('EventsHome');
  const updateRoute = () => setRouteName(navigationRef.getCurrentRoute()?.name ?? 'EventsHome');
  // Ținem minte unde ești, ca după schimbarea limbii (care redesenează tot) să rămâi pe același ecran.
  const onStateChange = (state: NavigationState | undefined) => {
    savedNavigationState = state;
    updateRoute();
  };

  return (
    <NavigationContainer
      theme={navigationTheme()}
      ref={navigationRef}
      initialState={savedNavigationState}
      onReady={updateRoute}
      onStateChange={onStateChange}
    >
      {status === 'ready' ? (
        <>
          {/* Ultimele mesaje și necititele din chat, pentru lista de chat-uri și bulina de pe tab-ul Chat */}
          <ChatActivityProvider>
            <MainTabs />
          </ChatActivityProvider>
          {/* Cererile de prietenie: notificarea mare, apoi butonul mic cu numărul lor */}
          <FriendRequestPopup
            onOpenProfile={openPersonProfile}
            onOpenRequests={openFriendRequests}
            showPill={REQUESTS_PILL_ROUTES.includes(routeName)}
          />
          {/* Reamintirile cu o oră înainte de evenimentele la care ești înscris */}
          <EventReminders onOpenEvent={openEvent} />
        </>
      ) : status === 'signedOut' ? (
        <AuthNavigator />
      ) : status === 'needsProfile' ? (
        <OnboardingNavigator />
      ) : status === 'needsCompletion' ? (
        <CompleteProfileScreen />
      ) : (
        <LoadingScreen error={error} onRetry={retry} onSignOut={signOut} />
      )}
      {/* Linkurile de invitație (codul QR de pe profil): montat mereu, ca să supraviețuiască înregistrării */}
      <InviteLinkHandler onOpenProfile={openPersonProfile} onOpenPublic={openPublicProfile} />
    </NavigationContainer>
  );
}

/** Cât timp verificăm sesiunea salvată și încărcăm profilul. */
function LoadingScreen({ error, onRetry, onSignOut }: { error: string | null; onRetry: () => void; onSignOut: () => void }) {
  return (
    <View style={styles.loading}>
      {error ? (
        <View style={styles.loadingError}>
          <Logo height={44} />
          <Text style={styles.loadingText}>{error}</Text>
          <GradientButton label={tr('Încearcă din nou')} icon="refresh" onPress={onRetry} compact />
          <Pressable onPress={onSignOut} hitSlop={8}>
            <Text style={styles.loadingLink}>{tr('Ieși din cont')}</Text>
          </Pressable>
        </View>
      ) : (
        <LogoSplash />
      )}
    </View>
  );
}

/** Înălțimea barei de jos, fără zona de siguranță a telefonului (standardul React Navigation e ~49). */
const TAB_BAR_HEIGHT = 64;

/** Cele 4 tab-uri ale aplicației (după login și onboarding). */
function MainTabs() {
  return (
    <Tab.Navigator
      tabBarPosition="bottom"
      tabBar={(props) => <MainTabBar {...props} />}
      screenOptions={{ lazy: true, lazyPreloadDistance: 1, sceneStyle: { backgroundColor: colors.background } }}
    >
      {TABS.map((t) => (
        <Tab.Screen
          key={t.name}
          name={t.name}
          component={t.component}
          options={({ route }) => ({
            title: tr(t.title),
            // Tragi doar pe ecranele principale: nu pe Hartă și nu pe ecranele deschise peste tab-uri.
            swipeEnabled:
              !NO_SWIPE_TABS.includes(t.name) &&
              !FULLSCREEN_ROUTES.includes(getFocusedRouteNameFromRoute(route) ?? ''),
          })}
        />
      ))}
    </Tab.Navigator>
  );
}

/**
 * Bara de jos: iconița (în pastilă când e activă) și eticheta, pentru fiecare tab.
 * Se ascunde pe ecranele care se deschid peste tab-uri (FULLSCREEN_ROUTES).
 */
function MainTabBar({ state, navigation }: MaterialTopTabBarProps) {
  const insets = useSafeAreaInsets();
  const { unreadGroupIds, unreadDmIds } = useChatActivity();
  const chatUnread = unreadGroupIds.length > 0 || unreadDmIds.length > 0;
  const focusedTab = state.routes[state.index];
  if (focusedTab && FULLSCREEN_ROUTES.includes(getFocusedRouteNameFromRoute(focusedTab) ?? '')) return null;

  return (
    // Bara de jos mai înaltă: înălțimea noastră + zona de siguranță (bara de gesturi / butoanele telefonului).
    <View style={[styles.tabBar, { height: TAB_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom + 6 }]}>
      {state.routes.map((route, index) => {
        const tab = TABS.find((t) => t.name === route.name);
        if (!tab) return null;
        const focused = state.index === index;
        const color = focused ? colors.text : colors.faint;
        // Bulina nu e anunțată separat (e în interiorul butonului), așa că intră în eticheta tab-ului.
        const unread = tab.name === 'Chats' && chatUnread;
        const onPress = () => {
          // Ca la tab-urile obișnuite: apăsat din nou pe tab-ul activ, stiva lui revine la început.
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={unread ? `${tr(tab.title)}, ${tr('Mesaje necitite')}` : tr(tab.title)}
            style={styles.tabBarItem}
          >
            <View style={[styles.iconPill, focused && styles.iconPillActive]}>
              <Ionicons name={focused ? tab.iconActive : tab.icon} size={20} color={color} />
              {/* Bulina: ai mesaje necitite (grupuri sau directe) */}
              {unread ? <View style={styles.unreadDot} /> : null}
            </View>
            <Text style={[styles.tabLabel, { color }]}>{tr(tab.title)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, padding: 32, backgroundColor: colors.background },
    loadingError: { alignItems: 'center', gap: 16 },
    loadingText: { color: colors.muted, fontSize: 15, textAlign: 'center' },
    loadingLink: { color: colors.faint, fontSize: 13, textDecorationLine: 'underline' },
    tabBar: {
      flexDirection: 'row',
      backgroundColor: colors.background,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 8,
    },
    tabBarItem: { flex: 1, alignItems: 'center', gap: 4 },
    tabLabel: { fontSize: 11, fontWeight: '500' },
    // `overflow: hidden`: pe Android, fără el, fundalul pastilei active ieșea cu colțuri drepte.
    iconPill: { width: 48, height: 28, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    iconPillActive: { backgroundColor: colors.cardStrong },
    unreadDot: {
      position: 'absolute',
      top: 2,
      right: 10,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.text,
      borderWidth: 1.5,
      borderColor: colors.background,
    },
  });
let styles = makeStyles();
// Stilurile se refac când se schimbă tema (Setări → Temă).
onThemeChange(() => {
  styles = makeStyles();
});
