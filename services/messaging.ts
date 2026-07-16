import { Attachment, Message, User } from '../types';
import { getShamsiDate, getTime } from '../utils';
import { api } from '../apiClient';

export const MESSAGES_UNREAD_CHANGED = 'messages-unread-changed';

export const notifyMessagesUnreadChanged = (delta?: number) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MESSAGES_UNREAD_CHANGED, { detail: { delta } }));
};

export async function fetchUserMessages(userId: string, userRole: string): Promise<{ inbox: Message[]; sent: Message[] }> {
  try {
    const { data, error } = await api.from('messages').select('*').order('created_at', { ascending: false });
    if (error) throw error;

    const mappedMsgs: Message[] = (data || []).map((m: any) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      receiverId: m.receiver_id,
      receiverType: m.receiver_type as Message['receiverType'],
      subject: m.subject,
      body: m.body,
      createdAt: m.created_at,
      readBy: m.read_by || [],
      attachments: m.attachments || [],
    }));

    const inbox = mappedMsgs.filter((m) => {
      if (m.receiverType === 'USER' && m.receiverId === userId) return true;
      if (m.receiverType === 'ALL') return true;
      if (m.receiverType === 'GROUP' && m.receiverId === userRole) return true;
      return false;
    });

    return { inbox, sent: mappedMsgs.filter((m) => m.senderId === userId) };
  } catch (err: any) {
    const errStr = JSON.stringify(err).toLowerCase();
    const msg = (err?.message || '').toLowerCase();
    if (!msg.includes('failed to fetch') && !msg.includes('network request failed') && !errStr.includes('failed to fetch')) {
      console.error('Error fetching messages:', err);
    }
    return { inbox: [], sent: [] };
  }
}

export async function getUnreadMessageCount(userId: string, userRole: string): Promise<number> {
  try {
    const orFilter = [
      `and(receiver_type.eq.USER,receiver_id.eq.${userId})`,
      'receiver_type.eq.ALL',
      `and(receiver_type.eq.GROUP,receiver_id.eq.${userRole})`,
    ].join(',');

    const { count, error } = await api
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .or(orFilter)
      .not('read_by', 'cs', `{${userId}}`);

    if (error) throw error;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function sendMessageToDb(
  sender: User,
  receiverIds: string | string[],
  receiverType: 'USER' | 'GROUP' | 'ALL',
  subject: string,
  body: string,
  attachments: Attachment[] = []
) {
  const timestamp = `${getShamsiDate()} ${getTime()}`;
  const messagesToInsert: any[] = [];

  if (receiverType === 'USER' && Array.isArray(receiverIds)) {
    receiverIds.forEach((recId) => {
      messagesToInsert.push({
        sender_id: sender.id,
        sender_name: sender.fullName,
        receiver_id: recId,
        receiver_type: 'USER',
        subject,
        body,
        created_at: timestamp,
        read_by: [],
        attachments,
      });
    });
  } else {
    const recId = Array.isArray(receiverIds) ? receiverIds[0] : receiverIds;
    messagesToInsert.push({
      sender_id: sender.id,
      sender_name: sender.fullName,
      receiver_id: recId,
      receiver_type: receiverType,
      subject,
      body,
      created_at: timestamp,
      read_by: [],
      attachments,
    });
  }

  const { error } = await api.from('messages').insert(messagesToInsert);
  if (error) throw error;
}

export async function markMessageReadInDb(msg: Message, userId: string) {
  if (!msg.readBy.includes(userId)) {
    const newReadBy = [...msg.readBy, userId];
    await api.from('messages').update({ read_by: newReadBy }).eq('id', msg.id);
  }
}

/** @deprecated legacy stubs */
export const getMyMessages = (_user: User): Message[] => [];
export const getSentMessages = (_userId: string): Message[] => [];
export const markMessageAsRead = (_msgId: string, _userId: string) => {};
