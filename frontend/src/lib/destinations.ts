/**
 * Real photographs of each destination city, from Wikimedia Commons. Each is used under its
 * licence; authors and licences are listed on /credits (CC BY and CC BY-SA require it).
 * The files in public/destinations are resized copies (and square crops for thumbnails).
 */
export type DestinationPhoto = {
  cityCode: string;
  countryCode: string;
  src: string;
  thumb: string;
  width: number;
  height: number;
  alt: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
};

const photo = (p: Omit<DestinationPhoto, "src" | "thumb">): DestinationPhoto => ({ ...p, src: `/destinations/${p.cityCode}.jpg`, thumb: `/destinations/${p.cityCode}-thumb.jpg` });

export const DESTINATION_PHOTOS: DestinationPhoto[] = [
  photo({
    cityCode: "cairo",
    countryCode: "EG",
    width: 1600,
    height: 1063,
    alt: "The pyramids of Giza rising from the desert under a clear sky",
    title: "All Gizah Pyramids",
    author: "Ricardo Liberato",
    license: "CC BY-SA 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
    source: "https://commons.wikimedia.org/wiki/File:All_Gizah_Pyramids.jpg",
  }),
  photo({
    cityCode: "dubai",
    countryCode: "AE",
    width: 1600,
    height: 1067,
    alt: "Dubai's skyline and the Burj Khalifa lit up at night, reflected in still water",
    title: "Dubai skyline unsplash",
    author: "Robert Bock",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    source: "https://commons.wikimedia.org/wiki/File:Dubai_skyline_unsplash.jpg",
  }),
  photo({
    cityCode: "frankfurt",
    countryCode: "DE",
    width: 1600,
    height: 1067,
    alt: "Frankfurt's towers at sunset above the Main river and the Ignatz-Bubis bridge",
    title: "Panorama of Frankfurt with Ignatz-Bubis-Brücke at sunset",
    author: "Marco Nürnberger",
    license: "CC BY 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    source: "https://commons.wikimedia.org/wiki/File:Panorama_of_Frankfurt_with_Ignatz-Bubis-Br%C3%BCcke_at_sunset.jpg",
  }),
  photo({
    cityCode: "london",
    countryCode: "GB",
    width: 1600,
    height: 709,
    alt: "Tower Bridge over the Thames at dusk, its towers lit against a deep blue sky",
    title: "Tower Bridge London Dusk Feb 2006",
    author: "Diliff",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    source: "https://commons.wikimedia.org/wiki/File:Tower_Bridge_London_Dusk_Feb_2006.jpg",
  }),
  photo({
    cityCode: "new_york",
    countryCode: "US",
    width: 1600,
    height: 900,
    alt: "Lower Manhattan's skyline across the Hudson under a pink dusk sky",
    title: "Lower Manhattan from Jersey City November 2016 002",
    author: "King of Hearts",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    source: "https://commons.wikimedia.org/wiki/File:Lower_Manhattan_from_Jersey_City_November_2016_002.jpg",
  }),
  photo({
    cityCode: "paris",
    countryCode: "FR",
    width: 1600,
    height: 800,
    alt: "The Eiffel Tower glowing at dusk above the Seine and the Pont des Invalides",
    title: "Pont des Invalides et Tour Eiffel - 01",
    author: "Carlos Delgado",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    source: "https://commons.wikimedia.org/wiki/File:Pont_des_Invalides_et_Tour_Eiffel_-_01.jpg",
  }),
  photo({
    cityCode: "riyadh",
    countryCode: "SA",
    width: 1600,
    height: 1067,
    alt: "Riyadh's Kingdom Centre and the King Abdullah Financial District against an orange sunset",
    title: "Riyadh Skyline showing the King Abdullah Financial District (KAFD) and the famous Kingdom Tower",
    author: "B.alotaby",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    source: "https://commons.wikimedia.org/wiki/File:Riyadh_Skyline_showing_the_King_Abdullah_Financial_District_(KAFD)_and_the_famous_Kingdom_Tower_.jpg",
  }),
  photo({
    cityCode: "tokyo",
    countryCode: "JP",
    width: 1600,
    height: 900,
    alt: "Tokyo Tower glowing orange among the city's lit towers at night",
    title: "Tokyo Tower, Minato City",
    author: "David Kernan",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    source: "https://commons.wikimedia.org/wiki/File:Tokyo_Tower,_Minato_City.jpg",
  }),
];

const byCity = new Map(DESTINATION_PHOTOS.map((p) => [p.cityCode, p]));
const byCountry = new Map(DESTINATION_PHOTOS.map((p) => [p.countryCode, p]));

/** The photo of a city, or undefined for a city without one. */
export const cityPhoto = (cityCode: string | undefined | null) => (cityCode ? byCity.get(cityCode) : undefined);
/** A photo for a country: its destination city's. */
export const countryPhoto = (countryCode: string | undefined | null) => (countryCode ? byCountry.get(countryCode) : undefined);
