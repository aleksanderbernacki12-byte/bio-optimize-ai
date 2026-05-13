import { useQuery } from "@tanstack/react-query";
import { supabase } from "../services/supabase/client";

type MaintenanceConfig = {
  enabled: boolean;
  message?: string | null;
};

const FALLBACK: MaintenanceConfig = { enabled: false, message: null };

export function useMaintenanceMode(): MaintenanceConfig {
  const { data } = useQuery({
    queryKey: ["global_config_maintenance"],
    queryFn: async (): Promise<MaintenanceConfig> => {
      const { data, error } = await supabase
        .from("global_config")
        .select("value")
        .eq("key", "maintenance")
        .single();
      if (error || !data) return FALLBACK;
      return (data.value as MaintenanceConfig) ?? FALLBACK;
    },
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
  return data ?? FALLBACK;
}
