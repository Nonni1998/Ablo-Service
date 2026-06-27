import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, fonts, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

type Promo = { id: string; code: string; label: string; description: string };

export default function Codes() {
  const insets = useSafeAreaInsets();
  const [codes, setCodes] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [toast, setToast] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await api.getPromoCodes();
      setCodes(data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const copy = async (code: string) => {
    await Clipboard.setStringAsync(code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(code);
    setToast(true);
    setTimeout(() => setToast(false), 1600);
    setTimeout(() => setCopied(null), 1600);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <Text style={styles.title}>Codes Promo VIP</Text>
        <Text style={styles.subtitle}>
          Utilisez nos codes pour tous vos nouveaux joueurs et maximisez vos bonus.
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.xl, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <View style={styles.center}>
            <ActivityIndicator color={colors.brand} size="large" />
          </View>
        )}

        {!loading && error && (
          <View style={styles.center}>
            <Ionicons name="cloud-offline" size={40} color={colors.onSurfaceTertiary} />
            <Text style={styles.emptyText}>Impossible de charger les codes.</Text>
            <Pressable style={styles.retry} onPress={load} testID="retry-button">
              <Text style={styles.retryText}>Réessayer</Text>
            </Pressable>
          </View>
        )}

        {!loading && !error && codes.length === 0 && (
          <View style={styles.center}>
            <Ionicons name="sparkles" size={40} color={colors.brand} />
            <Text style={styles.emptyText}>Aucun code VIP disponible</Text>
          </View>
        )}

        {!loading &&
          !error &&
          codes.map((c) => (
            <View key={c.id} style={styles.card} testID={`promo-card-${c.code}`}>
              <View style={styles.cardTop}>
                <Ionicons name="star" size={16} color={colors.brand} />
                <Text style={styles.cardLabel}>{c.label}</Text>
              </View>
              <Text style={styles.code}>{c.code}</Text>
              <Text style={styles.desc}>{c.description}</Text>
              <Pressable
                style={[styles.copyBtn, copied === c.code && styles.copyBtnDone]}
                onPress={() => copy(c.code)}
                testID={`copy-button-${c.code}`}
              >
                <Ionicons
                  name={copied === c.code ? "checkmark" : "copy"}
                  size={18}
                  color={colors.onBrand}
                />
                <Text style={styles.copyText}>{copied === c.code ? "Copié !" : "Copier le code"}</Text>
              </Pressable>
            </View>
          ))}
      </ScrollView>

      <Toast visible={toast} message="Code copié dans le presse-papiers" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  title: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 30 },
  subtitle: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 14, marginTop: spacing.xs },
  center: { alignItems: "center", justifyContent: "center", paddingVertical: spacing.xxxl, gap: spacing.md },
  emptyText: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 15 },
  retry: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
  retryText: { color: colors.onBrand, fontFamily: fonts.bodySemi },
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brandTertiary,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  cardLabel: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.5 },
  code: {
    color: colors.onSurface,
    fontFamily: fonts.display,
    fontSize: 34,
    letterSpacing: 1,
    marginVertical: spacing.sm,
  },
  desc: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 13, marginBottom: spacing.lg },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.brand,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
  copyBtnDone: { backgroundColor: colors.success },
  copyText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 15 },
});
