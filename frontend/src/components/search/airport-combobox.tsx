"use client";

import { useMemo } from "react";
import { cityPhoto } from "@/lib/destinations";
import { Combobox } from "./combobox";

export type AirportOption = { code: string; name: string; cityCode?: string; city: string; country: string };

/** Airport picker: "lon" finds London Heathrow by city, code, airport name or country. */
export function AirportCombobox({
  label,
  options,
  value,
  onChange,
  errors,
  placeholder = "City or airport",
}: {
  label: string;
  options: AirportOption[];
  value: string;
  onChange: (code: string) => void;
  errors?: string[];
  placeholder?: string;
}) {
  const items = useMemo(
    () =>
      options.map((o) => ({
        value: o.code,
        title: `${o.city}, ${o.country}`,
        subtitle: o.name,
        tag: o.code,
        display: `${o.city} (${o.code})`,
        keywords: [o.city, o.country, o.name, o.code],
        image: cityPhoto(o.cityCode)?.thumb,
      })),
    [options],
  );
  return <Combobox label={label} options={items} value={value} onChange={onChange} errors={errors} placeholder={placeholder} emptyText="No airport matches" />;
}
