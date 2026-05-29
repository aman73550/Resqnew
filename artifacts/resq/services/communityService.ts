import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";

import { db, isFirebaseConfigured } from "./firebase";
import { sendEmergencyAlert } from "./notificationService";

export type CommunityType =
  | "Family"
  | "NGO"
  | "Political"
  | "Local Area"
  | "College"
  | "Office"
  | "Other";

export const COMMUNITY_TYPES: CommunityType[] = [
  "Family",
  "NGO",
  "Political",
  "Local Area",
  "College",
  "Office",
  "Other",
];

export interface Community {
  communityId: string;
  name: string;
  type: CommunityType;
  cityArea: string;
  createdBy: string;
  createdAt: number;
  inviteCode: string;
  isActive: boolean;
}

export interface CommunityMember {
  memberId: string;
  communityId: string;
  userId: string;
  displayName: string;
  role: "admin" | "member";
  status: "approved" | "pending" | "rejected" | "removed";
  joinedAt?: number;
  requestedAt: number;
}

export interface UserCommunity {
  community: Community;
  membership: CommunityMember;
}

const LOCAL_COMMUNITIES_KEY = "@resq_my_communities";
const APPROVED_IDS_KEY = "@resq_approved_community_ids";
const LAST_COMMUNITY_ALERT_KEY = "@resq_last_community_alert";
const COMMUNITY_ALERT_COOLDOWN_MS = 30 * 60 * 1000;
const ALERT_RECENT_WINDOW_MS = 30 * 60 * 1000;

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function generateLocalId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function toMs(val: unknown): number {
  if (typeof val === "number") return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === "function") {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function toCommunity(id: string, d: Record<string, unknown>): Community {
  return {
    communityId: id,
    name: d.name as string,
    type: d.type as CommunityType,
    cityArea: (d.cityArea as string) || "",
    createdBy: d.createdBy as string,
    createdAt: toMs(d.createdAt),
    inviteCode: d.inviteCode as string,
    isActive: (d.isActive as boolean) ?? true,
  };
}

function toMember(id: string, d: Record<string, unknown>): CommunityMember {
  return {
    memberId: id,
    communityId: d.communityId as string,
    userId: d.userId as string,
    displayName: (d.displayName as string) || "Member",
    role: d.role as "admin" | "member",
    status: d.status as CommunityMember["status"],
    joinedAt: d.joinedAt ? toMs(d.joinedAt) : undefined,
    requestedAt: toMs(d.requestedAt),
  };
}

async function saveLocalCommunities(communities: UserCommunity[]): Promise<void> {
  try {
    await AsyncStorage.setItem(LOCAL_COMMUNITIES_KEY, JSON.stringify(communities));
    const approvedIds = communities
      .filter((uc) => uc.membership.status === "approved")
      .map((uc) => uc.community.communityId);
    await AsyncStorage.setItem(APPROVED_IDS_KEY, JSON.stringify(approvedIds));
  } catch {}
}

export async function getLocalCommunities(): Promise<UserCommunity[]> {
  try {
    const str = await AsyncStorage.getItem(LOCAL_COMMUNITIES_KEY);
    if (!str) return [];
    return JSON.parse(str) as UserCommunity[];
  } catch {
    return [];
  }
}

export async function getApprovedCommunityIds(): Promise<string[]> {
  try {
    const str = await AsyncStorage.getItem(APPROVED_IDS_KEY);
    if (!str) return [];
    return JSON.parse(str) as string[];
  } catch {
    return [];
  }
}

export async function createCommunity(
  name: string,
  type: CommunityType,
  cityArea: string,
  creatorDeviceId: string,
  displayName: string,
): Promise<{ community: Community; error?: string }> {
  const inviteCode = generateInviteCode();
  const now = Date.now();

  const firestore = db;
  let communityId = generateLocalId();

  const communityData = {
    name: name.trim(),
    type,
    cityArea: cityArea.trim(),
    createdBy: creatorDeviceId,
    createdAt: now,
    inviteCode,
    isActive: true,
  };

  if (isFirebaseConfigured && firestore) {
    try {
      const ref = await addDoc(collection(firestore, "communities"), communityData);
      communityId = ref.id;

      const memberId = `${communityId}_${creatorDeviceId}`;
      await setDoc(doc(firestore, "communityMembers", memberId), {
        communityId,
        userId: creatorDeviceId,
        displayName,
        role: "admin",
        status: "approved",
        joinedAt: now,
        requestedAt: now,
      });
    } catch {
      return { community: {} as Community, error: "Failed to create community. Check your connection." };
    }
  }

  const community: Community = { ...communityData, communityId };
  const membership: CommunityMember = {
    memberId: `${communityId}_${creatorDeviceId}`,
    communityId,
    userId: creatorDeviceId,
    displayName,
    role: "admin",
    status: "approved",
    joinedAt: now,
    requestedAt: now,
  };

  const existing = await getLocalCommunities();
  await saveLocalCommunities([{ community, membership }, ...existing]);

  return { community };
}

export async function getUserCommunities(deviceId: string): Promise<UserCommunity[]> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) {
    return getLocalCommunities();
  }

  try {
    const membSnap = await getDocs(
      query(
        collection(firestore, "communityMembers"),
        where("userId", "==", deviceId),
        where("status", "in", ["approved", "pending"]),
      ),
    );

    const results: UserCommunity[] = [];
    for (const mDoc of membSnap.docs) {
      const membership = toMember(mDoc.id, mDoc.data() as Record<string, unknown>);
      try {
        const cSnap = await getDoc(doc(firestore, "communities", membership.communityId));
        if (cSnap.exists() && (cSnap.data() as Record<string, unknown>).isActive) {
          results.push({
            community: toCommunity(cSnap.id, cSnap.data() as Record<string, unknown>),
            membership,
          });
        }
      } catch {}
    }

    await saveLocalCommunities(results);
    return results;
  } catch {
    return getLocalCommunities();
  }
}

