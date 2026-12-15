import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Text,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Image,
  Linking,
  Share,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, borderRadius, typography } from '../constants/theme';
import { ROLES } from '../constants/config';
import { getPendingRegistrations, getApprovedUsers, approveUser, rejectUser, updateUserRole } from '../services/authService';
import { getPendingEventRegistrations, approveEventRegistration, rejectEventRegistration, getEventRegistrationsByEvent } from '../services/eventRegistrationService';
import { getPendingMerchOrders, approveMerchOrder, rejectMerchOrder } from '../services/merchService';
import { getOpenContentReports, hidePrayerRequest, resolveContentReport } from '../services/firestoreService';
import { useUser } from '../context/UserContext';

const AdminScreen = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { user: reviewer } = useUser();
  // Only Admins can approve/reject user registrations (firestore.rules
  // grants that to isAdmin() only) — Leaders get Payments review instead.
  const isAdminReviewer = reviewer?.role === ROLES.ADMIN;
  // Reported content is admins only — firestore.rules restricts contentReports
  // to isAdmin(), so showing a leader the tab would only ever load nothing.
  const TABS = isAdminReviewer
    ? ['Pending', 'Payments', 'Merch Orders', 'Reported', 'Users', 'Events', 'Actions']
    : ['Payments', 'Merch Orders', 'Events', 'Actions'];
  const [pendingUsers, setPendingUsers] = useState([]);
  const [approvedUsers, setApprovedUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [pendingEventPayments, setPendingEventPayments] = useState([]);
  const [pendingMerchOrders, setPendingMerchOrders] = useState([]);
  const [eventGroups, setEventGroups] = useState([]);
  const [expandedEventIds, setExpandedEventIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState(isAdminReviewer ? 'Pending' : 'Payments');
  // A "waiting for your approval" notification opens this screen on the tab that
  // holds the item. Ignored if this reviewer doesn't have that tab (a leader has
  // no Pending tab), and applied again if the screen is already open.
  const requestedTab = route?.params?.tab;
  useEffect(() => {
    if (requestedTab && TABS.includes(requestedTab)) setActiveTab(requestedTab);
  }, [requestedTab]);
  // Arrays, not a single id — otherwise acting on item B while item A is
  // still processing reassigns the shared id to B, which makes A's buttons
  // reappear and lets it be re-tapped (double-fire) while its own request
  // is still in flight.
  const [processingUids, setProcessingUids] = useState([]);
  const [processingRegistrationIds, setProcessingRegistrationIds] = useState([]);
  const [processingOrderIds, setProcessingOrderIds] = useState([]);
  const [viewingRegistrationProof, setViewingRegistrationProof] = useState(null);
  const [viewingOrderProof, setViewingOrderProof] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [contentReports, setContentReports] = useState([]);
  const [processingReportIds, setProcessingReportIds] = useState([]);
  const [roleTarget, setRoleTarget] = useState(null); // approved user whose role is being changed
  const [roleSubmitting, setRoleSubmitting] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null); // { kind: 'user'|'payment'|'order', item }
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [users, registrations, orders, groups, reports, approved] = await Promise.all([
        isAdminReviewer ? getPendingRegistrations() : Promise.resolve([]),
        getPendingEventRegistrations(reviewer?.role, reviewer?.congregation),
        getPendingMerchOrders(reviewer?.role, reviewer?.congregation),
        getEventRegistrationsByEvent(reviewer?.role, reviewer?.congregation),
        isAdminReviewer ? getOpenContentReports() : Promise.resolve([]),
        isAdminReviewer ? getApprovedUsers() : Promise.resolve([]),
      ]);
      setPendingUsers(users);
      setPendingEventPayments(registrations);
      setPendingMerchOrders(orders);
      setEventGroups(groups);
      setContentReports(reports);
      setApprovedUsers(approved);
      setLoadError(false);
    } catch {
      setLoadError(true);
      Alert.alert('Error', 'Failed to load admin data. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [reviewer, isAdminReviewer]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAll();
  };

  // Both outcomes close the report; they differ only in whether the request
  // also comes off the wall. Hidden rather than deleted, so there is still
  // something to point at if the author asks why it disappeared.
  const finishReport = async (report, { hide }) => {
    setProcessingReportIds(prev => [...prev, report.id]);
    try {
      if (hide) await hidePrayerRequest(report.requestId, reviewer?.uid);
      await resolveContentReport(report.id, reviewer?.uid, hide ? 'actioned' : 'dismissed');
      setContentReports(prev => prev.filter(r => r.id !== report.id));
    } catch (e) {
      Alert.alert('Error', e?.message || 'Failed to update this report');
    } finally {
      setProcessingReportIds(prev => prev.filter(id => id !== report.id));
    }
  };

  const handleRemoveReported = (report) => {
    Alert.alert(
      'Remove from wall?',
      'This prayer request will no longer be visible to any member.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => finishReport(report, { hide: true }) },
      ]
    );
  };

  const handleDismissReport = (report) => finishReport(report, { hide: false });

  const saveRole = async (user, role) => {
    setRoleSubmitting(true);
    try {
      await updateUserRole(user.uid, role);
      setApprovedUsers(prev => prev.map(u => (u.uid === user.uid ? { ...u, role } : u)));
      setRoleTarget(null);
    } catch (e) {
      Alert.alert('Error', e?.message || 'Failed to update role. Please try again.');
    } finally {
      setRoleSubmitting(false);
    }
  };

  const handleSelectRole = (user, role) => {
    if (role === user.role) {
      setRoleTarget(null);
      return;
    }
    const label = role.charAt(0).toUpperCase() + role.slice(1);
    Alert.alert(
      'Change Role',
      `Change ${user.name} from ${user.role} to ${label}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Change', onPress: () => saveRole(user, role) },
      ]
    );
  };

  const handleApprove = (user) => {
    Alert.alert(
      'Approve Account',
      `Approve ${user.name} as ${user.role}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            setProcessingUids(prev => [...prev, user.uid]);
            try {
              await approveUser(user.uid);
              setPendingUsers(prev => prev.filter(u => u.uid !== user.uid));
            } catch {
              Alert.alert('Error', 'Failed to approve user. Please try again.');
            } finally {
              setProcessingUids(prev => prev.filter(id => id !== user.uid));
            }
          },
        },
      ]
    );
  };

  // All three reject flows go through one modal so the reviewer can give an
  // optional reason — it's surfaced to the member in their notification and
  // on the rejected item (Alert.prompt would be iOS-only).
  const handleReject = (user) => setRejectTarget({ kind: 'user', item: user });

  const closeRejectModal = () => {
    setRejectTarget(null);
    setRejectReason('');
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    const { kind, item } = rejectTarget;
    const reason = rejectReason.trim();
    setRejectSubmitting(true);
    try {
      if (kind === 'user') {
        await rejectUser(item.uid, reason);
        setPendingUsers(prev => prev.filter(u => u.uid !== item.uid));
      } else if (kind === 'payment') {
        // Someone registered on a leader's behalf has no account to notify, so
        // the outcome goes to the leader who registered them, naming the person.
        await (item.userId
          ? rejectEventRegistration(item.id, item.userId, reviewer?.uid, reason)
          : rejectEventRegistration(item.id, item.registeredBy, reviewer?.uid, reason, item.userName));
        setPendingEventPayments(prev => prev.filter(r => r.id !== item.id));
      } else {
        await rejectMerchOrder(item.id, item.userId, reviewer?.uid, reason);
        setPendingMerchOrders(prev => prev.filter(o => o.id !== item.id));
      }
      closeRejectModal();
    } catch {
      Alert.alert('Error', 'Failed to reject. Please try again.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleApproveEventPayment = (registration) => {
    Alert.alert('Approve Payment', `Approve proof of payment from ${registration.userName} for ${registration.eventName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        onPress: async () => {
          setProcessingRegistrationIds(prev => [...prev, registration.id]);
          try {
            await (registration.userId
              ? approveEventRegistration(registration.id, registration.userId, reviewer?.uid)
              : approveEventRegistration(registration.id, registration.registeredBy, reviewer?.uid, registration.userName));
            setPendingEventPayments(prev => prev.filter(r => r.id !== registration.id));
          } catch {
            Alert.alert('Error', 'Failed to approve payment. Please try again.');
          } finally {
            setProcessingRegistrationIds(prev => prev.filter(id => id !== registration.id));
          }
        },
      },
    ]);
  };

  const handleRejectEventPayment = (registration) => {
    setRejectTarget({ kind: 'payment', item: registration });
  };

  const handleApproveMerchOrder = (order) => {
    Alert.alert('Approve Order', `Approve ${order.itemName} order from ${order.userName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        onPress: async () => {
          setProcessingOrderIds(prev => [...prev, order.id]);
          try {
            await approveMerchOrder(order.id, order.userId, reviewer?.uid);
            setPendingMerchOrders(prev => prev.filter(o => o.id !== order.id));
          } catch {
            Alert.alert('Error', 'Failed to approve order. Please try again.');
          } finally {
            setProcessingOrderIds(prev => prev.filter(id => id !== order.id));
          }
        },
      },
    ]);
  };

  const handleRejectMerchOrder = (order) => {
    setRejectTarget({ kind: 'order', item: order });
  };

  // Fields read straight from Firestore are Timestamps, which `new Date()`
  // can't parse (it gives "Invalid Date"), so unwrap those first. Anything that
  // still isn't a date reads N/A rather than "Invalid Date".
  const formatDate = (date) => {
    if (!date) return 'N/A';
    const parsed = new Date(date.toDate ? date.toDate() : date);
    if (isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const REG_STATUS = {
    confirmed: { label: 'Registered', color: colors.green },
    approved: { label: 'Paid ✓', color: colors.green },
    awaiting_payment: { label: 'Awaiting Payment', color: '#E67E22' },
    payment_submitted: { label: 'Under Review', color: colors.accent },
    rejected: { label: 'Rejected', color: colors.red },
  };

  const toggleEventExpanded = (eventId) => {
    setExpandedEventIds(prev =>
      prev.includes(eventId) ? prev.filter(id => id !== eventId) : [...prev, eventId]
    );
  };

  const shareAttendeeCsv = async (group) => {
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = group.attendees.map(a =>
      [
        a.userName,
        a.congregation,
        a.district,
        REG_STATUS[a.status]?.label || a.status,
        formatDate(a.registeredAt?.toDate?.() || a.registeredAt),
        a.registeredByName || '',
      ].map(esc).join(',')
    );
    try {
      await Share.share({
        title: `${group.eventName} — Attendees`,
        message: ['name,congregation,district,status,registered,registered by', ...rows].join('\n'),
      });
    } catch {
      // User dismissed the share sheet — nothing to do
    }
  };

  const roleColor = (role) => {
    if (role === ROLES.ADMIN) return colors.red;
    if (role === ROLES.LEADER) return colors.blue;
    return colors.roleMember;
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Admin Panel</Text>
          <Text style={styles.headerSub}>User Management</Text>
        </View>
        <View style={styles.badgeWrap}>
          {(pendingUsers.length + pendingEventPayments.length + pendingMerchOrders.length) > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pendingUsers.length + pendingEventPayments.length + pendingMerchOrders.length}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab}
              {tab === 'Pending' && pendingUsers.length > 0 ? ` (${pendingUsers.length})` : ''}
              {tab === 'Payments' && pendingEventPayments.length > 0 ? ` (${pendingEventPayments.length})` : ''}
              {tab === 'Merch Orders' && pendingMerchOrders.length > 0 ? ` (${pendingMerchOrders.length})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : activeTab === 'Pending' ? (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
          showsVerticalScrollIndicator={false}
        >
          {pendingUsers.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>{loadError ? '⚠️' : '✅'}</Text>
              <Text style={styles.emptyTitle}>{loadError ? 'Failed to load' : 'All caught up!'}</Text>
              <Text style={styles.emptyText}>
                {loadError ? 'Pull down to retry.' : 'No pending registrations at this time.'}
              </Text>
            </View>
          ) : (
            pendingUsers.map(user => (
              <View key={user.uid} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{user.name?.[0]?.toUpperCase() || '?'}</Text>
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.userName}>{user.name}</Text>
                    <Text style={styles.userEmail}>{user.email}</Text>
                    <View style={[styles.rolePill, { borderColor: roleColor(user.role) }]}>
                      <Text style={[styles.rolePillText, { color: roleColor(user.role) }]}>
                        {user.role?.charAt(0).toUpperCase() + user.role?.slice(1)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.meta}>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Congregation</Text>
                    <Text style={styles.metaValue}>{user.congregation || 'N/A'}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>District</Text>
                    <Text style={styles.metaValue}>{user.district || 'N/A'}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Registered</Text>
                    <Text style={styles.metaValue}>{formatDate(user.createdAt)}</Text>
                  </View>
                  {user.phone && (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Phone</Text>
                      <Text style={styles.metaValue}>{user.phone}</Text>
                    </View>
                  )}
                </View>

                {processingUids.includes(user.uid) ? (
                  <ActivityIndicator style={styles.spinner} color={colors.accent} />
                ) : (
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => handleReject(user)}
                    >
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => handleApprove(user)}
                    >
                      <Text style={styles.approveBtnText}>Approve</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>
      ) : activeTab === 'Payments' ? (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
          showsVerticalScrollIndicator={false}
        >
          {pendingEventPayments.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>{loadError ? '⚠️' : '✅'}</Text>
              <Text style={styles.emptyTitle}>{loadError ? 'Failed to load' : 'All caught up!'}</Text>
              <Text style={styles.emptyText}>
                {loadError ? 'Pull down to retry.' : 'No pending proof of payments.'}
              </Text>
            </View>
          ) : (
            pendingEventPayments.map(registration => (
              <View key={registration.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{registration.userName?.[0]?.toUpperCase() || '?'}</Text>
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.userName}>{registration.userName}</Text>
                    <Text style={styles.userEmail}>{registration.eventName}</Text>
                    <View style={[styles.rolePill, { borderColor: colors.accent }]}>
                      <Text style={[styles.rolePillText, { color: colors.accent }]}>
                        {registration.mimeType?.includes('pdf') ? '📄 PDF' : '🖼 Image'}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.meta}>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Amount</Text>
                    <Text style={styles.metaValue}>{registration.currency}{registration.registrationFee}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Congregation</Text>
                    <Text style={styles.metaValue}>{registration.congregation || 'N/A'}</Text>
                  </View>
                  {registration.registeredBy ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Registered by</Text>
                      <Text style={styles.metaValue}>{registration.registeredByName || 'A leader'}</Text>
                    </View>
                  ) : null}
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>File</Text>
                    <Text style={styles.metaValue} numberOfLines={1}>{registration.fileName}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Submitted</Text>
                    <Text style={styles.metaValue}>{formatDate(registration.paymentSubmittedAt?.toDate?.() || registration.paymentSubmittedAt)}</Text>
                  </View>
                </View>
                {/* View button */}
                <TouchableOpacity
                  style={styles.viewBtn}
                  onPress={() => {
                    if (registration.mimeType?.includes('pdf')) {
                      Linking.openURL(registration.fileUrl).catch(() => Alert.alert('Error', 'Could not open file.'));
                    } else {
                      setViewingRegistrationProof(registration);
                    }
                  }}
                >
                  <Text style={styles.viewBtnText}>👁  View Proof of Payment</Text>
                </TouchableOpacity>

                {registration.registeredBy && registration.registeredBy === reviewer?.uid ? (
                  // firestore.rules refuses this too; the note saves the tap.
                  <Text style={styles.ownRegistrationNote}>
                    You registered {registration.userName}, so another leader or an admin needs to review this payment.
                  </Text>
                ) : processingRegistrationIds.includes(registration.id) ? (
                  <ActivityIndicator style={styles.spinner} color={colors.accent} />
                ) : (
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => handleRejectEventPayment(registration)}
                    >
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => handleApproveEventPayment(registration)}
                    >
                      <Text style={styles.approveBtnText}>Approve</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>
      ) : activeTab === 'Merch Orders' ? (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
          showsVerticalScrollIndicator={false}
        >
          {pendingMerchOrders.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>{loadError ? '⚠️' : '✅'}</Text>
              <Text style={styles.emptyTitle}>{loadError ? 'Failed to load' : 'All caught up!'}</Text>
              <Text style={styles.emptyText}>
                {loadError ? 'Pull down to retry.' : 'No merch orders awaiting review.'}
              </Text>
            </View>
          ) : (
            pendingMerchOrders.map(order => (
              <View key={order.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{order.userName?.[0]?.toUpperCase() || '?'}</Text>
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.userName}>{order.userName}</Text>
                    <Text style={styles.userEmail}>{order.itemName}</Text>
                    <View style={[styles.rolePill, { borderColor: colors.accent }]}>
                      <Text style={[styles.rolePillText, { color: colors.accent }]}>
                        {order.size ? `Size ${order.size} · ` : ''}Qty {order.quantity}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.meta}>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Amount</Text>
                    <Text style={styles.metaValue}>{order.currency}{order.totalAmount}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>District</Text>
                    <Text style={styles.metaValue}>{order.district || 'N/A'}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Submitted</Text>
                    <Text style={styles.metaValue}>{formatDate(order.paymentSubmittedAt?.toDate?.() || order.paymentSubmittedAt)}</Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.viewBtn}
                  onPress={() => {
                    if (order.mimeType?.includes('pdf')) {
                      Linking.openURL(order.fileUrl).catch(() => Alert.alert('Error', 'Could not open file.'));
                    } else {
                      setViewingOrderProof(order);
                    }
                  }}
                >
                  <Text style={styles.viewBtnText}>👁  View Proof of Payment</Text>
                </TouchableOpacity>

                {processingOrderIds.includes(order.id) ? (
                  <ActivityIndicator style={styles.spinner} color={colors.accent} />
                ) : (
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => handleRejectMerchOrder(order)}
                    >
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => handleApproveMerchOrder(order)}
                    >
                      <Text style={styles.approveBtnText}>Approve</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>
      ) : activeTab === 'Reported' ? (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
          showsVerticalScrollIndicator={false}
        >
          {contentReports.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>{loadError ? '⚠️' : '✅'}</Text>
              <Text style={styles.emptyTitle}>{loadError ? 'Failed to load' : 'Nothing reported'}</Text>
              <Text style={styles.emptyText}>
                {loadError ? 'Pull down to retry.' : 'No prayer requests are awaiting review.'}
              </Text>
            </View>
          ) : (
            contentReports.map(report => {
              const busy = processingReportIds.includes(report.id);
              return (
                <View key={report.id} style={styles.card}>
                  <Text style={styles.userName}>{report.requestTitle || 'Prayer Request'}</Text>
                  <Text style={styles.reportBody}>{report.requestBody || '(no text recorded)'}</Text>
                  {report.reason ? (
                    <Text style={styles.reportReason}>Reason given: {report.reason}</Text>
                  ) : null}
                  <Text style={styles.reportMeta}>
                    Reported {report.createdAt ? new Date(report.createdAt).toLocaleDateString() : ''}
                  </Text>
                  {busy ? (
                    <ActivityIndicator style={styles.spinner} color={colors.accent} />
                  ) : (
                    <View style={styles.actions}>
                      <TouchableOpacity
                        style={styles.rejectBtn}
                        onPress={() => handleRemoveReported(report)}
                      >
                        <Text style={styles.rejectBtnText}>Remove from wall</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.approveBtn}
                        onPress={() => handleDismissReport(report)}
                      >
                        <Text style={styles.approveBtnText}>Keep it</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      ) : activeTab === 'Users' ? (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.roleCounts}>
            {[
              { key: 'all', label: 'All', color: colors.roleAll, count: approvedUsers.length },
              ...[ROLES.ADMIN, ROLES.LEADER, ROLES.MEMBER].map(role => ({
                key: role,
                label: `${role.charAt(0).toUpperCase() + role.slice(1)}s`,
                color: roleColor(role),
                count: approvedUsers.filter(u => u.role === role).length,
              })),
            ].map(chip => (
              <TouchableOpacity
                key={chip.key}
                style={[
                  styles.roleCountChip,
                  { borderColor: chip.color },
                  roleFilter === chip.key && { backgroundColor: chip.color },
                ]}
                onPress={() => setRoleFilter(chip.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: roleFilter === chip.key }}
              >
                <Text style={[styles.roleCountNumber, { color: roleFilter === chip.key ? colors.white : chip.color }]}>
                  {chip.count}
                </Text>
                <Text style={[styles.roleCountLabel, roleFilter === chip.key && { color: colors.white }]}>
                  {chip.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={styles.userSearch}
            value={userSearch}
            onChangeText={setUserSearch}
            placeholder="Search by name or email"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {(() => {
            const term = userSearch.trim().toLowerCase();
            const shown = approvedUsers
              .filter(u => roleFilter === 'all' || u.role === roleFilter)
              .filter(u => !term || u.name?.toLowerCase().includes(term) || u.email?.toLowerCase().includes(term))
              .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            if (shown.length === 0) {
              return (
                <View style={styles.empty}>
                  <Text style={styles.emptyIcon}>{loadError ? '⚠️' : '👥'}</Text>
                  <Text style={styles.emptyTitle}>{loadError ? 'Failed to load' : 'No users found'}</Text>
                </View>
              );
            }
            return shown.map(user => (
              <View key={user.uid} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{user.name?.[0]?.toUpperCase() || '?'}</Text>
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.userName}>{user.name}</Text>
                    <Text style={styles.userEmail}>{user.email}</Text>
                    <Text style={styles.userCongregation}>{user.congregation || 'No congregation'}</Text>
                    <View style={[styles.rolePill, { borderColor: roleColor(user.role) }]}>
                      <Text style={[styles.rolePillText, { color: roleColor(user.role) }]}>
                        {user.role?.charAt(0).toUpperCase() + user.role?.slice(1)}
                      </Text>
                    </View>
                  </View>
                </View>
                {user.uid !== reviewer?.uid && (
                  <TouchableOpacity
                    style={styles.changeRoleBtn}
                    onPress={() => setRoleTarget(user)}
                    accessibilityRole="button"
                    accessibilityLabel={`Change role for ${user.name}`}
                  >
                    <Text style={styles.changeRoleBtnText}>Change Role</Text>
                  </TouchableOpacity>
                )}
              </View>
            ));
          })()}
        </ScrollView>
      ) : activeTab === 'Events' ? (
        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.accent]} />}
          showsVerticalScrollIndicator={false}
        >
          {eventGroups.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>{loadError ? '⚠️' : '📅'}</Text>
              <Text style={styles.emptyTitle}>{loadError ? 'Failed to load' : 'No Registrations Yet'}</Text>
              <Text style={styles.emptyText}>
                {loadError ? 'Pull down to retry.' : 'Event registrations will appear here.'}
              </Text>
            </View>
          ) : (
            eventGroups.map(group => {
              const isOpen = expandedEventIds.includes(group.eventId);
              const paidCount = group.attendees.filter(a => a.status === 'approved').length;
              const hasPaidEvent = group.attendees.some(a => a.requiresPayment);
              return (
                <View key={group.eventId} style={styles.card}>
                  <TouchableOpacity onPress={() => toggleEventExpanded(group.eventId)}>
                    <View style={styles.eventHeaderRow}>
                      <View style={styles.eventHeaderInfo}>
                        <Text style={styles.userName}>{group.eventName}</Text>
                        <Text style={styles.userEmail}>
                          {formatDate(group.eventDate?.toDate?.() || group.eventDate)}
                        </Text>
                        <Text style={styles.eventCount}>
                          {group.attendees.length} registered
                          {hasPaidEvent ? ` · ${paidCount} paid` : ' · free event'}
                        </Text>
                      </View>
                      <Text style={styles.eventChevron}>{isOpen ? '˅' : '›'}</Text>
                    </View>
                  </TouchableOpacity>

                  {isOpen && (
                    <View style={styles.attendeeList}>
                      {group.attendees.map(a => (
                        <View key={a.id} style={styles.attendeeRow}>
                          <View style={styles.attendeeInfo}>
                            <Text style={styles.attendeeName}>{a.userName || 'Unknown'}</Text>
                            <Text style={styles.attendeeCong}>{a.congregation || 'N/A'}</Text>
                            {a.registeredByName ? (
                              <Text style={styles.attendeeCong}>Registered by {a.registeredByName}</Text>
                            ) : null}
                          </View>
                          <View style={[styles.statusPill, { borderColor: (REG_STATUS[a.status]?.color || colors.textSecondary) }]}>
                            <Text style={[styles.statusPillText, { color: (REG_STATUS[a.status]?.color || colors.textSecondary) }]}>
                              {REG_STATUS[a.status]?.label || a.status}
                            </Text>
                          </View>
                        </View>
                      ))}
                      <TouchableOpacity style={styles.viewBtn} onPress={() => shareAttendeeCsv(group)}>
                        <Text style={styles.viewBtnText}>⬆  Share Attendee List (CSV)</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={[styles.list, { paddingBottom: spacing.xxxl + insets.bottom }]} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            {isAdminReviewer && (
              <TouchableOpacity style={styles.actionRow} onPress={() => setActiveTab('Pending')}>
                <Text style={styles.actionIcon}>⏳</Text>
                <View style={styles.actionText}>
                  <Text style={styles.actionLabel}>Pending Approvals</Text>
                  <Text style={styles.actionSub}>{pendingUsers.length} users awaiting approval</Text>
                </View>
                <Text style={styles.actionArrow}>›</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.actionRow} onPress={() => setActiveTab('Payments')}>
              <Text style={styles.actionIcon}>💳</Text>
              <View style={styles.actionText}>
                <Text style={styles.actionLabel}>Proof of Payments</Text>
                <Text style={styles.actionSub}>{pendingEventPayments.length} payments awaiting review</Text>
              </View>
              <Text style={styles.actionArrow}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionRow} onPress={() => setActiveTab('Merch Orders')}>
              <Text style={styles.actionIcon}>🛍️</Text>
              <View style={styles.actionText}>
                <Text style={styles.actionLabel}>Merch Orders</Text>
                <Text style={styles.actionSub}>{pendingMerchOrders.length} orders awaiting review</Text>
              </View>
              <Text style={styles.actionArrow}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionRow} onPress={() => setActiveTab('Events')}>
              <Text style={styles.actionIcon}>📅</Text>
              <View style={styles.actionText}>
                <Text style={styles.actionLabel}>Event Registrations</Text>
                <Text style={styles.actionSub}>
                  {eventGroups.reduce((n, g) => n + g.attendees.length, 0)} registrations across {eventGroups.length} events
                </Text>
              </View>
              <Text style={styles.actionArrow}>›</Text>
            </TouchableOpacity>
            {isAdminReviewer && (
              <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('AdminMerchItems')}>
                <Text style={styles.actionIcon}>🏷️</Text>
                <View style={styles.actionText}>
                  <Text style={styles.actionLabel}>Manage Merchandise</Text>
                  <Text style={styles.actionSub}>Add or edit store items</Text>
                </View>
                <Text style={styles.actionArrow}>›</Text>
              </TouchableOpacity>
            )}
            {isAdminReviewer && (
              <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('AdminEvents')}>
                <Text style={styles.actionIcon}>🗓️</Text>
                <View style={styles.actionText}>
                  <Text style={styles.actionLabel}>Manage Events</Text>
                  <Text style={styles.actionSub}>Add new events</Text>
                </View>
                <Text style={styles.actionArrow}>›</Text>
              </TouchableOpacity>
            )}
            {isAdminReviewer && (
              <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('AdminBroadcast')}>
                <Text style={styles.actionIcon}>📣</Text>
                <View style={styles.actionText}>
                  <Text style={styles.actionLabel}>Send Announcement</Text>
                  <Text style={styles.actionSub}>Push a message to members</Text>
                </View>
                <Text style={styles.actionArrow}>›</Text>
              </TouchableOpacity>
            )}
            {isAdminReviewer && (
              <TouchableOpacity style={styles.actionRow} onPress={() => navigation.navigate('Documents')}>
                <Text style={styles.actionIcon}>📁</Text>
                <View style={styles.actionText}>
                  <Text style={styles.actionLabel}>Manage Documents</Text>
                  <Text style={styles.actionSub}>Upload documents for leaders and admins</Text>
                </View>
                <Text style={styles.actionArrow}>›</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      )}

      {/* Event Registration Payment Proof Viewer Modal */}
      <Modal
        visible={!!viewingRegistrationProof}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingRegistrationProof(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{viewingRegistrationProof?.userName} — Proof of Payment</Text>
              <TouchableOpacity onPress={() => setViewingRegistrationProof(null)} style={styles.modalClose}>
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            {viewingRegistrationProof?.fileUrl && (
              <Image
                source={{ uri: viewingRegistrationProof.fileUrl }}
                style={styles.modalImage}
                resizeMode="contain"
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Change Role Modal */}
      <Modal
        visible={!!roleTarget}
        transparent
        animationType="fade"
        onRequestClose={() => !roleSubmitting && setRoleTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.rejectModalBox}>
            <Text style={styles.rejectModalTitle}>Change role for {roleTarget?.name}</Text>
            {[ROLES.MEMBER, ROLES.LEADER, ROLES.ADMIN].map(role => {
              const selected = roleTarget?.role === role;
              return (
                <TouchableOpacity
                  key={role}
                  style={[
                    styles.roleOption,
                    { borderColor: roleColor(role) },
                    selected && { backgroundColor: roleColor(role) },
                  ]}
                  onPress={() => handleSelectRole(roleTarget, role)}
                  disabled={roleSubmitting}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.roleOptionText, { color: selected ? colors.white : roleColor(role) }]}>
                    {role.charAt(0).toUpperCase() + role.slice(1)}{selected ? ' (current)' : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {roleSubmitting && <ActivityIndicator color={colors.accent} style={{ marginBottom: spacing.md }} />}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setRoleTarget(null)} disabled={roleSubmitting}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        visible={!!rejectTarget}
        transparent
        animationType="fade"
        onRequestClose={closeRejectModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.rejectModalBox}>
            <Text style={styles.rejectModalTitle}>
              {rejectTarget?.kind === 'user'
                ? `Reject ${rejectTarget?.item?.name}'s registration?`
                : rejectTarget?.kind === 'payment'
                ? `Reject payment from ${rejectTarget?.item?.userName} for ${rejectTarget?.item?.eventName}?`
                : `Reject ${rejectTarget?.item?.itemName} order from ${rejectTarget?.item?.userName}?`}
            </Text>
            <TextInput
              style={styles.reasonInput}
              placeholder="Reason (optional — shown to the user)"
              placeholderTextColor={colors.textSecondary}
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
            />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeRejectModal} disabled={rejectSubmitting}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmRejectBtn, rejectSubmitting && { opacity: 0.6 }]}
                onPress={handleConfirmReject}
                disabled={rejectSubmitting}
              >
                {rejectSubmitting ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.confirmRejectBtnText}>Confirm Reject</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Merch Order Proof Viewer Modal */}
      <Modal
        visible={!!viewingOrderProof}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingOrderProof(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{viewingOrderProof?.userName} — Proof of Payment</Text>
              <TouchableOpacity onPress={() => setViewingOrderProof(null)} style={styles.modalClose}>
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            {viewingOrderProof?.fileUrl && (
              <Image
                source={{ uri: viewingOrderProof.fileUrl }}
                style={styles.modalImage}
                resizeMode="contain"
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  roleCounts: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md },
  roleCountChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: borderRadius.md,
  },
  roleCountNumber: { fontSize: 22, fontWeight: '700' },
  roleCountLabel: { fontSize: 12, color: colors.textSecondary },
  userSearch: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
    color: colors.textPrimary,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.darkBlue,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 36,
    alignItems: 'flex-start',
  },
  backText: {
    color: colors.white,
    fontSize: 28,
    fontWeight: '300',
    lineHeight: 30,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    color: colors.white,
    fontSize: typography.sizes.xl,
    fontWeight: '700',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: typography.sizes.sm,
    marginTop: 2,
  },
  badgeWrap: {
    width: 36,
    alignItems: 'flex-end',
  },
  badge: {
    backgroundColor: colors.red,
    borderRadius: borderRadius.full,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  badgeText: {
    color: colors.white,
    fontSize: typography.sizes.xs,
    fontWeight: '700',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
  },
  tabText: {
    fontSize: typography.sizes.xs,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  tabTextActive: {
    color: colors.accent,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eventHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eventHeaderInfo: {
    flex: 1,
  },
  eventCount: {
    fontSize: typography.sizes.xs,
    fontWeight: '700',
    color: colors.accent,
    marginTop: 2,
  },
  eventChevron: {
    fontSize: 22,
    color: colors.textSecondary,
    paddingLeft: spacing.md,
  },
  attendeeList: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  attendeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  attendeeInfo: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  attendeeName: {
    fontSize: typography.sizes.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  attendeeCong: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    marginTop: 1,
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  statusPillText: {
    fontSize: typography.sizes.xs,
    fontWeight: '700',
  },
  list: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.huge,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.sizes.xl,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  emptyText: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    borderWidth: 2,
    borderColor: colors.border,
  },
  avatarText: {
    fontSize: typography.sizes.xl,
    fontWeight: '700',
    color: colors.accent,
  },
  cardInfo: {
    flex: 1,
  },
  userName: {
    fontSize: typography.sizes.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  userEmail: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  userCongregation: {
    fontSize: typography.sizes.sm,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  rolePill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  rolePillText: {
    fontSize: typography.sizes.xs,
    fontWeight: '700',
  },
  meta: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaLabel: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  metaValue: {
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  spinner: {
    marginVertical: spacing.md,
  },
  ownRegistrationNote: {
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    fontStyle: 'italic',
    lineHeight: 18,
    marginTop: spacing.md,
  },
  viewBtn: {
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  viewBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: '600',
    color: colors.accent,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  changeRoleBtn: {
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.accent,
    alignItems: 'center',
  },
  changeRoleBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: '700',
    color: colors.accent,
  },
  roleOption: {
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  roleOptionText: {
    fontSize: typography.sizes.sm,
    fontWeight: '700',
  },
  rejectModalBox: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    width: '100%',
    padding: spacing.lg,
  },
  rejectModalTitle: {
    fontSize: typography.sizes.sm,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
    minHeight: 70,
    textAlignVertical: 'top',
    marginBottom: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  confirmRejectBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.red,
    alignItems: 'center',
  },
  confirmRejectBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: '700',
    color: colors.white,
  },
  modalBox: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    width: '100%',
    maxHeight: '80%',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: typography.sizes.sm,
    fontWeight: '700',
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.md,
  },
  modalClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  modalImage: {
    width: '100%',
    height: 400,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  reportBody: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    lineHeight: 19,
    marginTop: spacing.sm,
  },
  reportReason: {
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
    fontStyle: 'italic',
    marginTop: spacing.sm,
  },
  reportMeta: {
    fontSize: typography.sizes.xs,
    color: colors.textTertiary,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  rejectBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    backgroundColor: colors.errorTint,
    alignItems: 'center',
  },
  rejectBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: '600',
    color: colors.red,
  },
  approveBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.blue,
    alignItems: 'center',
  },
  approveBtnText: {
    fontSize: typography.sizes.sm,
    fontWeight: '600',
    color: colors.white,
  },
  sectionTitle: {
    fontSize: typography.sizes.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: spacing.md,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  actionIcon: {
    fontSize: 22,
    marginRight: spacing.md,
  },
  actionText: {
    flex: 1,
  },
  actionLabel: {
    fontSize: typography.sizes.base,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  actionSub: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actionArrow: {
    fontSize: typography.sizes.xl,
    color: colors.textSecondary,
  },
});

export default AdminScreen;
