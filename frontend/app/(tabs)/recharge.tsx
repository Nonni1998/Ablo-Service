import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { BarChart } from "react-native-gifted-charts";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, contact, fonts, formatFCFA, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

type Recharge = {
  id: string;
  client_nom: string;
  client_email: string;
  bet_id: string;
  amount: number;
  status: string;
  note?: string;
  payment_method?: string;
  transaction_number?: string;
  proof_image?: string;
  created_at: string;
};

const STATUS_META: Record<string, { label: string; color: string; icon: any }> = {
  en_attente: { label: "En attente", color: colors.warning, icon: "time" },
  validee: { label: "Validée", color: colors.success, icon: "checkmark-circle" },
  rejetee: { label: "Rejetée", color: colors.error, icon: "close-circle" },
};

function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] || STATUS_META.en_attente;
  return (
    <View style={[styles.badge, { borderColor: m.color }]}>
      <Ionicons name={m.icon} size={13} color={m.color} />
      <Text style={[styles.badgeText, { color: m.color }]}>{m.label}</Text>
    </View>
  );
}

export default function RechargeScreen() {
  const { user, loading } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.brand} size="large" />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={[styles.container, styles.center, { padding: spacing.xxl }]}>
        <View style={styles.lockIcon}>
          <Ionicons name="lock-closed" size={36} color={colors.brand} />
        </View>
        <Text style={styles.gateTitle}>Connexion requise</Text>
        <Text style={styles.gateText}>
          Connectez-vous ou créez un compte pour effectuer une recharge 1xBet en toute sécurité.
        </Text>
        <Pressable style={styles.gateBtn} onPress={() => router.push("/compte")} testID="goto-login-button">
          <Text style={styles.gateBtnText}>Se connecter / S’inscrire</Text>
        </Pressable>
      </View>
    );
  }

  return user.role === "client" ? (
    <ClientRecharge insets={insets} userName={user.nom} />
  ) : (
    <AgentRecharge insets={insets} />
  );
}

