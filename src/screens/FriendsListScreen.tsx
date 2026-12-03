import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Avatar from '../components/Avatar';
import GlassIconButton from '../components/GlassIconButton';
import { showFriendActionError } from '../components/friendActionError';
import { allProfileTags, useAuth } from '../context/AuthContext';
import { useFriends } from '../hooks/useFriends';
import { usePublicProfiles } from '../hooks/usePublicProfiles';
import type { ProfileStackParamList } from '../navigation/profileTypes';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  idsWithStatus,
  unblockPerson,
} from '../services/friendsService';
import { commonTags, getPerson } from '../services/peopleService';
import { colors, onThemeChange } from '../theme/colors';
import { type } from '../theme/typography';
import { glass, radii } from '../theme/shape';
import type { Person } from '../types/social';
import type { PublicProfile } from '../types/user';
import { personFromPublic } from '../utils/publicProfile';
import { tr, trPlural } from '../i18n';

type Props = NativeStackScreenProps<ProfileStackParamList, 'FriendsList'>;

/** Persoanele cu o anumită relație (de test sau conturi reale), în ordinea alfabetică a numelui. */
function peopleOf(ids: string[], real: Record<string, PublicProfile | null>): Person[] {
  return ids
    .map((id) => getPerson(id) ?? personFromPublic(id, real[id]))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Prietenii tăi: sus cererile primite (Acceptă / Refuză), apoi prietenii,
 * apoi cererile trimise (Anulează), apoi cei blocați (Deblochează). Un rând deschide profilul persoanei.
 */
export default function FriendsListScreen({ navigation }: Props) {
  const friends = useFriends();
  const { profile } = useAuth();
  const myTags = useMemo(() => allProfileTags(profile), [profile]);

  // Conturile reale din listă (cele care nu sunt persoane de test): numele și poza din profilul lor public.
  // Și cei blocați: altfel n-ar avea nume în secțiunea „Blocați” (singurul loc de unde îi poți debloca).
  const realIds = Object.keys(friends).filter((id) => !getPerson(id));
  const real = usePublicProfiles(realIds);
  const incoming = peopleOf(idsWithStatus(friends, 'incoming'), real);
  const accepted = peopleOf(idsWithStatus(friends, 'friends'), real);
  const outgoing = peopleOf(idsWithStatus(friends, 'outgoing'), real);
  const blocked = peopleOf(idsWithStatus(friends, 'blocked'), real);

  const openPerson = (personId: string) =>
    getPerson(personId) ? navigation.navigate('PersonProfile', { personId }) : navigation.navigate('UserProfile', { uid: personId });

  const subtitle = (p: Person) => {
    const shared = commonTags(p, myTags).length;
    return [p.age, p.city, shared > 0 ? trPlural(shared, '{n} tag comun', '{n} tag-uri comune') : null].filter(Boolean).join(' · ');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <GlassIconButton icon="chevron-back" onPress={() => navigation.goBack()} />
        <Text style={styles.title}>{tr('Prieteni')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {incoming.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{tr('Cereri de prietenie · {n}', { n: incoming.length })}</Text>
            {incoming.map((p) => (
              <View key={p.id} style={[styles.row, styles.requestRow]}>
                <PersonInfo person={p} subtitle={subtitle(p)} onPress={() => openPerson(p.id)} />
                <View style={styles.requestActions}>
                  <Pressable
                    onPress={() => acceptFriendRequest(p.id).catch(showFriendActionError)}
                    style={({ pressed }) => [styles.acceptButton, pressed && styles.pressedLight]}
                  >
                    <Text style={styles.acceptText}>{tr('Acceptă')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => declineFriendRequest(p.id).catch(showFriendActionError)}
                    style={({ pressed }) => [styles.declineButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.declineText}>{tr('Refuză')}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{tr('Prietenii tăi · {n}', { n: accepted.length })}</Text>
          {accepted.length === 0 ? (
            <Text style={styles.muted}>{tr('Încă nu ai prieteni. Adaugă oamenii cunoscuți la evenimente din profilul lor.')}</Text>
          ) : (
            accepted.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => openPerson(p.id)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <PersonInfo person={p} subtitle={subtitle(p)} />
                <Ionicons name="chevron-forward" size={18} color={colors.faint} />
              </Pressable>
            ))
          )}
        </View>

        {outgoing.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{tr('Cereri trimise')}</Text>
            {outgoing.map((p) => (
              <View key={p.id} style={styles.row}>
                <PersonInfo person={p} subtitle={tr('Așteaptă răspuns')} onPress={() => openPerson(p.id)} />
                <Pressable onPress={() => cancelFriendRequest(p.id).catch(showFriendActionError)} hitSlop={8}>
                  <Text style={styles.link}>{tr('Anulează')}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* Cei blocați: doar aici îi poți debloca (nu apar nicăieri altundeva în aplicație) */}
        {blocked.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{tr('Blocați')}</Text>
            {blocked.map((p) => (
              <View key={p.id} style={styles.row}>
                <PersonInfo person={p} subtitle={tr('Blocat')} />
                <Pressable onPress={() => unblockPerson(p.id).catch(showFriendActionError)} hitSlop={8}>
                  <Text style={styles.link}>{tr('Deblochează')}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Avatarul, numele și o linie dedesubt; opțional apăsabil (deschide profilul). */
function PersonInfo({ person, subtitle, onPress }: { person: Person; subtitle: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.info}>
      <Avatar name={person.name} size={46} photoUrl={person.photoUrl} />
      <View style={styles.infoText}>
        <Text style={styles.name} numberOfLines={1}>
          {person.name}
        </Text>
        <Text style={styles.muted} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
    title: { ...type.screenTitle, flex: 1, fontSize: 28 },
    content: { padding: 20, paddingTop: 8, paddingBottom: 32, gap: 24 },
    section: { gap: 10 },
    sectionTitle: { ...type.label },
    row: {
      ...glass,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: radii.card,
    },
    requestRow: { flexWrap: 'wrap' },
    info: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 180 },
    infoText: { flex: 1, gap: 2 },
    name: { fontSize: 16, fontWeight: '600', color: colors.text },
    muted: { fontSize: 13, color: colors.muted },
    requestActions: { flexDirection: 'row', gap: 8 },
    acceptButton: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.pill, backgroundColor: colors.text },
    acceptText: { color: colors.onLight, fontWeight: '600' },
    declineButton: { ...glass, paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.pill },
    declineText: { color: colors.text, fontWeight: '500' },
    pressed: { backgroundColor: colors.cardStrong },
    pressedLight: { opacity: 0.85 },
    link: { color: colors.muted, fontSize: 14, textDecorationLine: 'underline' },
  });
let styles = makeStyles();
// Stilurile se refac când se schimbă tema (Setări → Temă).
onThemeChange(() => {
  styles = makeStyles();
});
