import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Avatar from '../components/Avatar';
import GlassIconButton from '../components/GlassIconButton';
import EventPoster from '../components/events/EventPoster';
import { useDirectThreads } from '../hooks/useDirectThreads';
import { useFriends } from '../hooks/useFriends';
import { usePublicProfile } from '../hooks/usePublicProfile';
import { useEvents } from '../hooks/useEvents';
import { useModerationTick } from '../hooks/useModerationTick';
import { useUserLocation } from '../hooks/useUserLocation';
import type { ChatsStackParamList } from '../navigation/chatsTypes';
import { NOT_FRIENDS_MESSAGE, dmSendErrorMessage, openConversation, sendDirectText } from '../services/directMessagesService';
import type { DirectMessage } from '../services/directMessagesService';
import { friendsLoaded, statusOf } from '../services/friendsService';
import { getPerson } from '../services/peopleService';
import { useMarkChatRead } from '../services/chatReadState';
import { colors, onThemeChange } from '../theme/colors';
import { glass, radii } from '../theme/shape';
import type { Event } from '../types/events';
import { MAX_MESSAGE_LENGTH, isDmReadyToShow, normalizeMessageText, removedMessageText } from '../utils/chatRules';
import { formatEventDate, formatTime } from '../utils/dates';
import { dmReadKey } from '../utils/chatListRules';
import { tr } from '../i18n';

type Props = NativeStackScreenProps<ChatsStackParamList, 'DirectChat'>;

/**
 * Conversația doar între tine și un prieten. Evenimentele trimise apar ca un card cu afiș;
 * apeși pe card și se deschide evenimentul. Antetul (poza, numele) deschide profilul prietenului.
 */
