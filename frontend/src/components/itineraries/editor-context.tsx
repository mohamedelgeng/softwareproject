"use client";

import { createContext, useContext, useTransition } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { refreshPublicItinerary } from "@/app/explore/actions";
import { api } from "@/lib/api";
import type { ComboOption } from "@/components/search/combobox";

export type CityInfo = { code: string; name: string; countryCode: string; country: string; currency: string };

type EditorState = {
  itineraryId: string;
  isPublic: boolean;
  cities: CityInfo[];
  cityOptions: ComboOption[];
  currencies: { code: string; name: string }[];
  preferredCurrency: string;
  /** Attraction names per city, offered as activity ideas. */
  ideas: Record<string, string[]>;
  dayCount: number;
  /** Sends a change to the backend, then re-renders the page with the saved itinerary. */
  save: (path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) => Promise<void>;
  refreshing: boolean;
};

const EditorContext = createContext<EditorState | null>(null);

export function EditorProvider({ value, children }: { value: Omit<EditorState, "save" | "refreshing">; children: ReactNode }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const save = async (path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) => {
    await api(`/itineraries/${value.itineraryId}${path}`, { method, body });
    // A public itinerary's cached page must show the change straight away (ITN-20).
    if (value.isPublic) await refreshPublicItinerary(value.itineraryId);
    startTransition(() => router.refresh());
  };
  return <EditorContext.Provider value={{ ...value, save, refreshing }}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorState {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditor must be used inside <EditorProvider>.");
  return value;
}

/** "Cairo" for "cairo", falling back to the code. */
export function useCityName() {
  const { cities } = useEditor();
  const map = new Map(cities.map((c) => [c.code, c.name]));
  return (code: string) => map.get(code) ?? code;
}
