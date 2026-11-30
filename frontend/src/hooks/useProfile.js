import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { useApi } from "@/lib/api";

export function useProfile() {
  const api = useApi();
  const { isSignedIn } = useAuth();
  return useQuery({ queryKey: ["profile"], enabled: !!isSignedIn, queryFn: async () => (await api.get("/profile")).data });
}

export function useMe() {
  const api = useApi();
  const { isSignedIn } = useAuth();
  return useQuery({ queryKey: ["me"], enabled: !!isSignedIn, queryFn: async () => (await api.get("/me")).data });
}
