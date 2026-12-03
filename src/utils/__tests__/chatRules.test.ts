import { describe, expect, it } from '@jest/globals';

import type { ChatRow, GroupMessage } from '../../types/chat';
import {
  LEFT_GROUP_MESSAGE,
  MODERATION_WAIT_MS,
  authorNameFor,
  buildChatRows,
  chatRoomState,
  dayLabel,
  isDeletedMessage,
  isDmReadyToShow,
  isReadyToShow,
  lastMessagePreview,
  lastWithoutBlocked,
  normalizeMessageText,
  removedMessageText,
  withoutBlocked,
} from '../chatRules';

// Ore locale (nu UTC), ca testele să nu depindă de fusul orar al calculatorului.
const now = new Date(2026, 10, 14, 18, 0);
const today = (h: number, m: number) => new Date(2026, 10, 14, h, m);
const yesterday = (h: number, m: number) => new Date(2026, 10, 13, h, m);

function msg(id: string, authorUid: string, authorName: string, createdAt: Date, text = 'salut'): GroupMessage {
  return { id, authorUid, authorName, text, createdAt };
}

type MessageRow = Extract<ChatRow, { kind: 'message' }>;
const messagesOnly = (rows: ChatRow[]) => rows.filter((r): r is MessageRow => r.kind === 'message');

describe('normalizeMessageText', () => {
  it('trims spaces around the text', () => {
    expect(normalizeMessageText('  salut  ')).toBe('salut');
  });

  it('rejects a message made only of whitespace', () => {
    expect(normalizeMessageText('   \n ')).toBeNull();
  });

  it('rejects a message longer than 1000 characters', () => {
    expect(normalizeMessageText('a'.repeat(1001))).toBeNull();
  });

  it('accepts exactly 1000 characters', () => {
    expect(normalizeMessageText('a'.repeat(1000))).toHaveLength(1000);
  });
});

describe('dayLabel', () => {
  it('says "Azi" for today', () => {
    expect(dayLabel(today(9, 0), now)).toBe('Azi');
  });

  it('says "Ieri" for yesterday', () => {
    expect(dayLabel(yesterday(23, 59), now)).toBe('Ieri');
  });

  it('uses the short date for older days', () => {
    expect(dayLabel(new Date(2026, 10, 10, 12, 0), now)).toBe('Mar, 10 nov');
  });
});

describe('buildChatRows', () => {
  const members = {
    ana: { photo: 'https://example.com/ana.jpg' },
    me: { photo: null },
  };

  it('starts with a day separator and adds one when the day changes', () => {
    const rows = buildChatRows(
      [msg('1', 'ana', 'Ana', yesterday(20, 0)), msg('2', 'ana', 'Ana', today(10, 0))],
      'me',
      members,
      now,
    );
    expect(rows.map((r) => r.kind)).toEqual(['day', 'message', 'day', 'message']);
    expect(rows[0]).toMatchObject({ kind: 'day', label: 'Ieri' });
    expect(rows[2]).toMatchObject({ kind: 'day', label: 'Azi' });
  });

  it('shows the name once and the avatar only on the last of consecutive messages', () => {
    const rows = messagesOnly(
      buildChatRows(
        [
          msg('1', 'ana', 'Ana', today(18, 0)),
          msg('2', 'ana', 'Ana', today(18, 1)),
          msg('3', 'ana', 'Ana', today(18, 2)),
        ],
        'me',
        members,
        now,
      ),
    );
    expect(rows.map((r) => r.showName)).toEqual([true, false, false]);
    expect(rows.map((r) => r.showAvatar)).toEqual([false, false, true]);
  });

  it('marks my messages as mine, without name or avatar', () => {
    const [row] = messagesOnly(buildChatRows([msg('1', 'me', 'Radu', today(18, 0))], 'me', members, now));
    expect(row).toMatchObject({ isMine: true, showName: false, showAvatar: false });
  });

  it('shows the name again after a day separator', () => {
    const rows = messagesOnly(
      buildChatRows([msg('1', 'ana', 'Ana', yesterday(22, 0)), msg('2', 'ana', 'Ana', today(8, 0))], 'me', members, now),
    );
    expect(rows.map((r) => r.showName)).toEqual([true, true]);
    expect(rows.map((r) => r.showAvatar)).toEqual([true, true]);
  });

  it('shows the name again when another person wrote in between', () => {
    const rows = messagesOnly(
      buildChatRows(
        [msg('1', 'ana', 'Ana', today(18, 0)), msg('2', 'me', 'Radu', today(18, 1)), msg('3', 'ana', 'Ana', today(18, 2))],
        'me',
        members,
        now,
      ),
    );
    expect(rows[0]).toMatchObject({ showName: true, showAvatar: true });
    expect(rows[2]).toMatchObject({ showName: true, showAvatar: true });
  });

  it('takes the photo from the group members', () => {
    const [row] = messagesOnly(buildChatRows([msg('1', 'ana', 'Ana', today(18, 0))], 'me', members, now));
    expect(row!.photo).toBe('https://example.com/ana.jpg');
  });

  it('keeps messages of someone who left the group, with no photo', () => {
    const [row] = messagesOnly(buildChatRows([msg('1', 'gone', 'Mihai', today(18, 0))], 'me', members, now));
    expect(row!.photo).toBeNull();
    expect(row!.message.authorName).toBe('Mihai');
    expect(row!.showName).toBe(true);
  });

  it('formats the time of each message', () => {
    const [row] = messagesOnly(buildChatRows([msg('1', 'ana', 'Ana', today(18, 2))], 'me', members, now));
    expect(row!.time).toBe('18:02');
  });

  it('uses unique keys for days and messages', () => {
    const rows = buildChatRows([msg('m1', 'ana', 'Ana', today(18, 0))], 'me', members, now);
    expect(rows.map((r) => r.key)).toEqual(['day-2026-11-14', 'm1']);
  });
});

