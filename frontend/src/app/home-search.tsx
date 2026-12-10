"use client";

import { useState } from "react";
import type { AirportOption } from "@/components/search/airport-combobox";
import type { ComboOption } from "@/components/search/combobox";
import { FlightSearchForm } from "./flights/search-form";
import { HotelSearchForm } from "./hotels/search-form";

/** The home page search card: flights or stays, switched with tabs. */
export function HomeSearch({ airports, destinations }: { airports: AirportOption[]; destinations: ComboOption[] }) {
  const [tab, setTab] = useState<"flights" | "stays">("flights");
  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="What are you looking for?" className="flex gap-6 border-b border-line">
        {(
          [
            ["flights", "Flights"],
            ["stays", "Stays"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            id={`tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`panel-${value}`}
            onClick={() => setTab(value)}
            className={`-mb-px border-b-2 pb-3 font-display text-lg transition-colors ${tab === value ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "flights" ? <FlightSearchForm airports={airports} compact /> : <HotelSearchForm destinations={destinations} compact />}
      </div>
    </div>
  );
}
