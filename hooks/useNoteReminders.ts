import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Note, User } from '../types';
import { api } from '../apiClient';
import { compareShamsiDateTime, getShamsiDate, getTime } from '../utils';
import { getNoteReminderPath, triggerNoteReminderAlert } from '../utils/noteReminderAlert';
import { normalizeNoteTags } from '../utils/normalizeNoteTags';

type NoteAlertHandler = Dispatch<SetStateAction<Note | null>>;

/** polling یادآور یادداشت‌های شخصی */
export function useNoteReminders(user: User | null | undefined, setActiveAlert: NoteAlertHandler) {
  const navigate = useNavigate();
  const alertedNoteIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    alertedNoteIdsRef.current.clear();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;

    const checkReminders = async () => {
      try {
        const { data, error } = await api
          .from('personal_notes')
          .select('*')
          .eq('user_id', user.id)
          .eq('is_completed', false)
          .not('reminder_date', 'is', null);

        if (error) throw error;
        if (!data?.length) return;

        const currentDate = getShamsiDate();
        const currentTime = getTime();

        const isNoteDue = (n: { reminder_dismissed?: boolean; reminder_date?: string; reminder_time?: string }) => {
          if (n.reminder_dismissed === true) return false;
          const rd = (n.reminder_date || '').trim();
          const rt = (n.reminder_time || '00:00').trim();
          if (!rd) return false;
          return compareShamsiDateTime(rd, rt, currentDate, currentTime) <= 0;
        };

        const dueNotes = data
          .filter(isNoteDue)
          .sort((a, b) => {
            const rdA = (a.reminder_date || '').trim();
            const rtA = (a.reminder_time || '00:00').trim();
            const rdB = (b.reminder_date || '').trim();
            const rtB = (b.reminder_time || '00:00').trim();
            return compareShamsiDateTime(rdA, rtA, rdB, rtB);
          });

        const dueNote = dueNotes[0];
        if (!dueNote) return;

        const mapped: Note = {
          id: dueNote.id,
          userId: dueNote.user_id,
          title: dueNote.title,
          content: dueNote.content,
          tags: normalizeNoteTags(dueNote.tags),
          reminderDate: dueNote.reminder_date,
          reminderTime: dueNote.reminder_time,
          isCompleted: dueNote.is_completed,
          createdAt: dueNote.created_at,
          reminderSeen: false,
        };

        setActiveAlert((prev) => (prev?.id === dueNote.id ? prev : mapped));

        if (alertedNoteIdsRef.current.has(dueNote.id)) return;

        alertedNoteIdsRef.current.add(dueNote.id);
        const openNotes = () => navigate(getNoteReminderPath(dueNote.id));
        await triggerNoteReminderAlert(
          {
            id: dueNote.id,
            title: dueNote.title,
            content: dueNote.content,
            reminder_date: dueNote.reminder_date,
            reminder_time: dueNote.reminder_time,
          },
          openNotes
        );
        try {
          window.focus();
        } catch {
          /* ignore */
        }
      } catch (e) {
        console.error('Reminder check failed', e);
      }
    };

    void checkReminders();
    // polling فقط وقتی تب visible است اجرا می‌شود تا CPU و باتری مصرف نشود.
    let reminderInterval: ReturnType<typeof setInterval> | null = setInterval(checkReminders, 15000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!reminderInterval) {
          void checkReminders();
          reminderInterval = setInterval(checkReminders, 15000);
        }
      } else {
        if (reminderInterval) {
          clearInterval(reminderInterval);
          reminderInterval = null;
        }
      }
    };
    const onOnline = () => {
      void checkReminders();
    };
    const onNotesSaved = () => {
      void checkReminders();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('notes-reminder-saved', onNotesSaved);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (reminderInterval) clearInterval(reminderInterval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('notes-reminder-saved', onNotesSaved);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user, navigate, setActiveAlert]);

  const forgetAlertedId = (id: string) => {
    alertedNoteIdsRef.current.delete(id);
  };

  return { forgetAlertedId };
}