describe('lastMessagePreview', () => {
  it('prefixes my own message with "Tu"', () => {
    expect(lastMessagePreview(msg('1', 'me', 'Radu', now, 'Ne vedem la intrare'), 'me')).toBe('Tu: Ne vedem la intrare');
  });

  it("prefixes someone else's message with their name", () => {
    expect(lastMessagePreview(msg('1', 'ana', 'Ana', now, 'Salut!'), 'me')).toBe('Ana: Salut!');
  });

  it('shows a deleted account message as deleted, not empty', () => {
    expect(lastMessagePreview(msg('1', 'gone', 'Cont șters', now, ''), 'me')).toBe('Cont șters: Mesaj șters');
  });
});

describe('isDeletedMessage', () => {
  it('is true for the empty text left by a deleted account', () => {
    expect(isDeletedMessage({ text: '' })).toBe(true);
    expect(isDeletedMessage({ text: '  ' })).toBe(true);
  });

  it('is false for normal or moderated messages', () => {
    expect(isDeletedMessage({ text: 'salut' })).toBe(false);
    expect(isDeletedMessage({ text: '', removed: { category: 'spam' } })).toBe(false);
  });
});

describe('authorNameFor', () => {
  it('signs messages with the name stored in the group (what the rules check)', () => {
    expect(authorNameFor({ u1: { name: 'Radu' } }, 'u1', 'Radu Gabriel')).toBe('Radu');
  });

  it('falls back to the profile name when the member entry is missing', () => {
    expect(authorNameFor({}, 'u1', 'Radu Gabriel')).toBe('Radu Gabriel');
  });
});

describe('chatRoomState', () => {
  const formed = { memberUids: ['me', 'ana', 'mihai'], formedAt: new Date(2026, 10, 13) };

  it('is loading while my groups are still loading', () => {
    expect(chatRoomState({ groupsLoading: true, group: null, uid: 'me', messagesError: null })).toBe('loading');
  });

  it('is left when the group is no longer among mine', () => {
    expect(chatRoomState({ groupsLoading: false, group: null, uid: 'me', messagesError: null })).toBe('left');
  });

  it('is left when I am not a member any more', () => {
    expect(
      chatRoomState({ groupsLoading: false, group: { ...formed, memberUids: ['ana', 'mihai'] }, uid: 'me', messagesError: null }),
    ).toBe('left');
  });

  it('is forming when the group has not formed yet', () => {
    expect(
      chatRoomState({ groupsLoading: false, group: { memberUids: ['me'], formedAt: null }, uid: 'me', messagesError: null }),
    ).toBe('forming');
  });

  it('is ready for a member of a formed group', () => {
    expect(chatRoomState({ groupsLoading: false, group: formed, uid: 'me', messagesError: null })).toBe('ready');
  });

  it('is left when the server refuses the conversation', () => {
    expect(chatRoomState({ groupsLoading: false, group: formed, uid: 'me', messagesError: LEFT_GROUP_MESSAGE })).toBe('left');
  });

  it('stays ready on other errors (e.g. no internet), which are shown separately', () => {
    expect(chatRoomState({ groupsLoading: false, group: formed, uid: 'me', messagesError: 'Verifică conexiunea.' })).toBe('ready');
  });
});