export async function requestJoinCommunity(
  inviteCode: string,
  deviceId: string,
  displayName: string,
): Promise<{ success: boolean; community?: Community; error?: string }> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) {
    return {
      success: false,
      error: "Firebase is required to join communities. Please configure Firebase first.",
    };
  }

  try {
    const snap = await getDocs(
      query(
        collection(firestore, "communities"),
        where("inviteCode", "==", inviteCode.toUpperCase().trim()),
        where("isActive", "==", true),
      ),
    );

    if (snap.empty) {
      return { success: false, error: "Invalid invite code. Please check and try again." };
    }

    const commDoc = snap.docs[0];
    const community = toCommunity(commDoc.id, commDoc.data() as Record<string, unknown>);
    const memberId = `${community.communityId}_${deviceId}`;
    const existingSnap = await getDoc(doc(firestore, "communityMembers", memberId));

    if (existingSnap.exists()) {
      const s = (existingSnap.data() as Record<string, unknown>).status;
      if (s === "approved") return { success: false, error: "You are already a member." };
      if (s === "pending") return { success: false, error: "Your request is already pending." };
      if (s === "rejected" || s === "removed") {
        return { success: false, error: "You cannot rejoin this community." };
      }
    }

    const now = Date.now();
    await setDoc(doc(firestore, "communityMembers", memberId), {
      communityId: community.communityId,
      userId: deviceId,
      displayName: displayName.trim() || "Member",
      role: "member",
      status: "pending",
      requestedAt: now,
    });

    const membership: CommunityMember = {
      memberId,
      communityId: community.communityId,
      userId: deviceId,
      displayName: displayName.trim() || "Member",
      role: "member",
      status: "pending",
      requestedAt: now,
    };

    const existing = await getLocalCommunities();
    await saveLocalCommunities([
      { community, membership },
      ...existing.filter((uc) => uc.community.communityId !== community.communityId),
    ]);

    return { success: true, community };
  } catch {
    return { success: false, error: "Something went wrong. Please try again." };
  }
}

export async function getCommunityById(communityId: string): Promise<Community | null> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) {
    const local = await getLocalCommunities();
    return local.find((uc) => uc.community.communityId === communityId)?.community ?? null;
  }
  try {
    const snap = await getDoc(doc(firestore, "communities", communityId));
    if (!snap.exists()) return null;
    return toCommunity(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function getCommunityMembers(
  communityId: string,
  requestingDeviceId: string,
): Promise<CommunityMember[]> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) return [];
  try {
    const mySnap = await getDoc(
      doc(firestore, "communityMembers", `${communityId}_${requestingDeviceId}`),
    );
    if (!mySnap.exists() || (mySnap.data() as Record<string, unknown>).status !== "approved") {
      return [];
    }
    const snap = await getDocs(
      query(
        collection(firestore, "communityMembers"),
        where("communityId", "==", communityId),
        where("status", "==", "approved"),
      ),
    );
    return snap.docs.map((d) => toMember(d.id, d.data() as Record<string, unknown>));
  } catch {
    return [];
  }
}

