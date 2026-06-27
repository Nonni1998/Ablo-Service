import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { api, clearToken, getToken, setToken } from "@/src/api";
import { colors, fonts, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

type Lead = { id: string; nom: string; telephone: string; ville: string; service: string; created_at: string };
type Stats = { total: number; today: number; services: Record<string, number> };

export default function Agent() {
  const insets = useSafeAreaInsets();
  const [booting, setBooting] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [agentName, setAgentName] = useState("");

  // auth form
  const [mode, setMode] = useState<"login" | "register">("login");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState({ visible: false, msg: "", type: "error" as "error" | "success" });

  // dashboard
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const showToast = (msg: string, type: "error" | "success" = "error") => {
    setToast({ visible: true, msg, type });
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2200);
  };

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    try {
      const [l, s, me] = await Promise.all([api.agentLeads(), api.agentStats(), api.me()]);
      setLeads(l);
      setStats(s);
      setAgentName(me.nom || "Agent");
    } catch {
      await clearToken();
      setAuthed(false);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const checkAuth = useCallback(async () => {
    const token = await getToken();
    if (token) {
      setAuthed(true);
      await loadDashboard();
    } else {
      setAuthed(false);
    }
    setBooting(false);
  }, [loadDashboard]);

  useFocusEffect(
    useCallback(() => {
      checkAuth();
    }, [checkAuth])
  );

  const submitAuth = async () => {
    if (!email.trim() || !password.trim() || (mode === "register" && !nom.trim())) {
      showToast("Veuillez remplir tous les champs");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setBusy(true);
    try {
      const res =
        mode === "login"
          ? await api.login({ email: email.trim(), password })
          : await api.register({ nom: nom.trim(), email: email.trim(), password });
      await setToken(res.access_token);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAuthed(true);
      setPassword("");
      await loadDashboard();
    } catch (e: any) {
      showToast(e.message || "Échec de la connexion");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await clearToken();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setAuthed(false);
    setEmail("");
    setPassword("");
    setNom("");
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  };

  if (booting) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.brand} size="large" />
      </View>
    );
  }

  // ---------- AUTH VIEW ----------
  if (!authed) {
    return (
      <View style={styles.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xxl, flexGrow: 1, justifyContent: "center" }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.logoBadge}>
              <Ionicons name="shield-checkmark" size={32} color={colors.brand} />
            </View>
            <Text style={styles.authTitle}>Espace Agent</Text>
            <Text style={styles.authSub}>
              {mode === "login" ? "Connectez-vous pour gérer vos prospects." : "Créez votre compte agent ABLO."}
            </Text>

            {mode === "register" && (
              <>
                <Text style={styles.label}>Nom</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Votre nom"
                  placeholderTextColor={colors.onSurfaceTertiary}
                  value={nom}
                  onChangeText={setNom}
                  testID="auth-nom"
                />
              </>
            )}

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="email@exemple.com"
              placeholderTextColor={colors.onSurfaceTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              testID="auth-email"
            />

            <Text style={styles.label}>Mot de passe</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor={colors.onSurfaceTertiary}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              testID="auth-password"
            />

            <Pressable style={[styles.submit, busy && { opacity: 0.7 }]} onPress={submitAuth} disabled={busy} testID="auth-submit">
              {busy ? (
                <ActivityIndicator color={colors.onBrand} />
              ) : (
                <Text style={styles.submitText}>{mode === "login" ? "Se connecter" : "Créer mon compte"}</Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => setMode(mode === "login" ? "register" : "login")}
              style={styles.switchMode}
              testID="auth-switch-mode"
            >
              <Text style={styles.switchText}>
                {mode === "login" ? "Pas encore de compte ? " : "Déjà inscrit ? "}
                <Text style={styles.switchLink}>{mode === "login" ? "S’inscrire" : "Se connecter"}</Text>
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
        <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
      </View>
    );
  }

  // ---------- DASHBOARD VIEW ----------
  return (
    <View style={styles.container}>
      <View style={[styles.dashHeader, { paddingTop: insets.top + spacing.md }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dashHello}>Bonjour,</Text>
          <Text style={styles.dashName}>{agentName}</Text>
        </View>
        <Pressable style={styles.logoutBtn} onPress={logout} testID="logout-button">
          <Ionicons name="log-out-outline" size={20} color={colors.error} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.xl, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.total ?? 0}</Text>
            <Text style={styles.statLabel}>Prospects total</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats?.today ?? 0}</Text>
            <Text style={styles.statLabel}>Aujourd'hui</Text>
          </View>
        </View>

        <Text style={styles.listTitle}>Prospects enregistrés</Text>

        {loadingData && !refreshing && (
          <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.xxl }} />
        )}

        {!loadingData && leads.length === 0 && (
          <View style={styles.empty}>
            <Ionicons name="folder-open-outline" size={44} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyText}>Aucun prospect enregistré pour le moment.</Text>
          </View>
        )}

        {leads.map((l) => (
          <View key={l.id} style={styles.leadCard} testID={`lead-${l.id}`}>
            <View style={styles.leadAvatar}>
              <Text style={styles.leadInitial}>{l.nom.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.leadName}>{l.nom}</Text>
              <Text style={styles.leadMeta}>
                <Ionicons name="call" size={12} color={colors.onSurfaceTertiary} /> {l.telephone} · {l.ville}
              </Text>
              <View style={styles.leadServiceTag}>
                <Text style={styles.leadServiceText}>{l.service}</Text>
              </View>
            </View>
            <Text style={styles.leadDate}>{formatDate(l.created_at)}</Text>
          </View>
        ))}
      </ScrollView>

      <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
    </View>
  );
}

function formatDate(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
  } catch {
    return "";
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },

  logoBadge: {
    alignSelf: "center",
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.brand,
    backgroundColor: "rgba(212,175,55,0.10)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.lg,
  },
  authTitle: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 32, textAlign: "center" },
  authSub: {
    color: colors.onSurfaceSecondary,
    fontFamily: fonts.body,
    fontSize: 14,
    textAlign: "center",
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  label: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 14, marginBottom: spacing.sm, marginTop: spacing.lg },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.onSurface,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  submit: {
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.lg,
    borderRadius: radius.pill,
    marginTop: spacing.xl,
  },
  submitText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
  switchMode: { marginTop: spacing.xl, alignItems: "center" },
  switchText: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 14 },
  switchLink: { color: colors.brand, fontFamily: fonts.bodySemi },

  dashHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dashHello: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 14 },
  dashName: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 26 },
  logoutBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: "rgba(239,68,68,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  statsRow: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.xl },
  statCard: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  statValue: { color: colors.brand, fontFamily: fonts.display, fontSize: 36 },
  statLabel: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 13, marginTop: spacing.xs },
  listTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 18, marginBottom: spacing.md },
  empty: { alignItems: "center", paddingVertical: spacing.xxxl, gap: spacing.md },
  emptyText: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 14, textAlign: "center" },
  leadCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  leadAvatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: "rgba(212,175,55,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  leadInitial: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 18 },
  leadName: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 15 },
  leadMeta: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12, marginTop: 2 },
  leadServiceTag: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(212,175,55,0.10)",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginTop: spacing.xs,
  },
  leadServiceText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 11 },
  leadDate: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12 },
});
