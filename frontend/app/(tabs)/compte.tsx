import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useAuth } from "@/src/auth";
import { openMobCash } from "@/src/mobcash";
import { colors, fonts, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

export default function Compte() {
  const { user, loading, login, register, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<"client" | "agent">("client");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState({ visible: false, msg: "", type: "error" as "error" | "success" });

  const showToast = (msg: string, type: "error" | "success" = "error") => {
    setToast({ visible: true, msg, type });
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2200);
  };

  const submit = async () => {
    if (!email.trim() || !password.trim() || (mode === "register" && !nom.trim())) {
      showToast("Veuillez remplir tous les champs");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") await login(email.trim(), password);
      else await register({ nom: nom.trim(), email: email.trim(), password, role });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPassword("");
    } catch (e: any) {
      showToast(e.message || "Échec");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.brand} size="large" />
      </View>
    );
  }

  // ---- Profile ----
  if (user) {
    const isAgent = user.role === "agent" || user.role === "admin";
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xxl, paddingBottom: 120 }}>
          <View style={styles.avatarBig}>
            <Text style={styles.avatarBigText}>{(user.nom || user.email || "?").charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.profileName}>{user.nom}</Text>
          <Text style={styles.profileEmail}>{user.email}</Text>
          <View style={[styles.roleBadge, isAgent && styles.roleBadgeAgent]}>
            <Ionicons name={isAgent ? "briefcase" : "person"} size={14} color={colors.onBrand} />
            <Text style={styles.roleBadgeText}>{isAgent ? "Agent ABLO" : "Client"}</Text>
          </View>

          <View style={styles.menuCard}>
            <Pressable style={styles.menuItem} onPress={() => router.push("/recharge")} testID="menu-recharge">
              <Ionicons name="wallet" size={20} color={colors.brand} />
              <Text style={styles.menuText}>{isAgent ? "Gérer les recharges" : "Faire une recharge"}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
            </Pressable>
            {isAgent && (
              <>
                <View style={styles.menuDivider} />
                <Pressable
                  style={styles.menuItem}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    openMobCash();
                  }}
                  testID="menu-mobcash"
                >
                  <Ionicons name="cash" size={20} color={colors.brand} />
                  <Text style={styles.menuText}>Ouvrir MobCash</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
                </Pressable>
                <View style={styles.menuDivider} />
                <Pressable style={styles.menuItem} onPress={() => router.push("/demandes")} testID="menu-demandes">
                  <Ionicons name="link" size={20} color={colors.brand} />
                  <Text style={styles.menuText}>Demandes en ligne (lien client)</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
                </Pressable>
                <View style={styles.menuDivider} />
                <Pressable style={styles.menuItem} onPress={() => router.push("/gestion")} testID="menu-gestion">
                  <Ionicons name="megaphone" size={20} color={colors.brand} />
                  <Text style={styles.menuText}>Publicités & matchs du jour</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
                </Pressable>
              </>
            )}
            <View style={styles.menuDivider} />
            <Pressable style={styles.menuItem} onPress={() => router.push("/partenaire")} testID="menu-partenaire">
              <Ionicons name="rocket" size={20} color={colors.brand} />
              <Text style={styles.menuText}>Devenir partenaire</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
            </Pressable>
          </View>

          <Pressable style={styles.logoutBtn} onPress={logout} testID="logout-button">
            <Ionicons name="log-out-outline" size={20} color={colors.error} />
            <Text style={styles.logoutText}>Se déconnecter</Text>
          </Pressable>
        </ScrollView>
        <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
      </View>
    );
  }

  // ---- Auth form ----
  return (
    <View style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xxl, flexGrow: 1, justifyContent: "center" }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoBadge}>
            <Image source={require("../../assets/images/ablo-logo.png")} style={styles.logoImg} contentFit="contain" />
          </View>
          <Text style={styles.authTitle}>{mode === "login" ? "Connexion" : "Créer un compte"}</Text>
          <Text style={styles.authSub}>
            {mode === "login" ? "Accédez à votre espace recharge 1xBet." : "Rejoignez ABLO SERVICE."}
          </Text>

          {mode === "register" && (
            <>
              <Text style={styles.label}>Type de compte</Text>
              <View style={styles.roleRow}>
                {(["client", "agent"] as const).map((r) => (
                  <Pressable
                    key={r}
                    style={[styles.roleChip, role === r && styles.roleChipActive]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setRole(r);
                    }}
                    testID={`role-${r}`}
                  >
                    <Ionicons
                      name={r === "client" ? "person" : "briefcase"}
                      size={16}
                      color={role === r ? colors.onBrand : colors.onSurfaceSecondary}
                    />
                    <Text style={[styles.roleChipText, role === r && styles.roleChipTextActive]}>
                      {r === "client" ? "Client" : "Agent"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Nom complet</Text>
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

          <Pressable style={[styles.submit, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy} testID="auth-submit">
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center" },

  logoBadge: {
    alignSelf: "center", width: 96, height: 96, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginBottom: spacing.lg, padding: 8,
  },
  logoImg: { width: "100%", height: "100%" },
  authTitle: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 32, textAlign: "center" },
  authSub: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 14, textAlign: "center", marginTop: spacing.xs, marginBottom: spacing.xl },
  label: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 14, marginBottom: spacing.sm, marginTop: spacing.lg },
  input: {
    backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, color: colors.onSurface, fontFamily: fonts.body, fontSize: 16,
  },
  roleRow: { flexDirection: "row", gap: spacing.md },
  roleChip: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    paddingVertical: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surfaceSecondary,
  },
  roleChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  roleChipText: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 14 },
  roleChipTextActive: { color: colors.onBrand },
  submit: { backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", paddingVertical: spacing.lg, borderRadius: radius.pill, marginTop: spacing.xl },
  submitText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
  switchMode: { marginTop: spacing.xl, alignItems: "center" },
  switchText: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 14 },
  switchLink: { color: colors.brand, fontFamily: fonts.bodySemi },

  avatarBig: {
    alignSelf: "center", width: 96, height: 96, borderRadius: radius.pill, backgroundColor: "rgba(212,175,55,0.12)",
    borderWidth: 1.5, borderColor: colors.brand, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg,
  },
  avatarBigText: { color: colors.brand, fontFamily: fonts.display, fontSize: 40 },
  profileName: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 28, textAlign: "center" },
  profileEmail: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 14, textAlign: "center", marginTop: 2 },
  roleBadge: {
    alignSelf: "center", flexDirection: "row", alignItems: "center", gap: spacing.xs, backgroundColor: colors.brand,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, marginTop: spacing.md,
  },
  roleBadgeAgent: { backgroundColor: colors.brandSecondary },
  roleBadgeText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 13 },

  menuCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, marginTop: spacing.xxl },
  menuItem: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  menuText: { flex: 1, color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 15 },
  menuDivider: { height: 1, backgroundColor: colors.border, marginLeft: spacing.lg + 20 + spacing.md },
  logoutBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginTop: spacing.xxl,
    paddingVertical: spacing.lg, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.error,
  },
  logoutText: { color: colors.error, fontFamily: fonts.bodySemi, fontSize: 15 },
});