export async function getPendingRequests(
  communityId: string,
  adminDeviceId: string,
): Promise<CommunityMember[]> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) return [];
  try {
    const adminSnap = await getDoc(
      doc(firestore, "communityMembers", `${communityId}_${adminDeviceId}`),
    );
    const adminData = adminSnap.data() as Record<string, unknown> | undefined;
    if (!adminSnap.exists() || adminData?.role !== "admin" || adminData?.status !== "approved") {
      return [];
    }
    const snap = await getDocs(
      query(
        collection(firestore, "communityMembers"),
        where("communityId", "==", communityId),
        where("status", "==", "pending"),
      ),
    );
    return snap.docs.map((d) => toMember(d.id, d.data() as Record<string, unknown>));
  } catch {
    return [];
  }
}

export async function getMyMembership(
  communityId: string,
  deviceId: string,
): Promise<CommunityMember | null> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) {
    const local = await getLocalCommunities();
    return (
      local.find((uc) => uc.community.communityId === communityId)?.membership ?? null
    );
  }
  try {
    const snap = await getDoc(
      doc(firestore, "communityMembers", `${communityId}_${deviceId}`),
    );
    if (!snap.exists()) return null;
    return toMember(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

async function verifyAdmin(communityId: string, adminDeviceId: string): Promise<boolean> {
  const firestore = db;
  if (!firestore) return false;
  try {
    const snap = await getDoc(
      doc(firestore, "communityMembers", `${communityId}_${adminDeviceId}`),
    );
    if (!snap.exists()) return false;
    const d = snap.data() as Record<string, unknown>;
    return d.role === "admin" && d.status === "approved";
  } catch {
    return false;
  }
}

export async function approveMember(communityId: string, memberUserId: string, adminDeviceId: string): Promise<void> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) return;
  if (!(await verifyAdmin(communityId, adminDeviceId))) return;
  await updateDoc(doc(firestore, "communityMembers", `${communityId}_${memberUserId}`), { status: "approved", joinedAt: Date.now() });
}

export async function rejectMember(communityId: string, memberUserId: string, adminDeviceId: string): Promise<void> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) return;
  if (!(await verifyAdmin(communityId, adminDeviceId))) return;
  await updateDoc(doc(firestore, "communityMembers", `${communityId}_${memberUserId}`), { status: "rejected" });
}

export async function removeMember(communityId: string, memberUserId: string, adminDeviceId: string): Promise<void> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) return;
  if (memberUserId === adminDeviceId) return;
  if (!(await verifyAdmin(communityId, adminDeviceId))) return;
  await updateDoc(doc(firestore, "communityMembers", `${communityId}_${memberUserId}`), { status: "removed" });
}

export async function promoteMember(communityId: string, memberUserId: string, adminDeviceId: string): Promise<void> {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore) return;
  if (!(await verifyAdmin(communityId, adminDeviceId))) return;
  await updateDoc(doc(firestore, "communityMembers", `${communityId}_${memberUserId}`), { role: "admin" });
}

export async function leaveCommunity(communityId: string, deviceId: string): Promise<void> {
  const firestore = db;
  if (isFirebaseConfigured && firestore) {
    try {
      await updateDoc(doc(firestore, "communityMembers", `${communityId}_${deviceId}`), { status: "removed" });
    } catch {}
  }
  const existing = await getLocalCommunities();
  await saveLocalCommunities(existing.filter((uc) => uc.community.communityId !== communityId));
}

export async function deleteCommunity(communityId: string, adminDeviceId: string): Promise<void> {
  const firestore = db;
  if (isFirebaseConfigured && firestore) {
    if (!(await verifyAdmin(communityId, adminDeviceId))) return;
    try {
      await updateDoc(doc(firestore, "communities", communityId), { isActive: false });
    } catch {}
  }
  const existing = await getLocalCommunities();
  await saveLocalCommunities(existing.filter((uc) => uc.community.communityId !== communityId));
}

