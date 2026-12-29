import { requireNativeModule } from "expo-modules-core";

type MobCashLauncherNativeModule = {
  openApp(packageName: string): Promise<boolean>;
};

export default requireNativeModule<MobCashLauncherNativeModule>(
  "MobCashLauncher"
);
