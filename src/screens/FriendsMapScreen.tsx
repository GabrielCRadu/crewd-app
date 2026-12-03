import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import HeaderLogo from '../components/HeaderLogo';
import Avatar from '../components/Avatar';
import GradientButton from '../components/GradientButton';
import SegmentedControl from '../components/SegmentedControl';
import CategoryChips from '../components/events/CategoryChips';
import EventsMap from '../components/events/EventsMap';
import { useEvents } from '../hooks/useEvents';
import type { CategoryId } from '../types/events';
import { addDistance, isUpcomingOrLive, matchesCategories, sortByDate } from '../utils/eventFilters';
import { useFriendsOnMap } from '../hooks/useFriendsOnMap';
import { useLocationVisibility } from '../hooks/useLocationVisibility';
import { useNow } from '../hooks/useNow';
import { useUserLocation } from '../hooks/useUserLocation';
import { findPersonByName } from '../services/peopleService';
import { appearance, colors, onThemeChange } from '../theme/colors';
import { type } from '../theme/typography';
import { cardShadow } from '../theme/shadows';
import { darkMapStyle } from '../theme/mapStyle';
import { glass, radii } from '../theme/shape';
import { formatDistance } from '../utils/distance';
import { tr } from '../i18n';

type Mode = 'friends' | 'events';

const ZOOM_DELTA = 0.04;

/**
 * Tab-ul Hartă (vezi docs/layout-guide.md), cu două moduri:
 * - Prieteni: prietenii pe hartă + cardul prietenului selectat;
 * - Evenimente: harta cu afișe mutată din tab-ul Evenimente (EventsMap), cu filtrul de categorii.
 */
