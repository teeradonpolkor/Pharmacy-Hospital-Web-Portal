import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  getDocFromServer,
  writeBatch,
  query,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AppItem,
  Category,
  Announcement,
  PortalSettings,
  RosterStaff,
  RosterPublicMonth,
  RosterAdminMonth,
  RosterConfig,
  CustomThaiHoliday,
  HtmlSlide,
} from '../types/portal';
import {
  INITIAL_APPS,
  INITIAL_CATEGORIES,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_SETTINGS,
} from '../data/initialData';
import {
  INITIAL_ROSTER_STAFF,
  INITIAL_ROSTER_ADMIN_OCT_2026,
  INITIAL_ROSTER_ADMIN_NOV_2026,
  INITIAL_ROSTER_PUBLIC_OCT_2026,
  INITIAL_ROSTER_PUBLIC_NOV_2026,
  INITIAL_ROSTER_CONFIG,
  stripSecretRatesToPublic,
} from '../data/rosterData';

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// CRITICAL: Must pass databaseId from config.
// Use experimentalForceLongPolling in browsers to avoid WebChannel streaming failures behind hospital proxies/iframes.
let dbInstance: Firestore;
try {
  dbInstance =
    typeof window !== 'undefined'
      ? initializeFirestore(
          app,
          { experimentalForceLongPolling: true },
          firebaseConfig.firestoreDatabaseId
        )
      : getFirestore(app, firebaseConfig.firestoreDatabaseId);
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (
    errInfo.error.includes('Missing or insufficient permissions') ||
    errInfo.error.includes('PERMISSION_DENIED')
  ) {
    throw new Error(JSON.stringify(errInfo));
  }
}

// Test connection on app launch
export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isOfflineOrUnavailable =
        msg.includes('the client is offline') ||
        msg.includes('unavailable') ||
        msg.includes('Could not reach Cloud Firestore backend');

      if (attempt === 0 && isOfflineOrUnavailable) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      if (msg.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
      }
      return false;
    }
  }
  return false;
}

// Seed initial hospital portal data if database is brand new
export async function seedInitialDataIfEmpty() {
  try {
    const appsSnap = await getDocs(collection(db, 'apps'));
    if (appsSnap.empty) {
      const batch = writeBatch(db);

      INITIAL_APPS.forEach((appItem) => {
        batch.set(doc(db, 'apps', appItem.id), appItem);
      });
      INITIAL_CATEGORIES.forEach((cat) => {
        batch.set(doc(db, 'categories', cat.id), cat);
      });
      INITIAL_ANNOUNCEMENTS.forEach((ann) => {
        batch.set(doc(db, 'announcements', ann.id), ann);
      });
      batch.set(doc(db, 'settings', 'general'), INITIAL_SETTINGS);

      await batch.commit();
    }

    // Seed public published rosters if empty (NO pay rates or money stored in rosters_public)
    const publicRostersQuery = query(
      collection(db, 'rosters_public'),
      where('isPublished', '==', true)
    );
    const publicRostersSnap = await getDocs(publicRostersQuery);
    if (publicRostersSnap.empty) {
      const rosterBatch = writeBatch(db);
      rosterBatch.set(
        doc(db, 'rosters_public', INITIAL_ROSTER_PUBLIC_OCT_2026.monthKey),
        INITIAL_ROSTER_PUBLIC_OCT_2026
      );
      rosterBatch.set(
        doc(db, 'rosters_public', INITIAL_ROSTER_PUBLIC_NOV_2026.monthKey),
        INITIAL_ROSTER_PUBLIC_NOV_2026
      );
      await rosterBatch.commit();
    }

    // Seed public roster header & signatories config if missing (contains NO money/rates)
    const configSnap = await getDocs(collection(db, 'roster_config'));
    if (configSnap.empty) {
      await setDoc(doc(db, 'roster_config', 'default'), INITIAL_ROSTER_CONFIG);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed');
  }
}

// Seed Admin Roster Data ONLY when Admin Mode is unlocked with PIN
export async function seedAdminRosterDataIfEmpty() {
  try {
    const staffSnap = await getDocs(collection(db, 'roster_staff'));
    const adminRosterSnap = await getDocs(collection(db, 'rosters_admin'));
    const configSnap = await getDocs(collection(db, 'roster_config'));

    const batch = writeBatch(db);
    let hasWrites = false;

    if (staffSnap.empty) {
      INITIAL_ROSTER_STAFF.forEach((s) => {
        batch.set(doc(db, 'roster_staff', s.id), s);
      });
      hasWrites = true;
    }

    if (adminRosterSnap.empty) {
      batch.set(
        doc(db, 'rosters_admin', INITIAL_ROSTER_ADMIN_OCT_2026.monthKey),
        INITIAL_ROSTER_ADMIN_OCT_2026
      );
      batch.set(
        doc(db, 'rosters_admin', INITIAL_ROSTER_ADMIN_NOV_2026.monthKey),
        INITIAL_ROSTER_ADMIN_NOV_2026
      );
      hasWrites = true;
    }

    if (configSnap.empty) {
      batch.set(doc(db, 'roster_config', 'default'), INITIAL_ROSTER_CONFIG);
      hasWrites = true;
    }

    if (hasWrites) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_admin_roster');
  }
}

// --- Portal Subscriptions ---
export function subscribeToApps(callback: (apps: AppItem[]) => void) {
  return onSnapshot(
    collection(db, 'apps'),
    (snapshot) => {
      const items: AppItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as AppItem);
      });
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'apps');
    }
  );
}

