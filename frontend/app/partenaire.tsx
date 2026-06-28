import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { api } from "@/src/api";
import { colors, fonts, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

const SERVICES = ["Master Compte", "Sous-Caisse", "Code Promo", "Autre"];

export default function Partenaire() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [ville, setVille] = useState("");
  const [service, setService] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [toast, setToast] = useState(false);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!nom.trim()) e.nom = "Veuillez entrer votre nom";
    if (!telephone.trim() || telephone.replace(/\D/g, "").length < 6)
      e.telephone = "Numéro de téléphone invalide";
    if (!ville.trim()) e.ville = "Veuillez entrer votre ville";
    if (!service) e.service = "Choisissez un service";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setSubmitting(true);
    try {
      await api.createLead({ nom: nom.trim(), telephone: telephone.trim(), ville: ville.trim(), service });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSuccess(true);
    } catch {
      setToast(true);
      setTimeout(() => setToast(false), 2000);
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setNom("");
    setTelephone("");
    setVille("");
    setService("");
    setErrors({});
    setSuccess(false);
  };

  if (success) {
    return (
      <View style={[styles.container, styles.successWrap, { paddingTop: insets.top }]}>
        <View style={styles.successIcon}>
          <Ionicons name="checkmark-circle" size={64} color={colors.success} />
        </View>
        <Text style={styles.successTitle}>Demande envoyée !</Text>
        <Text style={styles.successText}>
          Merci {nom.split(" ")[0]} ! Notre équipe ABLO SERVICE vous contactera très bientôt pour démarrer
          votre business.
        </Text>
        <Pressable style={styles.successBtn} onPress={reset} testID="new-request-button">
          <Text style={styles.successBtnText}>Nouvelle demande</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.lg, paddingBottom: 140 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable style={styles.backBtn} onPress={() => router.back()} testID="back-button">
            <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
          </Pressable>
          <Text style={styles.title}>Devenir Partenaire</Text>
          <Text style={styles.subtitle}>
            Rejoignez le réseau des gagnants. Remplissez le formulaire et nous vous rappelons.
          </Text>

          <Text style={styles.label}>Nom complet</Text>
          <TextInput
            style={[styles.input, errors.nom && styles.inputError]}
            placeholder="Votre nom"
            placeholderTextColor={colors.onSurfaceTertiary}
            value={nom}
            onChangeText={setNom}
            testID="input-nom"
          />
          {errors.nom && <Text style={styles.errorText}>{errors.nom}</Text>}

          <Text style={styles.label}>Téléphone</Text>
          <TextInput
            style={[styles.input, errors.telephone && styles.inputError]}
            placeholder="Ex : 54 12 33 81"
            placeholderTextColor={colors.onSurfaceTertiary}
            keyboardType="phone-pad"
            value={telephone}
            onChangeText={setTelephone}
            testID="input-telephone"
          />
          {errors.telephone && <Text style={styles.errorText}>{errors.telephone}</Text>}

          <Text style={styles.label}>Ville</Text>
          <TextInput
            style={[styles.input, errors.ville && styles.inputError]}
            placeholder="Ex : Béguédo"
            placeholderTextColor={colors.onSurfaceTertiary}
            value={ville}
            onChangeText={setVille}
            testID="input-ville"
          />
          {errors.ville && <Text style={styles.errorText}>{errors.ville}</Text>}

          <Text style={styles.label}>Service souhaité</Text>
          <View style={styles.chipsWrap}>
            {SERVICES.map((s) => (
              <Pressable
                key={s}
                style={[styles.chip, service === s && styles.chipActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setService(s);
                }}
                testID={`service-chip-${s}`}
              >
                <Text style={[styles.chipText, service === s && styles.chipTextActive]}>{s}</Text>
              </Pressable>
            ))}
          </View>
          {errors.service && <Text style={styles.errorText}>{errors.service}</Text>}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            style={[styles.submit, submitting && { opacity: 0.7 }]}
            onPress={submit}
            disabled={submitting}
            testID="submit-button"
          >
            {submitting ? (
              <ActivityIndicator color={colors.onBrand} />
            ) : (
              <>
                <Text style={styles.submitText}>Envoyer ma demande</Text>
                <Ionicons name="paper-plane" size={18} color={colors.onBrand} />
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Toast visible={toast} message="Échec de l'envoi. Réessayez." type="error" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  backBtn: { width: 40, height: 40, justifyContent: "center", marginBottom: spacing.sm, marginLeft: -spacing.xs },
  title: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 30 },
  subtitle: {
    color: colors.onSurfaceSecondary,
    fontFamily: fonts.body,
    fontSize: 14,
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
    lineHeight: 20,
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
  inputError: { borderColor: colors.error },
  errorText: { color: colors.error, fontFamily: fonts.body, fontSize: 12, marginTop: spacing.xs },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSecondary,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, fontSize: 13 },
  chipTextActive: { color: colors.onBrand },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  submit: {
    backgroundColor: colors.brand,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: radius.pill,
  },
  submitText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },

  successWrap: { alignItems: "center", justifyContent: "center", padding: spacing.xxl },
  successIcon: { marginBottom: spacing.xl },
  successTitle: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 30, textAlign: "center" },
  successText: {
    color: colors.onSurfaceSecondary,
    fontFamily: fonts.body,
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginTop: spacing.md,
    marginBottom: spacing.xxl,
  },
  successBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.lg,
    borderRadius: radius.pill,
  },
  successBtnText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
});