export default function FriendsMapScreen() {
  // Tab-ul e preîncărcat (swipe între tab-uri): harta grea se montează doar cât e vizibil (audit).
  const focused = useIsFocused();
  const location = useUserLocation();
  const mapRef = useRef<MapView>(null);
  const [mode, setMode] = useState<Mode>('events');
  const navigation = useNavigation<BottomTabNavigationProp<Record<string, object | undefined>>>();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useLocationVisibility();

  // Aceleași evenimente ca în tab-ul Evenimente (Firestore, sau mock fără config); doar cele încă neterminate.
  const { events: allEvents } = useEvents(location.coords);
  // Modul Evenimente: ca harta din tab-ul Evenimente (din categoriile alese, cu distanța până la tine).
  const [categoryIds, setCategoryIds] = useState<CategoryId[]>([]);
  // Ora curentă, la fiecare minut: evenimentele terminate dispar de pe hartă cât stai pe ecran (ca în EventsScreen).
  const now = useNow();
  const events = useMemo(
    () =>
      sortByDate(
        addDistance(allEvents, location.coords).filter(
          (e) => isUpcomingOrLive(e, now.getTime()) && matchesCategories(e, categoryIds),
        ),
      ),
    [allEvents, location.coords, categoryIds, now],
  );
  // Prietenii (încă mock, vezi src/services/friendsMapService.ts). Până alegi pe cineva, cardul îl arată pe primul.
  const friends = useFriendsOnMap(location.coords, allEvents);
  const selected = friends.find((f) => f.id === selectedId) ?? friends[0] ?? null;

  // Nu există încă mesaje private: „Scrie-i” deschide lista de chat-uri.
  const openChats = () => navigation.navigate('Chats', { screen: 'ChatsHome' });
  const openEvent = (eventId: string) =>
    navigation.navigate('Events', { screen: 'EventDetails', params: { eventId }, initial: false });

  // Tab-ul Hartă nu are stivă proprie: profilul prietenului se deschide în stiva tab-ului Profil.
  const openFriendProfile = (name: string) => {
    const person = findPersonByName(name);
    if (person) navigation.navigate('Profile', { screen: 'PersonProfile', params: { personId: person.id }, initial: false });
  };

  // „Locația mea e vizibilă pentru prieteni”: în cardul prietenului selectat sau, fără prieteni pe hartă, în cardul gol.
  const visibilityRow = (
    <View style={styles.visibilityRow}>
      <Text style={styles.visibilityText}>{tr('Locația mea e vizibilă pentru prieteni')}</Text>
      <Switch
        value={isVisible}
        onValueChange={setIsVisible}
        trackColor={{ true: colors.primary, false: colors.cardStrong }}
        thumbColor={colors.text}
      />
    </View>
  );

  // Când aflăm locația reală, mutăm harta acolo.
  useEffect(() => {
    mapRef.current?.animateToRegion({ ...location.coords, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA }, 500);
  }, [location.coords.latitude, location.coords.longitude]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <HeaderLogo label={tr('Hartă')} />
        <SegmentedControl
          options={[
            { value: 'events', label: tr('Evenimente') },
            { value: 'friends', label: tr('Prieteni') },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>

      {mode === 'events' ? (
        <>
          <CategoryChips selected={categoryIds} onChange={setCategoryIds} />
          <EventsMap
            events={events}
            userLocation={location.coords}
            showUserLocation={location.status === 'granted'}
            onOpenEvent={openEvent}
          />
        </>
      ) : !focused ? (
        <View style={styles.mapWrap} />
      ) : (
      <View style={styles.mapWrap}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={{ ...location.coords, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA }}
          showsUserLocation={false}
          showsMyLocationButton={false}
          toolbarEnabled={false}
          userInterfaceStyle={appearance.scheme}
          customMapStyle={appearance.isDark ? darkMapStyle : undefined}
        >
          {/* Poziția mea: doar când avem locația reală (altfel `coords` e centrul orașului). */}
          {location.status === 'granted' ? (
            <Marker coordinate={location.coords} anchor={{ x: 0.5, y: 0.5 }} zIndex={1} tracksViewChanges={false}>
              <View style={styles.meMarker}>
                <View style={styles.meDot} />
                <Text style={styles.friendLabel}>{tr('Tu')}</Text>
              </View>
            </Marker>
          ) : null}
          {friends.map((f) => (
            // Fără redesenare continuă (audit: ~25/s); cheia include selecția, ca marcajul mărit să se refacă o dată.
            <Marker
              key={`${f.id}-${selected?.id === f.id ? 'on' : 'off'}`}
              coordinate={f.coordinate}
              onPress={() => setSelectedId(f.id)}
              tracksViewChanges={false}
            >
              <View style={styles.friendMarker}>
                <Avatar name={f.name} size={selected?.id === f.id ? 46 : 38} />
                <Text style={styles.friendLabel}>{f.name}</Text>
              </View>
            </Marker>
          ))}
        </MapView>

        {selected ? (
          <View style={styles.card}>
            {/* Avatarul și numele deschid profilul prietenului */}
            <Pressable
              onPress={() => openFriendProfile(selected.name)}
              style={({ pressed }) => [styles.cardTop, pressed && styles.cardTopPressed]}
            >
              <Avatar name={selected.name} size={44} />
              <View style={styles.cardText}>
                <Text style={styles.cardName}>
                  {tr('{name} · la {distance}', { name: selected.name, distance: formatDistance(selected.distanceKm) })}
                </Text>
                <Text style={styles.cardStatus}>{selected.status}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Pressable>
            <View style={styles.cardButtons}>
              <Pressable
                onPress={openChats}
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
              >
                <Text style={styles.buttonText}>{tr('Scrie-i')}</Text>
              </Pressable>
              <GradientButton
                label={tr('Vezi evenimentul')}
                compact
                style={styles.buttonCta}
                disabled={!selected.eventId}
                onPress={selected.eventId ? () => openEvent(selected.eventId!) : undefined}
              />
            </View>
            <View style={styles.separator} />
            {visibilityRow}
          </View>
        ) : (
          // Niciun prieten pe hartă (ex. conturile reale, fără locații încă): mesajul și comutatorul locației tale.
          <View style={styles.card}>
            <Text style={styles.cardStatus}>{tr('Niciun prieten nu își arată locația acum.')}</Text>
            <View style={styles.separator} />
            {visibilityRow}
          </View>
        )}
      </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 12 },
    mapWrap: { flex: 1, backgroundColor: colors.backgroundAlt },
    friendMarker: { alignItems: 'center', gap: 2 },
    meMarker: { alignItems: 'center', gap: 2 },
    meDot: {
      width: 18,
      height: 18,
      borderRadius: radii.pill,
      backgroundColor: colors.primary,
      borderWidth: 3,
      borderColor: colors.text,
    },
    friendLabel: {
      color: colors.text,
      backgroundColor: colors.surface,
      fontSize: 11,
      fontWeight: '600',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: radii.pill,
      overflow: 'hidden',
    },
    card: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 16,
      padding: 16,
      gap: 14,
      borderRadius: radii.card,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      ...cardShadow,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    cardTopPressed: { opacity: 0.7 },
    cardText: { flex: 1, gap: 2 },
    cardName: { color: colors.text, fontSize: 17, fontWeight: '600' },
    cardStatus: { color: colors.muted, fontSize: 13 },
    cardButtons: { flexDirection: 'row', gap: 10 },
    button: { ...glass, flex: 1, alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: radii.pill },
    buttonPressed: { backgroundColor: colors.cardStrong },
    buttonText: { color: colors.text, fontWeight: '500' },
    buttonCta: { flex: 1 },
    separator: { height: 1, backgroundColor: colors.border },
    visibilityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    visibilityText: { flex: 1, color: colors.muted, fontSize: 13 },
  });
let styles = makeStyles();
// Stilurile se refac când se schimbă tema (Setări → Temă).
onThemeChange(() => {
  styles = makeStyles();
});
