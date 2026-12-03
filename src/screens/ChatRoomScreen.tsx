import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Aurora from '../components/Aurora';
import GlassIconButton from '../components/GlassIconButton';
import GroupAvatar from '../components/GroupAvatar';
import MessageRow, { DayRow } from '../components/chat/MessageRow';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../hooks/useEvents';
import { useGroupMessages } from '../hooks/useGroupMessages';
import { useModerationTick } from '../hooks/useModerationTick';
import { useMyGroups } from '../hooks/useMyGroups';
import { useNow } from '../hooks/useNow';
import { useUserLocation } from '../hooks/useUserLocation';
import { isFirebaseConfigured } from '../lib/firebase';
import type { ChatsStackParamList } from '../navigation/chatsTypes';
import { openMemberProfile } from '../navigation/openMemberProfile';
import { chatErrorMessage, sendGroupMessage } from '../services/chatService';
import { useMarkChatRead } from '../services/chatReadState';
import { MOCK_UID } from '../services/groupsService';
import { colors, onThemeChange } from '../theme/colors';
import { glass, radii } from '../theme/shape';
import type { ChatRow } from '../types/chat';
import {
  LEFT_GROUP_MESSAGE,
  MAX_MESSAGE_LENGTH,
  authorNameFor,
  buildChatRows,
  isReadyToShow,
  chatRoomState,
  normalizeMessageText,
  withoutBlocked,
} from '../utils/chatRules';
import { formatDay, formatTime, startOfDay } from '../utils/dates';
import { groupReadKey } from '../utils/chatListRules';
import { tr, trPlural } from '../i18n';
import { useFriends } from '../hooks/useFriends';
import { idsWithStatus } from '../services/friendsService';

type Props = NativeStackScreenProps<ChatsStackParamList, 'ChatRoom'>;

/**
 * Conversația unui grup: antet (numele grupului deschide Detaliile), banner „Ne vedem”, mesajele din
 * Firestore în timp real, bara de scriere (docs/layout-guide.md, spec 2026-11-14-chat-grup-design.md).
 */