export default function DirectChatScreen({ navigation, route }: Props) {
  const { personId } = route.params;
  const testPerson = getPerson(personId);
  const { profile: pub } = usePublicProfile(testPerson ? null : personId);
  const person = testPerson ?? (pub ? { name: pub.name, photoUrl: pub.photoUrl ?? undefined } : null);
  // Conturile reale: mesajele vin live cât e deschisă conversația.
  useEffect(() => openConversation(personId), [personId]);
  const threads = useDirectThreads();
  const all = threads[personId] ?? [];
  // Mesajele prietenului apar după ce le-a verificat moderarea (sau după 60 s); timerul merge doar cât așteaptă unul.
  const waiting = all.some((m) => !isDmReadyToShow(m, Date.now()));
  const moderationTick = useModerationTick(waiting);
  const messages = useMemo(() => {
    const now = Date.now();
    return all.filter((m) => isDmReadyToShow(m, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, moderationTick]);
  // Cât e deschisă, conversația e citită (pentru bulinele din lista de chat-uri).
  useMarkChatRead(dmReadKey(personId), messages[messages.length - 1]?.sentAt);
  // Lista e inversată (cel mai nou întâi), ca în chatul de grup: se deschide jos, la ultimul mesaj,
  // iar mesajele noi apar jos.
  const listData = useMemo(() => [...messages].reverse(), [messages]);
  const listRef = useRef<FlatList<DirectMessage>>(null);
  // Doar prietenii își pot scrie (firestore.rules): după dezamicire sau blocare (în orice sens), bara de scriere se închide.
  // Până vine prima listă de prieteni după login, bara rămâne deschisă (regulile refuză oricum un neprieten).
  const friends = useFriends();
  const canSend = !friendsLoaded() || statusOf(friends, personId) === 'friends';
  const location = useUserLocation();
  const { events } = useEvents(location.coords);
  const [draft, setDraft] = useState('');

  const send = () => {
    const text = normalizeMessageText(draft);
    if (!text || !canSend) return;
    setDraft('');
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    sendDirectText(personId, text).catch((e: unknown) => {
      console.warn('Nu am putut trimite mesajul:', e);
      // Textul revine în câmp, fără să șteargă ce ai scris între timp.
      setDraft((current) => current || text);
      Alert.alert(tr('Mesaj'), dmSendErrorMessage(e));
    });
  };

  // Evenimentul se deschide în tab-ul Evenimente, cu lista dedesubt pentru „înapoi”.
  const openEvent = (eventId: string) =>
    navigation.getParent()?.navigate('Events', { screen: 'EventDetails', params: { eventId }, initial: false });

  const renderMessage = ({ item }: { item: DirectMessage }) => {
    if (item.removed) {
      return (
        <View style={[styles.messageRow, item.fromMe && styles.messageRowMine]}>
          <View style={[styles.bubble, styles.bubbleRemoved]}>
            <Text style={styles.removedText}>{removedMessageText(item.removed.category, item.fromMe)}</Text>
          </View>
          <Text style={styles.time}>{formatTime(item.sentAt)}</Text>
        </View>
      );
    }
    const event = item.eventId ? events.find((e) => e.id === item.eventId) : undefined;
    return (
      <View style={[styles.messageRow, item.fromMe && styles.messageRowMine]}>
        {event ? <EventCard event={event} onOpen={() => openEvent(event.id)} /> : null}
        {item.text ? (
          <View style={[styles.bubble, item.fromMe ? styles.bubbleMine : styles.bubbleOther]}>
            <Text style={[styles.bubbleText, item.fromMe && styles.bubbleTextMine]}>{item.text}</Text>
          </View>
        ) : null}
        <Text style={styles.time}>{formatTime(item.sentAt)}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <GlassIconButton icon="chevron-back" size={40} onPress={() => navigation.goBack()} />
        <Pressable
          onPress={() =>
            testPerson ? navigation.navigate('PersonProfile', { personId }) : navigation.navigate('UserProfile', { uid: personId })
          }
          style={({ pressed }) => [styles.headerPerson, pressed && styles.pressed]}
        >
          <Avatar name={person?.name ?? '?'} size={38} photoUrl={person?.photoUrl} />
          <View style={styles.headerText}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {person?.name ?? tr('Prieten')}
            </Text>
            <Text style={styles.headerSubtitle}>{tr('Doar voi doi')}</Text>
          </View>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <FlatList
          ref={listRef}
          style={styles.flex}
          contentContainerStyle={styles.messages}
          data={listData}
          keyExtractor={(m) => m.id}
          renderItem={renderMessage}
          inverted
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>{person ? tr('Trimite-i lui {name} un eveniment sau un mesaj.', { name: person.name }) : tr('Trimite-i prietenului tău un eveniment sau un mesaj.')}</Text>
          }
        />

        {canSend ? (
          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={tr('Scrie un mesaj…')}
              placeholderTextColor={colors.muted}
              selectionColor={colors.text}
              style={styles.input}
              maxLength={MAX_MESSAGE_LENGTH}
              onSubmitEditing={send}
              returnKeyType="send"
            />
            <Pressable onPress={send} style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]} accessibilityLabel={tr('Trimite')}>
              <Ionicons name="arrow-up" size={22} color={colors.onLight} />
            </Pressable>
          </View>
        ) : (
          <Text style={styles.closedNotice}>{tr(NOT_FRIENDS_MESSAGE)}</Text>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Un eveniment trimis în conversație: afișul, numele și data. */
function EventCard({ event, onOpen }: { event: Event; onOpen: () => void }) {
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.eventCard, pressed && styles.pressed]}>
      <EventPoster imageUrl={event.imageUrl} category={event.category} style={styles.eventPoster} />
      <View style={styles.eventInfo}>
        <Text style={styles.eventTitle} numberOfLines={2}>
          {event.title}
        </Text>
        <Text style={styles.eventMeta}>
          {formatEventDate(event.startsAt)} · {event.venueName}
        </Text>
        <View style={styles.eventLink}>
          <Text style={styles.eventLinkText}>{tr('Vezi evenimentul')}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.text} />
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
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
    headerPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerText: { flex: 1 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    headerSubtitle: { fontSize: 12, color: colors.muted },
    // Lista e inversată: „sus” în stil înseamnă jos pe ecran (puține mesaje stau jos, lângă bara de scriere).
    messages: { padding: 16, gap: 12, flexGrow: 1, justifyContent: 'flex-start' },
    empty: { alignSelf: 'center', textAlign: 'center', color: colors.muted, fontSize: 14 },
    messageRow: { alignItems: 'flex-start', gap: 4, maxWidth: '85%' },
    messageRowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
    bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 },
    bubbleOther: { ...glass, borderBottomLeftRadius: 6 },
    bubbleRemoved: { borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
    removedText: { color: colors.muted, fontSize: 14, fontStyle: 'italic' },
    bubbleMine: { backgroundColor: colors.text, borderBottomRightRadius: 6 },
    bubbleText: { color: colors.text, fontSize: 15 },
    bubbleTextMine: { color: colors.onLight },
    time: { fontSize: 11, color: colors.faint },
    eventCard: { ...glass, width: 250, borderRadius: radii.card, overflow: 'hidden' },
    eventPoster: { width: '100%', height: 130 },
    eventInfo: { padding: 12, gap: 4 },
    eventTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    eventMeta: { fontSize: 12, color: colors.muted },
    eventLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    eventLinkText: { fontSize: 13, fontWeight: '600', color: colors.text },
    pressed: { opacity: 0.8 },
    composer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    closedNotice: {
      color: colors.muted,
      fontSize: 14,
      textAlign: 'center',
      paddingHorizontal: 16,
      paddingVertical: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    input: { ...glass, flex: 1, color: colors.text, borderRadius: radii.pill, paddingHorizontal: 18, paddingVertical: 12, fontSize: 15 },
    sendButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text },
  });
let styles = makeStyles();
// Stilurile se refac când se schimbă tema (Setări → Temă).
onThemeChange(() => {
  styles = makeStyles();
});
