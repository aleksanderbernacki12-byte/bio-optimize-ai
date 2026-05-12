import { useQuery } from "@tanstack/react-query";
import { supabase } from "../services/supabase/client";

export function usePremium() {
  const { data, isLoading } = useQuery({
    queryKey: ["user_premium"],
    queryFn: async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;
        const { data } = await supabase
          .from("user_profiles")
          .select("is_premium")
          .eq("id", user.id)
          .maybeSingle();
        return data?.is_premium ?? false;
      } catch {
        return false;
      }
    },
    staleTime: 1000 * 60 * 5,
  });
  return { isPremium: data ?? false, isLoading };
}
