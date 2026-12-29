import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import {
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { colors, contact, fonts, radius, spacing } from "@/src/theme";
import { api } from "@/src/api";

type Ad = { id: string; titre: string; texte?: string; image_url?: string; lien?: string };
type Match = { id: string; equipe1: string; equipe2: string; heure: string; competition?: string; date: string };

const HERO =
  "https://images.unsplash.com/photo-1640027659327-96f1043e4278?crop=entropy&cs=srgb&fm=jpg&q=85&w=1080";

const SERVICES = [
  {
    icon: "crown",
    title: "Master Compte",
    desc: "Devenez agent officiel 1xBet et gérez votre propre réseau.",
  },
  {
    icon: "store",
    title: "Sous-Caisse",
    desc: "Ouvrez vos points de vente, rechargez et effectuez les retraits pour vos clients.",
  },
  {
    icon: "tag",
    title: "Code Promo",
    desc: "Obtenez un code personnalisé et touchez des commissions à vie sur les mises.",
  },
];

const FEATURES = [
  { icon: "shield-checkmark", label: "Sécurité & Confiance" },
  { icon: "people", label: "Accompagnement" },
  { icon: "flash", label: "Rapidité" },
  { icon: "headset", label: "Soutien 24H/24" },
];

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [ads, setAds] = useState<Ad[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const d = new Date();
      const today = `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
      api.getAds().then((a) => alive && setAds(Array.isArray(a) ? a : [])).catch(() => {});
      api.getMatches(today).then((m) => alive && setMatches(Array.isArray(m) ? m : [])).catch(() => {});
      return () => {
        alive = false;
      };
    }, [])
  );

  const openWhatsApp = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Linking.openURL(
      `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(
        "Bonjour ABLO SERVICE, je souhaite devenir partenaire 1xBet."
      )}`
    );
  };
  const call = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Linking.openURL(`tel:+${contact.phone}`);
  };

  const shareApp = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const msg =
      `🔥 ABLO SERVICE — Partenaire officiel 1xBet 🔥\n\n` +
      `Recharge ton compte 1xBet en toute simplicité et deviens ton propre patron !\n\n` +
      `🎁 Utilise le code VIP : NBASSE90 (jusqu'à 200% de bonus sur ton 1er dépôt)\n` +
      `📲 Contacte-nous sur WhatsApp : +${contact.whatsapp}`;
    try {
      await Share.share({ message: msg });
    } catch {
      /* dismissed */
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        testID="home-scroll"
      >
        {/* HERO */}
        <View style={styles.hero}>
          <Image source={HERO} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
          <LinearGradient
            colors={["rgba(5,10,21,0.45)", "rgba(5,10,21,0.85)", colors.surface]}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.heroContent, { paddingTop: insets.top + spacing.lg }]}>
            <View style={styles.brandRow}>
              <View style={styles.logoChip}>
                <Image source={require("../../assets/images/ablo-logo.png")} style={styles.logoImg} contentFit="contain" />
              </View>
              <View>
                <Text style={styles.brandName}>ABLO SERVICE</Text>
                <Text style={styles.brandTag}>Partenaire officiel 1xBet</Text>
              </View>
            </View>

            <Text style={styles.heroTitle}>
              Devenez votre{"\n"}propre <Text style={styles.heroGold}>Patron</Text>
            </Text>
            <Text style={styles.heroSub}>
              Passez de simple parieur à Partenaire et Gérant. Bâtissez votre propre empire.
            </Text>

            <Pressable
              style={styles.cta}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push("/recharge");
              }}
              testID="hero-recharge-button"
            >
              <Ionicons name="wallet" size={18} color={colors.onBrand} />
              <Text style={styles.ctaText}>Recharger mon compte</Text>
            </Pressable>

            <Pressable
              style={styles.ctaSecondary}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push("/partenaire");
              }}
              testID="hero-cta-button"
            >
              <Text style={styles.ctaSecondaryText}>Devenir Partenaire</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.brand} />
            </Pressable>
          </View>
        </View>

        {/* OFFER BANNER */}
        <View style={styles.offerCard} testID="offer-banner">
          <MaterialCommunityIcons name="crown" size={28} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.offerLabel}>OFFRE SPÉCIALE D’INSCRIPTION</Text>
            <Text style={styles.offerValue}>
              Jusqu’à <Text style={styles.offerBig}>200%</Text>
            </Text>
            <Text style={styles.offerSub}>sur le premier dépôt</Text>
          </View>
        </View>

        {/* PUBLICITÉS */}
        {ads.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Publicités</Text>
            <View style={styles.servicesWrap}>
              {ads.map((ad) => (
                <Pressable
                  key={ad.id}
                  style={styles.adCard}
                  disabled={!ad.lien}
                  onPress={() => ad.lien && Linking.openURL(ad.lien).catch(() => {})}
                  testID={`ad-${ad.id}`}
                >
                  {ad.image_url ? (
                    <Image source={ad.image_url} style={styles.adImage} contentFit="cover" transition={300} />
                  ) : null}
                  <View style={styles.adBody}>
                    <Text style={styles.serviceTitle}>{ad.titre}</Text>
                    {ad.texte ? <Text style={styles.serviceDesc}>{ad.texte}</Text> : null}
                    {ad.lien ? <Text style={styles.adLink}>Voir l’offre →</Text> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {/* MATCHS DU JOUR */}
        <Text style={styles.sectionTitle}>Matchs du jour</Text>
        <View style={styles.servicesWrap}>
          {matches.length === 0 ? (
            <View style={styles.serviceCard} testID="matches-empty">
              <View style={styles.serviceIcon}>
                <Ionicons name="football" size={24} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceTitle}>Aucun match publié</Text>
                <Text style={styles.serviceDesc}>
                  Les matchs du jour apparaîtront ici dès que l’agent les publiera.
                </Text>
              </View>
            </View>
          ) : (
            matches.map((m) => (
              <View key={m.id} style={styles.serviceCard} testID={`match-${m.id}`}>
                <View style={styles.serviceIcon}>
                  <Ionicons name="football" size={24} color={colors.brand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.serviceTitle}>
                    {m.equipe1} — {m.equipe2}
                  </Text>
                  <Text style={styles.serviceDesc}>
                    {m.heure}
                    {m.competition ? ` · ${m.competition}` : ""}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* SERVICES */}
        <Text style={styles.sectionTitle}>Nos Services Exclusifs</Text>
        <View style={styles.servicesWrap}>
          {SERVICES.map((s) => (
            <View key={s.title} style={styles.serviceCard} testID={`service-${s.title}`}>
              <View style={styles.serviceIcon}>
                <MaterialCommunityIcons name={s.icon as any} size={24} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceTitle}>{s.title}</Text>
                <Text style={styles.serviceDesc}>{s.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* FEATURES */}
        <View style={styles.featuresRow}>
          {FEATURES.map((f) => (
            <View key={f.label} style={styles.feature}>
              <Ionicons name={f.icon as any} size={22} color={colors.brand} />
              <Text style={styles.featureLabel}>{f.label}</Text>
            </View>
          ))}
        </View>

        {/* CONTACT */}
        <Text style={styles.sectionTitle}>Contactez-nous</Text>
        <View style={styles.contactCard}>
          <View style={styles.contactLocation}>
            <Ionicons name="location" size={20} color={colors.brand} />
            <Text style={styles.contactLocationText}>{contact.location}</Text>
          </View>
          <Text style={styles.contactHint}>
            Notre équipe vous accompagne de A à Z pour démarrer votre business aujourd’hui.
          </Text>
          <Pressable style={[styles.contactBtn, styles.waBtn]} onPress={openWhatsApp} testID="whatsapp-button">
            <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
            <Text style={styles.contactBtnText}>WhatsApp · {contact.whatsappDisplay}</Text>
          </Pressable>
          <Pressable style={[styles.contactBtn, styles.callBtn]} onPress={call} testID="call-button">
            <Ionicons name="call" size={20} color={colors.brand} />
            <Text style={[styles.contactBtnText, { color: colors.brand }]}>
              Appeler · {contact.phoneDisplay}
            </Text>
          </Pressable>
        </View>

        {/* Parrainage */}
        <Text style={styles.sectionTitle}>Parrainez & gagnez</Text>
        <View style={styles.referralCard}>
          <MaterialCommunityIcons name="gift" size={28} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.referralTitle}>Invitez vos amis</Text>
            <Text style={styles.referralText}>
              Partagez l’app et le code VIP. Vos filleuls profitent du bonus, vous développez votre réseau.
            </Text>
          </View>
        </View>
        <Pressable style={styles.referralBtn} onPress={shareApp} testID="referral-share-button">
          <Ionicons name="share-social" size={18} color={colors.onBrand} />
          <Text style={styles.referralBtnText}>Partager avec le code NBASSE90</Text>
        </Pressable>

        <Text style={styles.footer}>
          AVEC ABLO SERVICE, LA VICTOIRE EST ENTRE VOS MAINS.
        </Text>
      </ScrollView>

      {/* FAB WhatsApp */}
      <Pressable style={[styles.fab, { bottom: 84 }]} onPress={openWhatsApp} testID="fab-whatsapp">
        <Ionicons name="logo-whatsapp" size={28} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  hero: { minHeight: 420, justifyContent: "flex-end" },
  heroContent: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.xxl },
  logoChip: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
  },
  logoImg: { width: "100%", height: "100%" },
  brandName: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 16, letterSpacing: 1 },
  brandTag: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12 },
  heroTitle: { color: colors.onSurface, fontFamily: fonts.display, fontSize: 44, lineHeight: 48 },
  heroGold: { color: colors.brand, fontFamily: fonts.display },
  heroSub: {
    color: colors.onSurfaceSecondary,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  cta: {
    backgroundColor: colors.brand,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: radius.pill,
  },
  ctaText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 16 },
  ctaSecondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.brand,
    marginTop: spacing.md,
  },
  ctaSecondaryText: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 15 },

  offerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    marginHorizontal: spacing.xl,
    marginTop: spacing.xl,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brandTertiary,
    backgroundColor: colors.surfaceSecondary,
  },
  offerLabel: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 1 },
  offerValue: { color: colors.onSurface, fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  offerBig: { color: colors.brand, fontFamily: fonts.display, fontSize: 30 },
  offerSub: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 12 },

  sectionTitle: {
    color: colors.onSurface,
    fontFamily: fonts.display,
    fontSize: 26,
    marginHorizontal: spacing.xl,
    marginTop: spacing.xxl,
    marginBottom: spacing.lg,
  },
  servicesWrap: { paddingHorizontal: spacing.xl, gap: spacing.md },
  serviceCard: {
    flexDirection: "row",
    gap: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  serviceIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: "rgba(212,175,55,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  serviceTitle: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 16, marginBottom: 4 },
  serviceDesc: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },

  adCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.brandTertiary,
    overflow: "hidden",
  },
  adImage: { width: "100%", height: 160 },
  adBody: { padding: spacing.lg },
  adLink: { color: colors.brand, fontFamily: fonts.bodySemi, fontSize: 13, marginTop: spacing.sm },

  featuresRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  feature: {
    width: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  featureLabel: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 12, flex: 1 },

  contactCard: {
    marginHorizontal: spacing.xl,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  contactLocation: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  contactLocationText: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 16 },
  contactHint: { color: colors.onSurfaceTertiary, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  contactBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: radius.pill,
  },
  waBtn: { backgroundColor: colors.whatsapp },
  callBtn: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: colors.brand },
  contactBtnText: { color: "#FFFFFF", fontFamily: fonts.bodySemi, fontSize: 15 },

  footer: {
    color: colors.onSurfaceTertiary,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    textAlign: "center",
    letterSpacing: 1,
    marginTop: spacing.xxl,
    paddingHorizontal: spacing.xl,
  },
  referralCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    marginHorizontal: spacing.xl,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  referralTitle: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 15, marginBottom: 2 },
  referralText: { color: colors.onSurfaceSecondary, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  referralBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.brand,
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    paddingVertical: spacing.lg,
    borderRadius: radius.pill,
  },
  referralBtnText: { color: colors.onBrand, fontFamily: fonts.bodySemi, fontSize: 15 },

  fab: {
    position: "absolute",
    right: spacing.xl,
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.whatsapp,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