describe('removed messages', () => {
  const removed = { id: 'm', authorUid: 'u2', authorName: 'Ana', text: '', createdAt: new Date(), removed: { category: 'threat' } };

  it('previews a removed message without its text', () => {
    expect(lastMessagePreview(removed, 'u1')).toBe('Ana: Mesaj eliminat de moderare');
  });

  it('tells the author why their message was removed', () => {
    expect(removedMessageText('threat', true)).toBe('Mesajul tău a fost eliminat (amenințare)');
    expect(removedMessageText('threat', false)).toBe('Mesaj eliminat de moderare');
    expect(removedMessageText('unknown', true)).toBe('Mesajul tău a fost eliminat');
  });
});

describe('removed message reason for illegal content', () => {
  it('names illegal activities', () => {
    expect(removedMessageText('illegal', true)).toBe('Mesajul tău a fost eliminat (activități ilegale)');
  });
});

describe('withoutBlocked', () => {
  it('hides messages from people you blocked', () => {
    const m = (id: string, authorUid: string) => ({ id, authorUid, authorName: authorUid, text: 'x', createdAt: new Date() });
    expect(withoutBlocked([m('1', 'a'), m('2', 'b'), m('3', 'a')], ['b']).map((x) => x.id)).toEqual(['1', '3']);
  });
});

describe('lastWithoutBlocked', () => {
  it('treats a last message from someone you blocked as no message (no preview, no unread dot)', () => {
    const fromA = msg('1', 'a', 'A', now);
    const fromB = msg('2', 'b', 'B', now);
    expect(lastWithoutBlocked({ g1: fromA, g2: fromB, g3: null }, ['b'])).toEqual({ g1: fromA, g2: null, g3: null });
  });

  it('returns the same object when nobody is blocked', () => {
    const last = { g1: msg('1', 'a', 'A', now) };
    expect(lastWithoutBlocked(last, [])).toBe(last);
  });
});

describe('isReadyToShow', () => {
  const now = new Date('2026-11-15T12:00:00Z').getTime();
  const fresh = { authorUid: 'ana', createdAt: new Date(now - 5_000) };

  it("hides someone else's fresh message until moderation checks it", () => {
    expect(isReadyToShow(fresh, 'me', now)).toBe(false);
    expect(isReadyToShow({ ...fresh, checked: true }, 'me', now)).toBe(true);
  });

  it('always shows my own messages', () => {
    expect(isReadyToShow(fresh, 'ana', now)).toBe(true);
  });

  it('shows a removed message (its placeholder)', () => {
    expect(isReadyToShow({ ...fresh, removed: { category: 'spam' } }, 'me', now)).toBe(true);
  });

  it('fails open after the wait, so chats never get stuck', () => {
    expect(isReadyToShow({ ...fresh, createdAt: new Date(now - MODERATION_WAIT_MS + 1) }, 'me', now)).toBe(false);
    expect(isReadyToShow({ ...fresh, createdAt: new Date(now - MODERATION_WAIT_MS) }, 'me', now)).toBe(true);
  });

  it('shows demo messages (never checked)', () => {
    expect(isReadyToShow({ ...fresh, authorUid: 'demo-ioana' }, 'me', now)).toBe(true);
  });

  it('works the same for direct messages', () => {
    const dm = { fromMe: false, sentAt: new Date(now - 5_000) };
    expect(isDmReadyToShow(dm, now)).toBe(false);
    expect(isDmReadyToShow({ ...dm, fromMe: true }, now)).toBe(true);
    expect(isDmReadyToShow({ ...dm, checked: true }, now)).toBe(true);
    expect(isDmReadyToShow({ ...dm, sentAt: new Date(now - MODERATION_WAIT_MS) }, now)).toBe(true);
  });
});