export function subscribeToCategories(callback: (categories: Category[]) => void) {
  return onSnapshot(
    collection(db, 'categories'),
    (snapshot) => {
      const items: Category[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as Category);
      });
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'categories');
    }
  );
}

export function subscribeToAnnouncements(callback: (announcements: Announcement[]) => void) {
  return onSnapshot(
    collection(db, 'announcements'),
    (snapshot) => {
      const items: Announcement[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as Announcement);
      });
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'announcements');
    }
  );
}

export function subscribeToSettings(callback: (settings: PortalSettings) => void) {
  return onSnapshot(
    doc(db, 'settings', 'general'),
    (docSnap) => {
      if (docSnap.exists()) {
        callback(docSnap.data() as PortalSettings);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/general');
    }
  );
}

// --- Public Roster Subscription (NO money or rates) ---
export function subscribeToPublicRosters(
  callback: (rosters: RosterPublicMonth[]) => void
) {
  const q = query(
    collection(db, 'rosters_public'),
    where('isPublished', '==', true)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: RosterPublicMonth[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as RosterPublicMonth);
      });
      items.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'rosters_public');
    }
  );
}

// --- Admin-only Roster Subscriptions (called ONLY when PIN unlocked) ---
export function subscribeToRosterStaff(
  callback: (staff: RosterStaff[]) => void
) {
  return onSnapshot(
    collection(db, 'roster_staff'),
    (snapshot) => {
      const items: RosterStaff[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as RosterStaff);
      });
      items.sort((a, b) => a.order - b.order);
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'roster_staff');
    }
  );
}

export function subscribeToAdminRosters(
  callback: (rosters: RosterAdminMonth[]) => void
) {
  return onSnapshot(
    collection(db, 'rosters_admin'),
    (snapshot) => {
      const items: RosterAdminMonth[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as RosterAdminMonth);
      });
      items.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'rosters_admin');
    }
  );
}

export function subscribeToRosterConfig(
  callback: (config: RosterConfig) => void
) {
  return onSnapshot(
    doc(db, 'roster_config', 'default'),
    (docSnap) => {
      if (docSnap.exists()) {
        callback(docSnap.data() as RosterConfig);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, 'roster_config/default');
    }
  );
}

export function subscribeToThaiHolidays(
  callback: (holidays: CustomThaiHoliday[]) => void
) {
  return onSnapshot(
    collection(db, 'thai_holidays'),
    (snapshot) => {
      const items: CustomThaiHoliday[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as CustomThaiHoliday);
      });
      items.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'thai_holidays');
    }
  );
}

// --- Open-Access HTML Slide Presentations Subscription (NO PIN required) ---
export function subscribeToHtmlSlides(callback: (slides: HtmlSlide[]) => void) {
  return onSnapshot(
    collection(db, 'html_slides'),
    (snapshot) => {
      const items: HtmlSlide[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as HtmlSlide);
      });
      items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      callback(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'html_slides');
    }
  );
}

// --- Portal Mutations ---
export async function saveAppToFirestore(appItem: AppItem) {
  try {
    await setDoc(doc(db, 'apps', appItem.id), appItem, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `apps/${appItem.id}`);
    throw err;
  }
}

