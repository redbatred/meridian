import { COUNTRIES, formatDms, type LatLng } from "@meridian/shared";
import { useEffect, useState } from "react";

import { Data, Label } from "~/components";

interface Sighting {
  position: LatLng;
  place: string;
}

function randomSighting(): Sighting {
  const country = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
  if (!country) return { position: { lat: 0, lng: 0 }, place: "Null Island" };

  const anchor = country.anchors[Math.floor(Math.random() * country.anchors.length)] ?? [0, 0];
  return {
    position: {
      lat: anchor[0] + (Math.random() - 0.5) * 0.6,
      lng: anchor[1] + (Math.random() - 0.5) * 0.6,
    },
    place: country.name,
  };
}

/**
 * A coordinate that keeps changing on the landing screen.
 *
 * Says what the game is before any copy does, and sets the instrument register
 * the rest of the interface plays in. Purely decorative, so it is hidden from
 * screen readers rather than announcing a new position every few seconds.
 */
export function CoordinateReadout({ className }: { className?: string }) {
  const [sighting, setSighting] = useState<Sighting>(randomSighting);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = setInterval(() => setSighting(randomSighting()), 2600);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={className} aria-hidden="true">
      <Label>Last sighting</Label>
      <Data size="sm" tone="brass">
        {formatDms(sighting.position)}
      </Data>
      <Data size="xs" tone="dim">
        {sighting.place}
      </Data>
    </div>
  );
}