export default function ChatRoomScreen({ navigation, route }: Props) {
  const { eventId, groupId } = route.params;
  const { groups, loading } = useMyGroups();
  const { user, profile } = useAuth();
  const location = useUserLocation();
  const { events } = useEvents(location.coords);
  const [draft, setDraft] = useState('');
  const group = groups.find((g) => g.id === groupId) ?? null;
  const event = events.find((e) => e.id === eventId) ?? null;
  const uid = isFirebaseConfigured ? (user?.uid ?? null) : MOCK_UID;
  const isMember = !!uid && !!group?.memberUids.includes(uid);
  const { messages, error } = useGroupMessages(eventId, groupId, isMember);
  // Cât e deschisă, conversația e citită (pentru bulinele din lista de chat-uri).
  useMarkChatRead(groupReadKey(eventId, groupId), messages[messages.length - 1]?.createdAt);

  const members = group?.members;
  // Lista e inversată (cea mai nouă întâi), ca în orice aplicație de chat: se deschide direct jos, la ultimul
  // mesaj, fără să coboare animat, iar mesajele noi apar jos cât timp ești acolo.
  // Ziua de azi intră în calcul, ca după miezul nopții „Azi” să devină „Ieri” și cu conversația deschisă.
  const today = startOfDay(useNow()).getTime();
  // Cei pe care i-ai blocat nu-ți mai apar în chat (audit: siguranța în chatul de grup).
  const blocked = idsWithStatus(useFriends(), 'blocked');
  const blockedKey = blocked.join(',');
  // Mesajele altora apar după ce le-a verificat moderarea (sau după 60 s); timerul merge doar cât așteaptă unul.
  const waiting = messages.some((m) => !isReadyToShow(m, uid ?? '', Date.now()));
  const moderationTick = useModerationTick(waiting);
  const rows = useMemo(
    () => {
      const now = Date.now();
      const ready = withoutBlocked(messages, blocked).filter((m) => isReadyToShow(m, uid ?? '', now));
      return buildChatRows(ready, uid ?? '', members ?? {}, new Date(today)).reverse();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, uid, members, today, blockedKey, moderationTick],
  );
  const listRef = useRef<FlatList<ChatRow>>(null);

  const state = chatRoomState({ groupsLoading: loading, group, uid, messagesError: error });

  // Încă se încarcă, nu mai ești în grup, sau grupul nu s-a format: mesaj + „înapoi”, nu ecran gol.
  if (state !== 'ready' || !group || !uid) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]} edges={['top', 'bottom']}>
        {state === 'loading' ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <>
            <Text style={styles.emptyText}>
              {state === 'forming' ? tr('Chat-ul se deschide când grupul are cel puțin 3 persoane.') : tr(LEFT_GROUP_MESSAGE)}
            </Text>
            <Pressable onPress={() => navigation.goBack()} style={styles.bannerButton}>
              <Text style={styles.bannerButtonText}>{tr('Înapoi')}</Text>
            </Pressable>
          </>
        )}
      </SafeAreaView>
    );
  }

  // „Pe hartă”: deschide locul evenimentului în aplicația de hărți (Google Maps / Apple Maps).
  const openMap = () => {
    const query = event
      ? `${event.location.latitude},${event.location.longitude}`
      : encodeURIComponent(group.meetupPlace);
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
  };

  const send = () => {
    const text = normalizeMessageText(draft);
    if (!text) return;
    setDraft('');
    // Mesajul tău apare imediat (scrierea locală a Firestore); lista coboară la el, chiar dacă citeai mai sus.
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    sendGroupMessage(eventId, groupId, { uid, name: authorNameFor(group.members, uid, profile?.name ?? '') }, text).catch((e: unknown) => {
      // Textul nu se pierde: revine în câmp, ca să poți încerca din nou.
      setDraft((current) => current || text);
      // Mesajele de eroare sunt chei românești (LEFT_GROUP_MESSAGE, mesajul gol): le traducem la afișare.
      Alert.alert(tr('Mesajul nu s-a trimis'), tr(chatErrorMessage(e)));
    });
  };

  const title = event?.title ?? tr('Grup');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <GlassIconButton icon="chevron-back" size={40} onPress={() => navigation.goBack()} />
        <GroupAvatar group={group} event={event} title={title} size={38} />
        <Pressable
          style={({ pressed }) => [styles.headerText, pressed && styles.pressed]}
          onPress={() => navigation.navigate('GroupDetails', { eventId, groupId })}
          accessibilityRole="button"
          accessibilityLabel={`${title}, detaliile grupului`}
          hitSlop={6}
        >
          <View style={styles.titleRow}>
            <Text style={[styles.headerTitle, styles.titleText]} numberOfLines={1}>
              {title}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </View>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {trPlural(group.memberUids.length, '{n} persoană', '{n} persoane')}</Text>
        </Pressable>
      </View>

      <View style={styles.banner}>
        <Aurora style={StyleSheet.absoluteFill} />
        <View style={styles.bannerScrim} />
        <Ionicons name="location-outline" size={22} color={colors.text} />
        <View style={styles.bannerText}>
          <Text style={styles.bannerLabel}>{tr('NE VEDEM')}</Text>
          <Text style={styles.bannerWhen}>
            {tr('{day} la {time} · {place}', { day: formatDay(group.meetupAt), time: formatTime(group.meetupAt), place: group.meetupPlace })}
          </Text>
        </View>
        <Pressable onPress={openMap} style={styles.bannerButton}>
          <Text style={styles.bannerButtonText}>{tr('Pe hartă')}</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <FlatList
          ref={listRef}
          style={styles.flex}
          contentContainerStyle={styles.messages}
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={({ item }) =>
            item.kind === 'day' ? (
              <DayRow label={item.label} />
            ) : (
              <MessageRow row={item} onOpenAuthor={(authorUid) => openMemberProfile(navigation, authorUid, eventId, groupId)} />
            )
          }
          inverted
          keyboardShouldPersistTaps="handled"
        />

        {/* Altă eroare decât ieșirea din grup (ex. fără internet): o spunem, nu lăsăm conversația goală. */}
        {error ? <Text style={styles.errorText}>{tr(error)}</Text> : null}

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={tr('Scrie un mesaj…')}
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={MAX_MESSAGE_LENGTH}
            // Câmpul crește pe mai multe rânduri (până la ~5); Enter face rând nou, trimiți cu săgeata.
            multiline
            textAlignVertical="top"
          />
          <Pressable onPress={send} style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]}>
            <Ionicons name="arrow-up" size={22} color={colors.onLight} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    center: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
    emptyText: { color: colors.muted, fontSize: 15, textAlign: 'center' },
    errorText: { color: colors.nope, fontSize: 13, textAlign: 'center', paddingHorizontal: 16, paddingBottom: 6 },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerText: { flex: 1 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    titleText: { flexShrink: 1 },
    headerTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
    headerSubtitle: { fontSize: 12, color: colors.muted },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      margin: 16,
      padding: 16,
      borderRadius: radii.card,
      overflow: 'hidden',
    },
    bannerScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(11,10,16,0.35)' },
    bannerText: { flex: 1 },
    bannerLabel: { color: colors.text, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, opacity: 0.8 },
    bannerWhen: { color: colors.text, fontSize: 16, fontWeight: '600' },
    bannerButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.pill, backgroundColor: colors.text },
    bannerButtonText: { color: colors.onLight, fontWeight: '600', fontSize: 13 },
    // Lista e inversată: „sus” în stil înseamnă jos pe ecran (padding lângă bara de scriere; puține mesaje stau jos).
    messages: { paddingHorizontal: 16, paddingTop: 12, gap: 6, flexGrow: 1, justifyContent: 'flex-start' },
    pressed: { opacity: 0.85 },
    composer: {
      flexDirection: 'row',
      // Săgeata rămâne jos, lângă ultimul rând, când câmpul crește.
      alignItems: 'flex-end',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    input: {
      ...glass,
      flex: 1,
      color: colors.text,
      // Colțuri fixe (nu pastilă), ca să arate bine și când câmpul are mai multe rânduri.
      borderRadius: 24,
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 12,
      fontSize: 15,
      lineHeight: 20,
      // ~5 rânduri, apoi textul se derulează în câmp.
      maxHeight: 124,
    },
    sendButton: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.text,
    },
  });
let styles = makeStyles();
// Stilurile se refac când se schimbă tema (Setări → Temă).
onThemeChange(() => {
  styles = makeStyles();
});