/* ---------------- CLIENT ---------------- */
function ClientRecharge({ insets, userName }: { insets: any; userName: string }) {
  const [betId, setBetId] = useState("");
  const [amount, setAmount] = useState("");
  const [txNumber, setTxNumber] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [list, setList] = useState<Recharge[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState({ visible: false, msg: "", type: "success" as "success" | "error" });

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ visible: true, msg, type });
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2200);
  };

  const load = useCallback(async () => {
    try {
      const data = await api.myRecharges();
      setList(data);
    } catch {
      /* noop */
    } finally {
      setLoadingList(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!betId.trim()) e.betId = "Entrez votre ID 1xBet";
    const amt = parseFloat(amount.replace(/\s/g, ""));
    if (!amount.trim() || isNaN(amt) || amt <= 0) e.amount = "Montant invalide";
    setErrors(e);
    if (Object.keys(e).length) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setSubmitting(true);
    try {
      await api.createRecharge({
        bet_id: betId.trim(),
        amount: amt,
        payment_method: "Orange Money",
        transaction_number: txNumber.trim() || undefined,
        proof_image: proof || undefined,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast("Demande envoyée ! En attente de validation.");
      setBetId("");
      setAmount("");
      setTxNumber("");
      setProof(null);
      await load();
    } catch (err: any) {
      showToast(err.message || "Échec de l'envoi", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const pickProof = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const perm = await ImagePicker.getMediaLibraryPermissionsAsync();
    let status = perm.status;
    if (status !== "granted") {
      if (perm.canAskAgain) {
        const req = await ImagePicker.requestMediaLibraryPermissionsAsync();
        status = req.status;
      }
      if (status !== "granted") {
        showToast("Autorisez l'accès aux photos dans les réglages.", "error");
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.5,
      base64: true,
    });
    if (!result.canceled && result.assets?.[0]?.base64) {
      const a = result.assets[0];
      setProof(`data:${a.mimeType || "image/jpeg"};base64,${a.base64}`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const copyNumber = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const msg = `Bonjour ABLO SERVICE, j'ai effectué un dépôt Orange Money au ${contact.orangeMoney}. ID 1xBet: ${betId || "—"}, Montant: ${amount || "—"} FCFA.`;
    Linking.openURL(`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(msg)}`);
  };

  const notifyAgent = (r?: { bet_id: string; amount: number }) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const id = r?.bet_id || betId || "—";
    const amt = r?.amount ?? amount;
    const msg = `Bonjour ABLO SERVICE, je souhaite recharger mon compte 1xBet.\nID: ${id}\nMontant: ${amt} FCFA`;
    Linking.openURL(`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(msg)}`);
  };

  const shareReceipt = async (r: Recharge) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const ref = r.id.slice(0, 8).toUpperCase();
    const receipt =
      `🧾 REÇU DE RECHARGE — ABLO SERVICE\n` +
      `Partenaire officiel 1xBet\n` +
      `────────────────────────\n` +
      `Client    : ${r.client_nom}\n` +
      `ID 1xBet  : ${r.bet_id}\n` +
      `Montant   : ${formatFCFA(r.amount)}\n` +
      `Statut    : Validée ✅\n` +
      `Référence : ${ref}\n` +
      `Date      : ${formatDate(r.created_at)}\n` +
      `────────────────────────\n` +
      `Merci de votre confiance ! 🎉`;
    try {
      await Share.share({ message: receipt });
    } catch {
      /* user dismissed */
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.title}>Recharger mon compte</Text>
        <Text style={styles.subtitle}>Saisissez votre ID 1xBet et le montant souhaité.</Text>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: spacing.xl, paddingBottom: 130 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
              tintColor={colors.brand}
            />
          }
        >
          {/* Form card */}
          <View style={styles.formCard}>
            <Text style={styles.label}>ID 1xBet</Text>
            <TextInput
              style={[styles.input, errors.betId && styles.inputError]}
              placeholder="Ex : 123456789"
              placeholderTextColor={colors.onSurfaceTertiary}
              keyboardType="number-pad"
              value={betId}
              onChangeText={setBetId}
              testID="input-bet-id"
            />
            {errors.betId && <Text style={styles.errorText}>{errors.betId}</Text>}

            <Text style={styles.label}>Montant (FCFA)</Text>
            <TextInput
              style={[styles.input, errors.amount && styles.inputError]}
              placeholder="Ex : 5000"
              placeholderTextColor={colors.onSurfaceTertiary}
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
              testID="input-amount"
            />
            {errors.amount && <Text style={styles.errorText}>{errors.amount}</Text>}

            {/* Orange Money payment block */}
            <View style={styles.omCard}>
              <View style={styles.omHeader}>
                <View style={styles.omLogo}>
                  <Ionicons name="phone-portrait" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.omTitle}>Orange Money</Text>
                  <Text style={styles.omSub}>Méthode de paiement</Text>
                </View>
              </View>
              <View style={styles.omNumberRow}>
                <View>
                  <Text style={styles.omNumberLabel}>Numéro de dépôt</Text>
                  <Text style={styles.omNumber} testID="om-deposit-number">{contact.orangeMoney}</Text>
                </View>
                <Pressable style={styles.omPayBtn} onPress={copyNumber} testID="pay-orange-money-button">
                  <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                  <Text style={styles.omPayText}>Payer</Text>
                </Pressable>
              </View>
              <Text style={styles.omInstruction}>
                Pour finaliser votre recharge, veuillez effectuer un dépôt Orange Money au numéro {contact.orangeMoney}.
                Une fois le paiement effectué, envoyez la confirmation de votre transaction (numéro ou capture) afin que
                votre recharge soit validée.
              </Text>
            </View>

            <Text style={styles.label}>Numéro de transaction (optionnel)</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex : MP240628.1234.A56789"
              placeholderTextColor={colors.onSurfaceTertiary}
              autoCapitalize="characters"
              value={txNumber}
              onChangeText={setTxNumber}
              testID="input-transaction"
            />

            <Text style={styles.label}>Preuve de paiement (capture)</Text>
            {proof ? (
              <View style={styles.proofPreviewWrap}>
                <Image source={{ uri: proof }} style={styles.proofPreview} contentFit="cover" />
                <Pressable style={styles.proofRemove} onPress={() => setProof(null)} testID="remove-proof-button">
                  <Ionicons name="close" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : (
              <Pressable style={styles.proofBtn} onPress={pickProof} testID="pick-proof-button">
                <Ionicons name="image" size={18} color={colors.brand} />
                <Text style={styles.proofBtnText}>Ajouter une capture de paiement</Text>
              </Pressable>
            )}

            <View style={styles.infoBox}>
              <Ionicons name="information-circle" size={18} color={colors.brand} />
              <Text style={styles.infoText}>
                Votre recharge restera en attente jusqu’à la vérification et la validation du paiement par l’administrateur.
              </Text>
            </View>

            <Pressable
              style={[styles.submit, styles.omSubmit, submitting && { opacity: 0.7 }]}
              onPress={submit}
              disabled={submitting}
              testID="submit-recharge-button"
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                  <Text style={[styles.submitText, { color: "#FFFFFF" }]}>Payer avec Orange Money</Text>
                </>
              )}
            </Pressable>

            <Pressable style={styles.waBtn} onPress={() => notifyAgent()} testID="notify-agent-button">
              <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
              <Text style={styles.waBtnText}>Contacter l’agent</Text>
            </Pressable>
          </View>

          {/* History */}
          <Text style={styles.listTitle}>Mes demandes</Text>
          {loadingList && <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.lg }} />}
          {!loadingList && list.length === 0 && (
            <View style={styles.empty}>
              <Ionicons name="receipt-outline" size={40} color={colors.onSurfaceTertiary} />
              <Text style={styles.emptyText}>Aucune demande pour le moment.</Text>
            </View>
          )}
          {list.map((r) => (
            <View key={r.id} style={styles.recCard} testID={`my-recharge-${r.id}`}>
              <View style={styles.recCardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.recAmount}>{formatFCFA(r.amount)}</Text>
                  <Text style={styles.recMeta}>ID {r.bet_id} · {formatDate(r.created_at)}</Text>
                </View>
                <StatusBadge status={r.status} />
              </View>
              {r.status === "validee" && (
                <Pressable
                  style={styles.receiptBtn}
                  onPress={() => shareReceipt(r)}
                  testID={`share-receipt-${r.id}`}
                >
                  <Ionicons name="share-social" size={16} color={colors.brand} />
                  <Text style={styles.receiptBtnText}>Partager le reçu</Text>
                </Pressable>
              )}
            </View>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>

      <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
    </View>
  );
}

/* ---------------- AGENT ---------------- */
function AgentRecharge({ insets }: { insets: any }) {
  const [stats, setStats] = useState<{ total: number; pending: number; validated: number; caisse: number; today_amount: number } | null>(null);
  const [chart, setChart] = useState<{ label: string; value: number }[]>([]);
  const [list, setList] = useState<Recharge[]>([]);
  const [filter, setFilter] = useState<string>("en_attente");
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [viewProof, setViewProof] = useState<string | null>(null);
  const [toast, setToast] = useState({ visible: false, msg: "", type: "success" as "success" | "error" });

  const FILTERS = [
    { key: "en_attente", label: "En attente" },
    { key: "validee", label: "Validées" },
    { key: "rejetee", label: "Rejetées" },
    { key: "", label: "Toutes" },
  ];

  const showToast = (msg: string, type: "success" | "error" = "success") => {
    setToast({ visible: true, msg, type });
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2000);
  };

  const load = useCallback(async (f: string) => {
    try {
      const [s, l, c] = await Promise.all([api.agentStats(), api.allRecharges(f || undefined), api.agentChart()]);
      setStats(s);
      setList(l);
      setChart(c);
    } catch {
      /* noop */
    } finally {
      setLoadingData(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoadingData(true);
      load(filter);
    }, [load, filter])
  );

  const act = async (id: string, action: "validate" | "reject") => {
    setActioningId(id);
    try {
      if (action === "validate") await api.validateRecharge(id);
      else await api.rejectRecharge(id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(action === "validate" ? "Recharge validée" : "Recharge rejetée");
      await load(filter);
    } catch (e: any) {
      showToast(e.message || "Erreur", "error");
    } finally {
      setActioningId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.title}>Tableau de bord</Text>
        <Text style={styles.subtitle}>Gérez les recharges et votre caisse.</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.xl, paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(filter);
              setRefreshing(false);
            }}
            tintColor={colors.brand}
          />
        }
      >
        {/* Caisse */}
        <View style={styles.caisseCard}>
          <Text style={styles.caisseLabel}>CAISSE (recharges validées)</Text>
          <Text style={styles.caisseValue}>{formatFCFA(stats?.caisse ?? 0)}</Text>
          <Text style={styles.caisseToday}>Aujourd’hui : {formatFCFA(stats?.today_amount ?? 0)}</Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.warning }]}>{stats?.pending ?? 0}</Text>
            <Text style={styles.statLabel}>En attente</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.success }]}>{stats?.validated ?? 0}</Text>
            <Text style={styles.statLabel}>Validées</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.total ?? 0}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>
        </View>

        {/* Chart */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>Recharges validées · 7 derniers jours</Text>
          <BarChart
            data={chart.map((c) => ({ value: c.value, label: c.label, frontColor: colors.brand }))}
            barWidth={16}
            spacing={18}
            initialSpacing={14}
            roundedTop
            hideRules
            xAxisThickness={0}
            yAxisThickness={0}
            hideYAxisText
            noOfSections={3}
            xAxisLabelTextStyle={{ color: colors.onSurfaceTertiary, fontSize: 11, fontFamily: fonts.body }}
            height={110}
            isAnimated
          />
        </View>

        {/* Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          style={{ marginHorizontal: -spacing.xl }}
        >
          {FILTERS.map((f) => (
            <Pressable
              key={f.key || "all"}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setFilter(f.key);
              }}
              testID={`filter-${f.key || "all"}`}
            >
              <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {loadingData && <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.xl }} />}
        {!loadingData && list.length === 0 && (
          <View style={styles.empty}>
            <Ionicons name="file-tray-outline" size={40} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyText}>Aucune recharge dans cette catégorie.</Text>
          </View>
        )}

        {list.map((r) => (
          <View key={r.id} style={styles.agentCard} testID={`agent-recharge-${r.id}`}>
            <View style={styles.agentCardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.agentClient}>{r.client_nom}</Text>
                <Text style={styles.recMeta}>ID 1xBet : {r.bet_id}</Text>
                <View style={styles.omTag}>
                  <Ionicons name="phone-portrait" size={11} color={colors.brand} />
                  <Text style={styles.omTagText}>{r.payment_method || "Orange Money"}</Text>
                </View>
                {!!r.transaction_number && (
                  <Text style={styles.recMeta}>N° transaction : {r.transaction_number}</Text>
                )}
                {!!r.proof_image && (
                  <Pressable style={styles.proofLink} onPress={() => setViewProof(r.proof_image!)} testID={`view-proof-${r.id}`}>
                    <Ionicons name="image" size={14} color={colors.brand} />
                    <Text style={styles.proofLinkText}>Voir la preuve</Text>
                  </Pressable>
                )}
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.recAmount}>{formatFCFA(r.amount)}</Text>
                <StatusBadge status={r.status} />
              </View>
            </View>
            {r.status === "en_attente" && (
              <View style={styles.actionRow}>
                <Pressable
                  style={[styles.actionBtn, styles.validateBtn]}
                  onPress={() => act(r.id, "validate")}
                  disabled={actioningId === r.id}
                  testID={`validate-${r.id}`}
                >
                  {actioningId === r.id ? (
                    <ActivityIndicator color={colors.onBrand} size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={16} color={colors.onBrand} />
                      <Text style={styles.validateText}>Valider</Text>
                    </>
                  )}
                </Pressable>
                <Pressable
                  style={[styles.actionBtn, styles.rejectBtn]}
                  onPress={() => act(r.id, "reject")}
                  disabled={actioningId === r.id}
                  testID={`reject-${r.id}`}
                >
                  <Ionicons name="close" size={16} color={colors.error} />
                  <Text style={styles.rejectText}>Rejeter</Text>
                </Pressable>
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      <Modal visible={!!viewProof} transparent animationType="fade" onRequestClose={() => setViewProof(null)}>
        <View style={styles.proofModalBg}>
          <Pressable style={styles.proofModalClose} onPress={() => setViewProof(null)} testID="close-proof-modal">
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          {!!viewProof && <Image source={{ uri: viewProof }} style={styles.proofModalImg} contentFit="contain" />}
        </View>
      </Modal>

      <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
    </View>
  );
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },
  header: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 28 },
  subtitle: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 14, marginTop: spacing.xs },

  lockIcon: {
    width: 80, height: 80, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.brand,
    backgroundColor: "rgba(212,175,55,0.10)", alignItems: "center", justifyContent: "center", marginBottom: spacing.lg,
  },
  gateTitle: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 26, textAlign: "center" },
  gateText: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 15, textAlign: "center", marginTop: spacing.sm, marginBottom: spacing.xl, lineHeight: 22 },
  gateBtn: { backgroundColor: colors.brand, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, borderRadius: radius.pill },
  gateBtnText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },

  formCard: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, marginBottom: spacing.xl,
  },
  label: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 14, marginBottom: spacing.sm, marginTop: spacing.md },
  input: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, color: colors.onSurface, fontFamily: fonts.body, fontSize: 16,
  },
  inputError: { borderColor: colors.error },
  errorText: { color: colors.error, fontFamily: fonts.body, fontSize: 12, marginTop: spacing.xs },
  infoBox: {
    flexDirection: "row", gap: spacing.sm, backgroundColor: "rgba(212,175,55,0.08)", borderRadius: radius.md,
    padding: spacing.md, marginTop: spacing.lg, alignItems: "flex-start",
  },
  infoText: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 12, lineHeight: 18, flex: 1 },
  submit: {
    backgroundColor: colors.brand, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: spacing.sm, paddingVertical: spacing.lg, borderRadius: radius.pill, marginTop: spacing.lg,
  },
  submitText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
  waBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    backgroundColor: colors.whatsapp, paddingVertical: spacing.md, borderRadius: radius.pill, marginTop: spacing.md,
  },
  waBtnText: { color: "#FFFFFF", fontFamily: fonts.bodySemi, fontSize: 14 },

  omCard: {
    backgroundColor: "rgba(255,121,0,0.08)", borderRadius: radius.lg, borderWidth: 1, borderColor: "#FF7900",
    padding: spacing.lg, marginTop: spacing.lg,
  },
  omHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.md },
  omLogo: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: "#FF7900", alignItems: "center", justifyContent: "center" },
  omTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 16 },
  omSub: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12 },
  omNumberRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md },
  omNumberLabel: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 11 },
  omNumber: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 24, letterSpacing: 1 },
  omPayBtn: { flexDirection: "row", alignItems: "center", gap: spacing.xs, backgroundColor: colors.whatsapp, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill },
  omPayText: { color: "#FFFFFF", fontFamily: fonts.bodySemi, fontSize: 13 },
  omInstruction: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 12, lineHeight: 18, marginTop: spacing.md },
  omTag: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", backgroundColor: "rgba(255,121,0,0.12)", borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 2, marginTop: spacing.xs },
  omTagText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 11 },
  omSubmit: { backgroundColor: "#FF7900" },

  proofBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderWidth: 1.5, borderColor: colors.brand, borderStyle: "dashed", borderRadius: radius.md, paddingVertical: spacing.md },
  proofBtnText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 14 },
  proofPreviewWrap: { position: "relative" },
  proofPreview: { width: "100%", height: 180, borderRadius: radius.md, backgroundColor: colors.surface },
  proofRemove: { position: "absolute", top: spacing.sm, right: spacing.sm, width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  proofLink: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: spacing.xs },
  proofLinkText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 12 },
  proofModalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", alignItems: "center", justifyContent: "center" },
  proofModalClose: { position: "absolute", top: 50, right: 20, zIndex: 2, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  proofModalImg: { width: "92%", height: "80%" },

  listTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 18, marginBottom: spacing.md },
  empty: { alignItems: "center", paddingVertical: spacing.xxl, gap: spacing.sm },
  emptyText: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 14, textAlign: "center" },

  recCard: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.sm,
  },
  recCardRow: { flexDirection: "row", alignItems: "center" },
  receiptBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    marginTop: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.brand,
  },
  receiptBtnText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 13 },
  recAmount: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 17 },
  recMeta: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12, marginTop: 2 },
  recNote: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12, marginTop: 2, fontStyle: "italic" },

  badge: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3, marginTop: spacing.xs },
  badgeText: { fontFamily: fonts.bodySemi, fontSize: 11 },

  caisseCard: {
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.brandTertiary,
    padding: spacing.xl, marginBottom: spacing.md,
  },
  caisseLabel: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 1 },
  caisseValue: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 38, marginTop: spacing.xs },
  caisseToday: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 13, marginTop: spacing.xs },
  statsRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg },
  chartCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.lg },
  chartTitle: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 13, marginBottom: spacing.lg },
  statCard: { flex: 1, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, alignItems: "center" },
  statValue: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 26 },
  statLabel: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 11, marginTop: 2 },

  filterRow: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  filterChip: {
    flexShrink: 0, paddingHorizontal: spacing.lg, height: 36, justifyContent: "center", borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surfaceSecondary,
  },
  filterChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  filterText: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 13 },
  filterTextActive: { color: colors.onBrand },

  agentCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.md },
  agentCardTop: { flexDirection: "row", gap: spacing.md },
  agentClient: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 15 },
  actionRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs, paddingVertical: spacing.md, borderRadius: radius.pill },
  validateBtn: { backgroundColor: colors.success },
  validateText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 14 },
  rejectBtn: { borderWidth: 1.5, borderColor: colors.error, backgroundColor: "transparent" },
  rejectText: { color: colors.error, fontFamily: fonts.bodySemi, fontSize: 14 },
});
