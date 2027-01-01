import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Platform } from "react-native";
import { useEffect, useRef, useState } from "react";
import * as Notifications from "expo-notifications";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { colors, fonts } from "@/src/theme";

export default function TabsLayout() {
  const { user } = useAuth();
  const isAgent = user?.role === "agent" || user?.role === "admin";
  const [pending, setPending] = useState(0);
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (!isAgent) { setPending(0); prev.current = null; return; }
    let alive = true;
    const check = async () => {
      try {
        const r = await api.agentPublicPendingCount();
        const n = r?.pending ?? 0;
        if (!alive) return;
        if (prev.current !== null && n > prev.current) {
          try {
            const perm = await Notifications.getPermissionsAsync();
            if (perm.status !== "granted") await Notifications.requestPermissionsAsync();
            await Notifications.scheduleNotificationAsync({ content: { title: "Nouvelle demande Ablo 🔔", body: "Un client a envoyé une demande par le lien. Ouvre Demandes en ligne.", sound: true }, trigger: null });
          } catch {}
        }
        prev.current = n; setPending(n);
      } catch {}
    };
    check();
    const t = setInterval(check, 20000);
    return () => { alive = false; clearInterval(t); };
  }, [isAgent]);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.onSurfaceTertiary,
        tabBarStyle: {
          backgroundColor: colors.surfaceSecondary,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.OS === "ios" ? 88 : 68,
          paddingTop: 8,
          paddingBottom: Platform.OS === "ios" ? 28 : 10,
        },
        tabBarLabelStyle: { fontFamily: fonts.bodySemi, fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Accueil",
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="recharge"
        options={{
          title: "Recharge",
          tabBarIcon: ({ color, size }) => <Ionicons name="wallet" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="codes"
        options={{
          title: "Codes VIP",
          tabBarIcon: ({ color, size }) => <Ionicons name="pricetag" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="compte"
        options={{
          title: "Compte",
          tabBarBadge: pending > 0 ? pending : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
