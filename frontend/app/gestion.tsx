import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { api } from "@/src/api";
import { openMobCash } from "@/src/mobcash";
import { colors, fonts, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

type Ad = { id: string; titre: string; texte?: string; image_url?: string; lien?: string };
type Match = { id: string; equipe1: string; equipe2: string; heure: string; competition?: string; date: string };

function todayISO() {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export default function Gestion() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isAgent = user?.role === "agent" || user?.role === "admin";

  const [ads, setAds] = useState<Ad[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState({ visible: false, msg: "", type: "error" as "error" | "success" });

  const [adTitre, setAdTitre] = useState("");
  const [adTexte, setAdTexte] = useState("");
  const [adImage, setAdImage] = useState("");
  const [adLien, setAdLien] = useState("");

  const [eq1, setEq1] = useState("");
  const [eq2, setEq2] = useState("");
  const [heure, setHeure] = useState("");
  const [competition, setCompetition] = useState("");
  const [date, setDate] = useState(todayISO());

  const showToast = (msg: string, type: "error" | "success" = "error") => {
    setToast({ visible: true, msg, type });
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2400);
  };

  const load = useCallback(async () => {
    try {
      const [a, m] = await Promise.all([api.agentAds(), api.agentMatches()]);
      setAds(Array.isArray(a) ? a : []);
      setMatches(Array.isArray(m) ? m : []);
    } catch (e: any) {
      showToast(e.message || "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAgent) load();
    else setLoading(false);
  }, [isAgent, load]);

  const addAd = async () => {
    if (!adTitre.trim()) return showToast("Le titre de la publicité est obligatoire");
    setBusy(true);
    try {
      await api.createAd({
        titre: adTitre.trim(),
        texte: adTexte.trim() || undefined,
        image_url: adImage.trim() || undefined,
        lien: adLien.trim() || undefined,
      });
      setAdTitre(""); setAdTexte(""); setAdImage(""); setAdLien("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast("Publicité publiée", "success");
      load();
    } catch (e: any) {
      showToast(e.message || "Échec");
    } finally {
      setBusy(false);
    }
  };

  const addMatch = async () => {
    if (!eq1.trim() || !eq2.trim() || !heure.trim())
      return showToast("Équipes et heure obligatoires");
    setBusy(true);
    try {
      await api.createMatch({
        equipe1: eq1.trim(),
        equipe2: eq2.trim(),
        heure: heure.trim(),
        competition: competition.trim() || undefined,
        date: date.trim() || todayISO(),
      });
      setEq1(""); setEq2(""); setHeure(""); setCompetition("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast("Match publié", "success");
      load();
    } catch (e: any) {
      showToast(e.message || "Échec");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (label: string, fn: () => Promise<any>) => {
    Alert.alert("Supprimer", `Supprimer ${label} ?`, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await fn();
            showToast("Supprimé", "success");
            load();
          } catch (e: any) {
            showToast(e.message || "Échec");
          }
        },
      },
    ]);
  };

  if (!isAgent) {
    return (
      <View style={[styles.container, styles.center, { padding: spacing.xl }]}>
        <Ionicons name="lock-closed" size={40} color={colors.brand} />
        <Text style={styles.lockText}>Cet espace est réservé aux agents ABLO.</Text>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Retour</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xl, paddingBottom: 120 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable style={styles.topBack} onPress={() => router.back()} testID="gestion-back">
            <Ionicons name="arrow-back" size={20} color={colors.brand} />
            <Text style={styles.topBackText}>Retour</Text>
          </Pressable>
          <Text style={styles.title}>Espace Agent</Text>
          <Text style={styles.sub}>MobCash, publicités et matchs du jour.</Text>

          <Pressable
            style={styles.mobcashBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              openMobCash();
            }}
            testID="open-mobcash"
          >
            <Ionicons name="cash" size={22} color={colors.onBrand} />
            <Text style={styles.mobcashText}>Ouvrir MobCash</Text>
          </Pressable>
          <Text style={styles.hint}>
            Pour faire un dépôt ou un retrait 1xBet dans MobCash, puis revenir dans Ablo Service.
          </Text>

          {/* ---- Publicités ---- */}
          <Text style={styles.section}>Publicités</Text>
          <Text style={styles.label}>Titre *</Text>
          <TextInput style={styles.input} placeholder="Ex : Bonus 200% aujourd'hui" placeholderTextColor={colors.onSurfaceTertiary} value={adTitre} onChangeText={setAdTitre} testID="ad-titre" />
          <Text style={styles.label}>Texte</Text>
          <TextInput style={styles.input} placeholder="Description courte" placeholderTextColor={colors.onSurfaceTertiary} value={adTexte} onChangeText={setAdTexte} testID="ad-texte" />
          <Text style={styles.label}>Image (lien https://...)</Text>
          <TextInput style={styles.input} placeholder="https://..." placeholderTextColor={colors.onSurfaceTertiary} autoCapitalize="none" value={adImage} onChangeText={setAdImage} testID="ad-image" />
          <Text style={styles.label}>Lien à ouvrir au toucher</Text>
          <TextInput style={styles.input} placeholder="https://..." placeholderTextColor={colors.onSurfaceTertiary} autoCapitalize="none" value={adLien} onChangeText={setAdLien} testID="ad-lien" />
          <Pressable style={[styles.submit, busy && { opacity: 0.7 }]} onPress={addAd} disabled={busy} testID="ad-submit">
            <Text style={styles.submitText}>Publier la publicité</Text>
          </Pressable>

          {loading ? (
            <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.lg }} />
          ) : ads.length === 0 ? (
            <Text style={styles.empty}>Aucune publicité pour le moment.</Text>
          ) : (
            ads.map((ad) => (
              <View key={ad.id} style={styles.itemCard}>
                {ad.image_url ? <Image source={ad.image_url} style={styles.itemImage} contentFit="cover" /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{ad.titre}</Text>
                  {ad.texte ? <Text style={styles.itemSub}>{ad.texte}</Text> : null}
                </View>
                <Pressable onPress={() => confirmDelete("cette publicité", () => api.deleteAd(ad.id))} testID={`ad-delete-${ad.id}`}>
                  <Ionicons name="trash" size={20} color={colors.error} />
                </Pressable>
              </View>
            ))
          )}

          {/* ---- Matchs du jour ---- */}
          <Text style={styles.section}>Matchs du jour</Text>
          <Text style={styles.label}>Équipe 1 *</Text>
          <TextInput style={styles.input} placeholder="Ex : Real Madrid" placeholderTextColor={colors.onSurfaceTertiary} value={eq1} onChangeText={setEq1} testID="match-eq1" />
          <Text style={styles.label}>Équipe 2 *</Text>
          <TextInput style={styles.input} placeholder="Ex : FC Barcelone" placeholderTextColor={colors.onSurfaceTertiary} value={eq2} onChangeText={setEq2} testID="match-eq2" />
          <Text style={styles.label}>Heure *</Text>
          <TextInput style={styles.input} placeholder="Ex : 20:00" placeholderTextColor={colors.onSurfaceTertiary} value={heure} onChangeText={setHeure} testID="match-heure" />
          <Text style={styles.label}>Compétition</Text>
          <TextInput style={styles.input} placeholder="Ex : Ligue des Champions" placeholderTextColor={colors.onSurfaceTertiary} value={competition} onChangeText={setCompetition} testID="match-competition" />
          <Text style={styles.label}>Date (AAAA-MM-JJ)</Text>
          <TextInput style={styles.input} placeholder="2026-12-29" placeholderTextColor={colors.onSurfaceTertiary} autoCapitalize="none" value={date} onChangeText={setDate} testID="match-date" />
          <Pressable style={[styles.submit, busy && { opacity: 0.7 }]} onPress={addMatch} disabled={busy} testID="match-submit">
            <Text style={styles.submitText}>Publier le match</Text>
          </Pressable>

          {matches.length === 0 ? (
            <Text style={styles.empty}>Aucun match publié pour le moment.</Text>
          ) : (
            matches.map((m) => (
              <View key={m.id} style={styles.itemCard}>
                <Ionicons name="football" size={22} color={colors.brand} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{m.equipe1} — {m.equipe2}</Text>
                  <Text style={styles.itemSub}>
                    {m.date} · {m.heure}{m.competition ? ` · ${m.competition}` : ""}
                  </Text>
                </View>
                <Pressable onPress={() => confirmDelete("ce match", () => api.deleteMatch(m.id))} testID={`match-delete-${m.id}`}>
                  <Ionicons name="trash" size={20} color={colors.error} />
                </Pressable>
              </View>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  center: { alignItems: "center", justifyContent: "center", gap: spacing.lg },
  lockText: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 15, textAlign: "center" },
  backBtn: { backgroundColor: colors.brand, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.pill },
  backBtnText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 15 },
  topBack: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.lg },
  topBackText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 15 },
  title: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 32 },
  sub: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 14, marginTop: spacing.xs },
  mobcashBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    backgroundColor: colors.brand, paddingVertical: spacing.lg, borderRadius: radius.pill, marginTop: spacing.xl,
  },
  mobcashText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
  hint: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12, textAlign: "center", marginTop: spacing.sm },
  section: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 24, marginTop: spacing.xxl, marginBottom: spacing.sm },
  label: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 14, marginBottom: spacing.sm, marginTop: spacing.lg },
  input: {
    backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, color: colors.onSurface, fontFamily: fonts.body, fontSize: 16,
  },
  submit: { backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", paddingVertical: spacing.lg, borderRadius: radius.pill, marginTop: spacing.xl },
  submitText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
  empty: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 13, marginTop: spacing.lg },
  itemCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginTop: spacing.md,
  },
  itemImage: { width: 56, height: 56, borderRadius: radius.md },
  itemTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 15 },
  itemSub: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12, marginTop: 2 },
});
