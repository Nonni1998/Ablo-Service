import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { useAuth } from "@/src/auth";
import { api, PUBLIC_LINK } from "@/src/api";
import { colors, fonts, formatFCFA, radius, spacing } from "@/src/theme";
import Toast from "@/src/components/Toast";

type Demande = { id: string; client_nom: string; client_whatsapp?: string; bet_id: string; amount: number; status: string; payment_method?: string; transaction_number?: string; proof_image?: string; receipt_id?: string; receipt_name?: string; receipt_type?: string; note?: string; created_at: string };
type Settings = { orange_number: string; orange_holder: string; orange_enabled: boolean; wave_number: string; wave_holder: string; wave_enabled: boolean; instructions: string; card_enabled?: boolean; card_message?: string };

export default function Demandes() {
  const { user } = useAuth(); const insets = useSafeAreaInsets(); const router = useRouter();
  const isAgent = user?.role === "agent" || user?.role === "admin";
  const [list, setList] = useState<Demande[]>([]); const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [viewProof, setViewProof] = useState<string | null>(null);
  const [toast, setToast] = useState({ visible: false, msg: "", type: "success" as "success" | "error" });
  const knownIds = useRef<Set<string> | null>(null);
  const showToast = (msg: string, type: "success" | "error" = "success") => { setToast({ visible: true, msg, type }); setTimeout(() => setToast(t => ({ ...t, visible: false })), 2600); };

  const notifyNew = async (d: Demande) => {
    try {
      const perm = await Notifications.getPermissionsAsync();
      if (perm.status !== "granted") await Notifications.requestPermissionsAsync();
      await Notifications.scheduleNotificationAsync({ content: { title: "Nouvelle demande Ablo 🔔", body: `${d.client_nom} — ${formatFCFA(d.amount)} (${d.payment_method || ""})`, sound: true }, trigger: null });
    } catch {}
  };

  const load = useCallback(async () => {
    try {
      const [l, s] = await Promise.all([api.agentPublicRecharges(), api.paymentSettings()]);
      const arr: Demande[] = Array.isArray(l) ? l : [];
      if (knownIds.current) {
        const fresh = arr.filter(d => d.status === "en_attente" && !knownIds.current!.has(d.id));
        if (fresh.length) { notifyNew(fresh[0]); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); showToast("Nouvelle demande reçue 🔔"); }
      }
      knownIds.current = new Set(arr.map(d => d.id));
      setList(arr); setSettings(s);
    } catch (e: any) { showToast(e.message || "Chargement impossible", "error"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!isAgent) { setLoading(false); return; }
    Notifications.requestPermissionsAsync().catch(() => {});
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [isAgent, load]);

  const act = async (d: Demande, ok: boolean) => {
    setBusy(true);
    try { if (ok) await api.validateRecharge(d.id); else await api.rejectRecharge(d.id); showToast(ok ? "Demande acceptée ✅" : "Demande refusée"); await load(); }
    catch (e: any) { showToast(e.message || "Erreur", "error"); } finally { setBusy(false); }
  };
  const seeReceipt = async (d: Demande) => {
    if (d.proof_image) return setViewProof(d.proof_image);
    if (!d.receipt_id) return showToast("Aucune facture jointe", "error");
    try { const r = await api.agentReceipt(d.receipt_id); if (r.type?.startsWith("image/")) setViewProof(r.data_uri); else await Share.share({ message: `Facture ${r.name || ""}`, url: r.data_uri }); }
    catch (e: any) { showToast(e.message || "Facture illisible", "error"); }
  };
  const saveSettings = async () => {
    if (!settings) return; setBusy(true);
    try { const s = await api.updatePaymentSettings(settings); setSettings(s); showToast("Numéros enregistrés ✅"); }
    catch (e: any) { showToast(e.message || "Erreur", "error"); } finally { setBusy(false); }
  };

  if (!isAgent) return (<View style={[styles.container, styles.center]}><Ionicons name="lock-closed" size={40} color={colors.brand} /><Text style={styles.lock}>Réservé aux agents ABLO.</Text><Pressable style={styles.btn} onPress={() => router.back()}><Text style={styles.btnText}>Retour</Text></Pressable></View>);

  const pending = list.filter(d => d.status === "en_attente").length;
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xl, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.brand} />}>
        <Pressable style={styles.back} onPress={() => router.back()}><Ionicons name="arrow-back" size={20} color={colors.brand} /><Text style={styles.backText}>Retour</Text></Pressable>
        <Text style={styles.title}>Demandes en ligne {pending > 0 ? `🔔 ${pending}` : ""}</Text>
        <Text style={styles.sub}>Les clients paient sur le lien, envoient leur facture, et la demande arrive ici. Vérifie, puis accepte ou refuse.</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Lien client à partager</Text>
          <Text selectable style={styles.link}>{PUBLIC_LINK}</Text>
          <View style={styles.row}>
            <Pressable style={[styles.btn, styles.flex]} onPress={async () => { await Clipboard.setStringAsync(PUBLIC_LINK); showToast("Lien copié ✅"); }} testID="copy-public-link"><Text style={styles.btnText}>Copier le lien</Text></Pressable>
            <Pressable style={[styles.btnAlt, styles.flex]} onPress={() => Share.share({ message: `Recharge ton compte 1xBet avec ABLO SERVICE : ${PUBLIC_LINK}` })} testID="share-public-link"><Text style={styles.btnAltText}>Partager</Text></Pressable>
          </View>
        </View>

        {settings && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Numéros de paiement</Text>
            <Text style={styles.label}>Orange Money — numéro</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" value={settings.orange_number} onChangeText={v => setSettings({ ...settings, orange_number: v })} />
            <Text style={styles.label}>Orange Money — nom du compte</Text>
            <TextInput style={styles.input} value={settings.orange_holder} onChangeText={v => setSettings({ ...settings, orange_holder: v })} />
            <View style={styles.switchRow}><Text style={styles.switchText}>Orange Money actif</Text><Switch value={settings.orange_enabled} onValueChange={v => setSettings({ ...settings, orange_enabled: v })} /></View>
            <Text style={styles.label}>Wave — numéro</Text>
            <TextInput style={styles.input} keyboardType="phone-pad" placeholder="Ajoute ton numéro Wave" placeholderTextColor={colors.onSurfaceTertiary} value={settings.wave_number} onChangeText={v => setSettings({ ...settings, wave_number: v })} />
            <Text style={styles.label}>Wave — nom du compte</Text>
            <TextInput style={styles.input} value={settings.wave_holder} onChangeText={v => setSettings({ ...settings, wave_holder: v })} />
            <View style={styles.switchRow}><Text style={styles.switchText}>Wave actif</Text><Switch value={settings.wave_enabled} onValueChange={v => setSettings({ ...settings, wave_enabled: v })} /></View>
            <Text style={styles.note}>💳 Carte bancaire : {settings.card_enabled ? "active (CinetPay)" : "pas encore active. Il faut un compte marchand CinetPay et ses clés dans Render (CARD_PAYMENT_PROVIDER, CINETPAY_API_KEY, CINETPAY_SITE_ID). En attendant, les clients paient par Orange Money / Wave avec facture."}</Text>
            <Pressable style={styles.btn} onPress={saveSettings} disabled={busy}><Text style={styles.btnText}>Enregistrer les numéros</Text></Pressable>
          </View>
        )}

        <Text style={styles.section}>Demandes reçues</Text>
        {loading ? <ActivityIndicator color={colors.brand} /> : list.length === 0 ? <Text style={styles.empty}>Aucune demande par le lien pour le moment. Partage le lien à tes clients.</Text> :
          list.map(d => (
            <View key={d.id} style={styles.item}>
              <View style={styles.rowBetween}><Text style={styles.itemTitle}>{d.client_nom}</Text><Text style={styles.amount}>{formatFCFA(d.amount)}</Text></View>
              <Text style={styles.meta}>ID 1xBet : {d.bet_id} · {d.payment_method}</Text>
              {!!d.client_whatsapp && <Text style={styles.meta}>WhatsApp : {d.client_whatsapp}</Text>}
              {!!d.transaction_number && <Text style={styles.meta}>Référence : {d.transaction_number}</Text>}
              {!!d.note && <Text style={styles.meta}>{d.note}</Text>}
              <Text style={[styles.status, { color: d.status === "validee" ? colors.success : d.status === "rejetee" ? colors.error : colors.brand }]}>
                {d.status === "validee" ? "✅ Acceptée" : d.status === "rejetee" ? "❌ Refusée" : "⏳ En attente"}</Text>
              <View style={styles.row}>
                {(d.proof_image || d.receipt_id) && <Pressable style={[styles.btnAlt, styles.flex]} onPress={() => seeReceipt(d)}><Text style={styles.btnAltText}>Voir la facture</Text></Pressable>}
                {!!d.client_whatsapp && <Pressable style={[styles.btnWa, styles.flex]} onPress={() => Linking.openURL(`https://wa.me/${d.client_whatsapp}?text=${encodeURIComponent(`Bonjour ${d.client_nom}, ici ABLO SERVICE pour votre recharge de ${formatFCFA(d.amount)} (ID ${d.bet_id}).`)}`)}><Text style={styles.btnText}>WhatsApp</Text></Pressable>}
              </View>
              {d.status === "en_attente" && (
                <View style={styles.row}>
                  <Pressable style={[styles.btn, styles.flex]} disabled={busy} onPress={() => act(d, true)}><Text style={styles.btnText}>Accepter</Text></Pressable>
                  <Pressable style={[styles.btnDanger, styles.flex]} disabled={busy} onPress={() => act(d, false)}><Text style={styles.btnDangerText}>Refuser</Text></Pressable>
                </View>)}
            </View>))}
      </ScrollView>
      <Modal visible={!!viewProof} transparent animationType="fade" onRequestClose={() => setViewProof(null)}>
        <View style={styles.modalBg}>
          <Pressable style={styles.modalClose} onPress={() => setViewProof(null)}><Ionicons name="close" size={28} color="#fff" /></Pressable>
          {!!viewProof && <Image source={{ uri: viewProof }} style={styles.modalImg} resizeMode="contain" />}
        </View>
      </Modal>
      <Toast visible={toast.visible} message={toast.msg} type={toast.type} />
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface }, center: { alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xl },
  lock: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 15 },
  back: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.lg }, backText: { color: colors.brand, fontFamily: fonts.bodySemi },
  title: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 30 }, sub: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, marginTop: spacing.xs, lineHeight: 20 },
  card: { backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.xl },
  cardTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 17 }, link: { color: colors.brand, fontFamily: fonts.bodySemi, marginTop: spacing.sm },
  row: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md }, rowBetween: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  flex: { flex: 1 }, btn: { backgroundColor: colors.brand, alignItems: "center", paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radius.pill, marginTop: spacing.md },
  btnText: { color: colors.onBrand, fontFamily: fonts.bodySemi }, btnAlt: { borderWidth: 1, borderColor: colors.brand, alignItems: "center", paddingVertical: spacing.md, borderRadius: radius.pill },
  btnAltText: { color: colors.brand, fontFamily: fonts.bodySemi }, btnWa: { backgroundColor: colors.whatsapp, alignItems: "center", paddingVertical: spacing.md, borderRadius: radius.pill },
  btnDanger: { borderWidth: 1, borderColor: colors.error, alignItems: "center", paddingVertical: spacing.md, borderRadius: radius.pill }, btnDangerText: { color: colors.error, fontFamily: fonts.bodySemi },
  label: { color: colors.onSurfaceSecondary, fontFamily: fonts.bodySemi, marginTop: spacing.lg, marginBottom: spacing.sm },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, color: colors.onSurface, fontFamily: fonts.body, fontSize: 16 },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md }, switchText: { color: colors.onSurface, fontFamily: fonts.body },
  note: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, marginTop: spacing.lg },
  section: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 24, marginTop: spacing.xxl, marginBottom: spacing.sm },
  empty: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, marginTop: spacing.md, lineHeight: 20 },
  item: { backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.md },
  itemTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 16, flex: 1 }, amount: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 16 },
  meta: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, marginTop: 3 }, status: { fontFamily: fonts.bodySemi, marginTop: spacing.sm },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,.92)", alignItems: "center", justifyContent: "center" }, modalClose: { position: "absolute", top: 50, right: 20, zIndex: 2 },
  modalImg: { width: "94%", height: "82%" },
});