export async function deleteAppFromFirestore(appId: string) {
  try {
    await deleteDoc(doc(db, 'apps', appId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `apps/${appId}`);
    throw err;
  }
}

export async function saveCategoryToFirestore(category: Category) {
  try {
    await setDoc(doc(db, 'categories', category.id), category, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${category.id}`);
    throw err;
  }
}

export async function saveAnnouncementToFirestore(announcement: Announcement) {
  try {
    await setDoc(doc(db, 'announcements', announcement.id), announcement, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `announcements/${announcement.id}`);
    throw err;
  }
}

export async function deleteAnnouncementFromFirestore(announcementId: string) {
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${announcementId}`);
    throw err;
  }
}

export async function saveSettingsToFirestore(settings: PortalSettings) {
  try {
    await setDoc(doc(db, 'settings', 'general'), settings, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/general');
    throw err;
  }
}

// --- Roster Mutations (Admin Only) ---
export async function saveRosterStaffToFirestore(staff: RosterStaff) {
  try {
    await setDoc(doc(db, 'roster_staff', staff.id), staff, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `roster_staff/${staff.id}`);
    throw err;
  }
}

export async function deleteRosterStaffFromFirestore(staffId: string) {
  try {
    await deleteDoc(doc(db, 'roster_staff', staffId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `roster_staff/${staffId}`);
    throw err;
  }
}

export async function saveRosterConfigToFirestore(config: RosterConfig) {
  try {
    await setDoc(doc(db, 'roster_config', config.id), config, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `roster_config/${config.id}`);
    throw err;
  }
}

export async function saveAdminRosterToFirestore(adminMonth: RosterAdminMonth) {
  try {
    await setDoc(doc(db, 'rosters_admin', adminMonth.monthKey), adminMonth);

    // Sync to public collection strictly WITHOUT confidential pay rates/amounts
    if (adminMonth.isPublished) {
      const publicPayload = stripSecretRatesToPublic(adminMonth);
      await setDoc(doc(db, 'rosters_public', adminMonth.monthKey), publicPayload);
    } else {
      // Remove from public view if unpublished / draft
      await deleteDoc(doc(db, 'rosters_public', adminMonth.monthKey));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rosters_admin/${adminMonth.monthKey}`);
    throw err;
  }
}

export async function deleteAdminRosterFromFirestore(monthKey: string) {
  try {
    await deleteDoc(doc(db, 'rosters_admin', monthKey));
    await deleteDoc(doc(db, 'rosters_public', monthKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `rosters_admin/${monthKey}`);
    throw err;
  }
}

export async function saveThaiHolidayToFirestore(holiday: CustomThaiHoliday) {
  try {
    await setDoc(doc(db, 'thai_holidays', holiday.id), holiday, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `thai_holidays/${holiday.id}`);
    throw err;
  }
}

export async function deleteThaiHolidayFromFirestore(holidayId: string) {
  try {
    await deleteDoc(doc(db, 'thai_holidays', holidayId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `thai_holidays/${holidayId}`);
    throw err;
  }
}

// --- Open-Access HTML Slide Mutations (NO PIN required, auto-chunks > 650 KB up to 15 MB) ---
const SLIDE_INLINE_CHAR_LIMIT = 240000;
const SLIDE_INLINE_BYTE_LIMIT = 650000;
const SLIDE_CHUNK_CHAR_SIZE = 240000;

export async function saveHtmlSlideToFirestore(slide: HtmlSlide) {
  try {
    const safeId = slide.id.slice(0, 128);
    const chunksCol = collection(db, 'html_slides', safeId, 'chunks');
    const shouldChunk =
      slide.byteSize > SLIDE_INLINE_BYTE_LIMIT ||
      slide.htmlContent.length > SLIDE_INLINE_CHAR_LIMIT;

    if (!shouldChunk) {
      // Clean up any stale chunks if an older version of this slide was chunked
      const oldChunks = await getDocs(chunksCol);
      if (!oldChunks.empty) {
        const delBatch = writeBatch(db);
        oldChunks.forEach((d) => delBatch.delete(d.ref));
        await delBatch.commit();
      }

      const cleanPayload: HtmlSlide = {
        id: safeId,
        title: slide.title.trim().slice(0, 200),
        description: (slide.description || '').trim().slice(0, 500),
        category: slide.category.trim().slice(0, 80) || 'ทั่วไป',
        presenter: (slide.presenter || '').trim().slice(0, 150),
        fileName: (slide.fileName || '').trim().slice(0, 200),
        htmlContent: slide.htmlContent,
        storageMode: 'inline',
        chunkCount: 0,
        byteSize: slide.byteSize,
        createdAt: slide.createdAt.slice(0, 64),
        updatedAt: slide.updatedAt.slice(0, 64),
      };
      await setDoc(doc(db, 'html_slides', safeId), cleanPayload);
      return;
    }

    // Split large HTML into Firestore-safe chunks
    const chunks: string[] = [];
    for (let i = 0; i < slide.htmlContent.length; i += SLIDE_CHUNK_CHAR_SIZE) {
      chunks.push(slide.htmlContent.slice(i, i + SLIDE_CHUNK_CHAR_SIZE));
    }

    // Write parent metadata doc FIRST so subcollection security rule exists() passes
    const metadataPayload: HtmlSlide = {
      id: safeId,
      title: slide.title.trim().slice(0, 200),
      description: (slide.description || '').trim().slice(0, 500),
      category: slide.category.trim().slice(0, 80) || 'ทั่วไป',
      presenter: (slide.presenter || '').trim().slice(0, 150),
      fileName: (slide.fileName || '').trim().slice(0, 200),
      htmlContent: '',
      storageMode: 'chunked',
      chunkCount: chunks.length,
      byteSize: slide.byteSize,
      createdAt: slide.createdAt.slice(0, 64),
      updatedAt: slide.updatedAt.slice(0, 64),
    };
    await setDoc(doc(db, 'html_slides', safeId), metadataPayload);

    // Write chunks in batches of 8 to stay comfortably under Firestore's 10 MiB batch limit
    const BATCH_SIZE = 8;
    for (let start = 0; start < chunks.length; start += BATCH_SIZE) {
      const batch = writeBatch(db);
      const sliceEnd = Math.min(start + BATCH_SIZE, chunks.length);
      for (let idx = start; idx < sliceEnd; idx++) {
        const chunkId = `chunk_${String(idx).padStart(4, '0')}`;
        batch.set(doc(db, 'html_slides', safeId, 'chunks', chunkId), {
          index: idx,
          content: chunks[idx],
        });
      }
      await batch.commit();
    }

    // Delete any leftover old chunks beyond the new chunkCount
    const existingChunks = await getDocs(chunksCol);
    const staleRefs = existingChunks.docs.filter((d) => {
      const idx = (d.data() as { index?: number }).index;
      return typeof idx !== 'number' || idx >= chunks.length;
    });
    for (let start = 0; start < staleRefs.length; start += 20) {
      const cleanupBatch = writeBatch(db);
      staleRefs.slice(start, start + 20).forEach((d) => cleanupBatch.delete(d.ref));
      await cleanupBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `html_slides/${slide.id}`);
    throw err;
  }
}

export async function loadHtmlSlideFullContent(slide: HtmlSlide): Promise<string> {
  if (slide.storageMode !== 'chunked' && slide.htmlContent) {
    return slide.htmlContent;
  }

  try {
    const chunksSnap = await getDocs(collection(db, 'html_slides', slide.id, 'chunks'));
    const parts = chunksSnap.docs
      .map((d) => d.data() as { index: number; content: string })
      .sort((a, b) => a.index - b.index);
    if (slide.chunkCount && parts.length < slide.chunkCount) {
      throw new Error('Chunked slide content is incomplete');
    }
    return parts.map((p) => p.content).join('');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `html_slides/${slide.id}/chunks`);
    throw err;
  }
}

export async function deleteHtmlSlideFromFirestore(slideId: string) {
  try {
    const chunksSnap = await getDocs(collection(db, 'html_slides', slideId, 'chunks'));
    for (let start = 0; start < chunksSnap.docs.length; start += 20) {
      const batch = writeBatch(db);
      chunksSnap.docs.slice(start, start + 20).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'html_slides', slideId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `html_slides/${slideId}`);
    throw err;
  }
}

export async function resetFirestoreToDefaults() {
  const batch = writeBatch(db);

  const appsSnap = await getDocs(collection(db, 'apps'));
  appsSnap.forEach((d) => batch.delete(d.ref));

  const catsSnap = await getDocs(collection(db, 'categories'));
  catsSnap.forEach((d) => batch.delete(d.ref));

  const annSnap = await getDocs(collection(db, 'announcements'));
  annSnap.forEach((d) => batch.delete(d.ref));

  INITIAL_APPS.forEach((item) => {
    batch.set(doc(db, 'apps', item.id), item);
  });
  INITIAL_CATEGORIES.forEach((cat) => {
    batch.set(doc(db, 'categories', cat.id), cat);
  });
  INITIAL_ANNOUNCEMENTS.forEach((ann) => {
    batch.set(doc(db, 'announcements', ann.id), ann);
  });
  batch.set(doc(db, 'settings', 'general'), INITIAL_SETTINGS);

  await batch.commit();
}
