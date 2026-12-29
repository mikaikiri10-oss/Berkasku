import {
  DEFAULT_REMINDER_DAYS,
  type DocumentRecord,
  type DocumentReminderRecord,
  type DocumentStatusInfo,
} from '../types/models';
import {addDaysToISO, parseLocalDate, toLocalDateISO} from '../utils/format';

/**
 * Menghitung sisa hari secara akurat berdasarkan tanggal lokal perangkat
 * agar kebal terhadap perbedaan zona waktu UTC.
 */
export function getDaysRemaining(expiryDate: string, referenceDate: Date = new Date()): number | null {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    return null;
  }
  const todayLocal = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );
  const targetLocal = parseLocalDate(expiryDate);
  const diffMs = targetLocal.getTime() - todayLocal.getTime();
  return Math.round(diffMs / 86_400_000);
}

export function evaluateDocumentStatus(
  expiryDate: string,
  referenceDate: Date = new Date()
): DocumentStatusInfo {
  const days = getDaysRemaining(expiryDate, referenceDate);

  if (days === null) {
    return {
      tier: 'no_expiry',
      label: 'Berlaku Seumur Hidup',
      daysRemaining: null,
      severity: 'neutral',
      remainingText: 'Tanpa kedaluwarsa',
    };
  }

  if (days < 0) {
    return {
      tier: 'expired',
      label: 'Sudah kedaluwarsa',
      daysRemaining: days,
      severity: 'danger',
      remainingText: `Lewat ${Math.abs(days)} hari`,
    };
  }

  if (days === 0) {
    return {
      tier: 'today',
      label: 'Kedaluwarsa hari ini',
      daysRemaining: 0,
      severity: 'danger',
      remainingText: 'Berakhir hari ini',
    };
  }

  if (days === 1) {
    return {
      tier: 'tomorrow',
      label: 'Akan kedaluwarsa besok',
      daysRemaining: 1,
      severity: 'danger',
      remainingText: 'Sisa 1 hari',
    };
  }

  if (days <= 3) {
    return {
      tier: 'within_3',
      label: 'Akan kedaluwarsa dalam 3 hari',
      daysRemaining: days,
      severity: 'danger',
      remainingText: `Sisa ${days} hari`,
    };
  }

  if (days <= 7) {
    return {
      tier: 'within_7',
      label: 'Akan kedaluwarsa dalam 7 hari',
      daysRemaining: days,
      severity: 'warning',
      remainingText: `Sisa ${days} hari`,
    };
  }

  if (days <= 14) {
    return {
      tier: 'within_14',
      label: 'Akan kedaluwarsa dalam 14 hari',
      daysRemaining: days,
      severity: 'warning',
      remainingText: `Sisa ${days} hari`,
    };
  }

  if (days <= 30) {
    return {
      tier: 'within_30',
      label: 'Akan kedaluwarsa dalam 30 hari',
      daysRemaining: days,
      severity: 'caution',
      remainingText: `Sisa ${days} hari`,
    };
  }

  if (days <= 90) {
    return {
      tier: 'within_90',
      label: 'Akan kedaluwarsa dalam 90 hari',
      daysRemaining: days,
      severity: 'caution',
      remainingText: `Sisa ${days} hari`,
    };
  }

  return {
    tier: 'active',
    label: 'Aktif',
    daysRemaining: days,
    severity: 'safe',
    remainingText: `Sisa ${days} hari`,
  };
}

export function buildReminderMessage(docName: string, daysBefore: number, isExpired = false): string {
  if (isExpired) {
    return `Perhatian: ${docName} Anda sudah kedaluwarsa.`;
  }
  if (daysBefore === 0) {
    return `Pengingat MyPersonal: ${docName} Anda kedaluwarsa hari ini.`;
  }
  if (daysBefore === 1) {
    return `Pengingat MyPersonal: ${docName} Anda akan kedaluwarsa besok.`;
  }
  return `Pengingat MyPersonal: ${docName} Anda akan kedaluwarsa dalam ${daysBefore} hari.`;
}

/**
 * Menghasilkan daftar jadwal pengingat terstruktur tanpa duplikasi untuk satu dokumen.
 */
export function buildDocumentReminders(
  doc: DocumentRecord,
  existingReminders: DocumentReminderRecord[] = [],
  referenceDate: Date = new Date()
): DocumentReminderRecord[] {
  if (!doc.expiryDate) {
    return [];
  }

  const todayISO = toLocalDateISO(referenceDate);
  const existingMap = new Map<string, DocumentReminderRecord>();
  for (const r of existingReminders) {
    if (r.documentId === doc.id) {
      existingMap.set(`${r.documentId}_${r.daysBefore}_${r.scheduledDate}`, r);
    }
  }

  const scheduleDays =
    doc.reminderDays && doc.reminderDays.length > 0
      ? [...new Set(doc.reminderDays)].sort((a, b) => b - a)
      : [...DEFAULT_REMINDER_DAYS];

  const daysRemaining = getDaysRemaining(doc.expiryDate, referenceDate);
  const generated: DocumentReminderRecord[] = [];
  const nowISO = referenceDate.toISOString();

  for (const daysBefore of scheduleDays) {
    const scheduledDate = addDaysToISO(doc.expiryDate, -daysBefore);
    const id = `rem_${doc.id}_${daysBefore}`;
    const existing = existingMap.get(`${doc.id}_${daysBefore}_${scheduledDate}`);

    // Jika dokumen sudah lewat tanggal kedaluwarsa dan reminder hari H belum dismissed
    const message =
      daysBefore === 0 && daysRemaining !== null && daysRemaining < 0
        ? buildReminderMessage(doc.name, 0, true)
        : buildReminderMessage(doc.name, daysBefore, false);

    if (existing) {
      generated.push({
        ...existing,
        id,
        documentName: doc.name,
        message,
      });
    } else {
      // Hindari spam notifikasi lama: untuk milestone yang jauh di masa lalu (> 1 hari lalu) selain hari H jika kedaluwarsa, tandai dismissed otomatis kecuali yang relevan hari ini atau mendatang
      const isAlreadyPastOldMilestone =
        scheduledDate < todayISO && !(daysBefore === 0 && daysRemaining !== null && daysRemaining <= 0);
      generated.push({
        id,
        documentId: doc.id,
        documentName: doc.name,
        daysBefore,
        scheduledDate,
        status: isAlreadyPastOldMilestone ? 'dismissed' : 'pending',
        message,
        createdAt: nowISO,
      });
    }
  }

  return generated;
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestLocalNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showLocalNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}