export interface CommunityAlertMeta {
  reporterName?: string;
  reporterType?: string;
  reporterThumbUri?: string | null;
}

export async function sendCommunityAlerts(
  emergencyEventId: string,
  communityIds: string[],
  senderDeviceId: string,
  lat: number,
  lng: number,
  description: string,
  emergencyType: string,
  timestamp: number,
  meta?: CommunityAlertMeta,
): Promise<{ sent: boolean; error?: string }> {
  if (communityIds.length === 0) return { sent: false };

  const lastStr = await AsyncStorage.getItem(LAST_COMMUNITY_ALERT_KEY);
  if (lastStr && Date.now() - parseInt(lastStr, 10) < COMMUNITY_ALERT_COOLDOWN_MS) {
    return { sent: false, error: "Community alerts are on cooldown (30 min)." };
  }

  const firestore = db;
  if (!isFirebaseConfigured || !firestore) {
    return { sent: false, error: "Firebase required for community alerts." };
  }

  try {
    await addDoc(collection(firestore, "communityAlerts"), {
      emergencyEventId,
      communityIds,
      senderDeviceId,
      location: { latitude: lat, longitude: lng },
      description,
      emergencyType,
      timestamp,
      createdAt: Date.now(),
      status: "sent",
      ...(meta?.reporterName ? { reporterName: meta.reporterName } : {}),
      ...(meta?.reporterType ? { reporterType: meta.reporterType } : {}),
      ...(meta?.reporterThumbUri ? { reporterThumbUri: meta.reporterThumbUri } : {}),
    });
    await AsyncStorage.setItem(LAST_COMMUNITY_ALERT_KEY, Date.now().toString());
    return { sent: true };
  } catch {
    return { sent: false, error: "Failed to send. Please try again." };
  }
}

export function startCommunityAlertListener(
  userCommunityIds: string[],
  deviceId: string,
  onNewAlert: (alert: {
    communityAlertId: string;
    eventId: string;
    lat: number;
    lng: number;
    description: string;
    emergencyType: string;
    timestamp: number;
    communityName?: string;
    reporterName?: string;
    reporterType?: string;
    reporterThumbUri?: string;
  }) => void,
): Unsubscribe {
  const firestore = db;
  if (!isFirebaseConfigured || !firestore || userCommunityIds.length === 0) {
    return () => {};
  }

  const seenIds = new Set<string>();
  const recentCutoff = Date.now() - ALERT_RECENT_WINDOW_MS;

  const q = query(
    collection(firestore, "communityAlerts"),
    where("communityIds", "array-contains-any", userCommunityIds.slice(0, 10)),
  );

  return onSnapshot(q, (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type !== "added") return;
      const alertId = change.doc.id;
      if (seenIds.has(alertId)) return;
      const data = change.doc.data() as Record<string, unknown>;
      if ((data.senderDeviceId as string) === deviceId) return;
      if ((data.createdAt as number) < recentCutoff) return;
      seenIds.add(alertId);

      const loc = data.location as { latitude: number; longitude: number };
      const reporterName = data.reporterName as string | undefined;
      const reporterType = data.reporterType as string | undefined;
      const reporterThumbUri = data.reporterThumbUri as string | undefined;

      const description = reporterName
        ? `${reporterName} may need urgent help. Tap to view live location.`
        : "A community member may need urgent help. Tap to view live location.";

      const payload = {
        communityAlertId: alertId,
        eventId: data.emergencyEventId as string,
        lat: loc.latitude,
        lng: loc.longitude,
        description,
        emergencyType: (data.emergencyType as string) || "Emergency",
        timestamp: data.timestamp as number,
        reporterName,
        reporterType,
        reporterThumbUri,
      };

      void sendEmergencyAlert({
        eventId: payload.eventId,
        lat: payload.lat,
        lng: payload.lng,
        distance: 0,
        description: payload.description,
        emergencyType: payload.emergencyType,
        timestamp: payload.timestamp,
        isCommunityAlert: true,
        reporterName,
        reporterType,
        reporterThumbUri: reporterThumbUri ?? null,
      });

      onNewAlert(payload);
    });
  }, () => {});
}
