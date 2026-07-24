import type { PanoramaSource } from "@meridian/shared";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  Button,
  Data,
  Display,
  Graticule,
  Icon,
  Label,
  Panel,
  PanelHeader,
  Prose,
  TextInput,
  toast,
} from "~/components";
import { SOURCE_DESCRIPTIONS, SOURCE_LABELS } from "~/features/panorama/providers";
import { useProfileStore } from "~/features/profile/profileStore";
import {
  getGoogleMapsKey,
  getMapillaryToken,
  hasGoogleMapsKey,
  hasMapillaryToken,
  setGoogleMapsKey,
  setMapillaryToken,
  verifyMapillaryToken,
} from "~/lib/credentials";

import styles from "./SetupScreen.module.css";

/**
 * Connecting real street level photography.
 *
 * Keys are pasted here and kept in this browser, rather than requiring a
 * dotfile and a dev server restart. Nobody should have to edit a config file
 * before they are allowed to look at a photograph of a street.
 *
 * Two routes, free one first. Neither is required: the generated world is a
 * complete game on its own, and is what runs when neither is configured.
 */
export function SetupScreen() {
  const navigate = useNavigate();
  const setPreferences = useProfileStore((state) => state.setPreferences);

  const [mapillaryDraft, setMapillaryDraft] = useState(getMapillaryToken);
  const [googleDraft, setGoogleDraft] = useState(getGoogleMapsKey);
  const [busy, setBusy] = useState<"mapillary" | "google" | null>(null);

  const active: PanoramaSource = hasGoogleMapsKey()
    ? "street"
    : hasMapillaryToken()
      ? "mapillary"
      : "expedition";

  /**
   * Saves the token, then reports what the check found.
   *
   * The token is stored whatever the probe says. Mapillary answers some
   * perfectly ordinary requests with a server error, and refusing to save on
   * that is how a working token gets turned away at the door. A doubtful
   * result becomes a warning, not a wall.
   */
  const saveMapillary = async (): Promise<void> => {
    setBusy("mapillary");
    try {
      setMapillaryToken(mapillaryDraft);
      setPreferences({ source: "mapillary" });

      const check = await verifyMapillaryToken(mapillaryDraft);

      if (check === "valid") {
        toast.good("Mapillary connected. Real photographs from here on.");
      } else if (check === "unverified") {
        toast.show("Token saved. Could not reach Mapillary to confirm it.");
      } else {
        toast.problem("Token saved, but Mapillary did not accept it. Check it was copied whole.");
      }
    } finally {
      setBusy(null);
    }
  };

  const saveGoogle = (): void => {
    setBusy("google");
    setGoogleMapsKey(googleDraft);
    setPreferences({ source: "street" });

    // The Maps script bakes the key into its URL at load time, so a new key
    // only takes effect on a fresh page.
    toast.good("Key saved. Reloading to pick it up.");
    setTimeout(() => window.location.reload(), 700);
  };

  const clearMapillary = (): void => {
    setMapillaryToken("");
    setMapillaryDraft("");
    setPreferences({ source: hasGoogleMapsKey() ? "street" : "expedition" });
    toast.show("Mapillary token removed");
  };

  return (
    <div className={styles.screen}>
      <Graticule />

      <div className={styles.content}>
        <header className={styles.masthead}>
          <Link to="/" className={styles.back}>
            <Icon name="chevron-left" size={14} />
            Modes
          </Link>
          <Data size="xs" tone="dim">
            Stored in this browser
          </Data>
        </header>

        <div>
          <Label rule>Imagery</Label>
          <Display size="lg" as="h1" style={{ marginTop: "var(--space-3)" }}>
            Play on real streets
          </Display>
          <Prose style={{ marginTop: "var(--space-3)" }}>
            There is no provider that hands out worldwide, walkable street photography with no
            account at all. Mapillary is the closest thing to free: a token takes about two minutes
            and never asks for a card. Google has the best coverage but wants billing enabled.
            Paste either one below and the game switches over immediately.
          </Prose>
        </div>

        <div className={styles.state}>
          <Icon
            name={active === "expedition" ? "info" : "check"}
            size={20}
            className={`${styles.stateIcon} ${active === "expedition" ? "" : styles.stateIconOn}`}
          />
          <span className={styles.stateText}>
            <span className={styles.stateTitle}>Currently using {SOURCE_LABELS[active]}</span>
            <span className={styles.stateNote}>{SOURCE_DESCRIPTIONS[active]}</span>
          </span>
        </div>

        {/* ------------------------------------------------------- Mapillary */}

        <Panel>
          <PanelHeader title="Mapillary" aside="free, no card" />
          <Prose size="sm" style={{ marginBottom: "var(--space-4)" }}>
            Real 360 street photography contributed by people and published under an open licence.
            Strong across Europe and in cities everywhere, thinner on rural roads than Google.
            Double click the view to walk to the next capture along the street.
          </Prose>

          <ol className={styles.steps}>
            <li className={styles.step}>
              <span className={styles.stepIndex} />
              <div className={styles.stepBody}>
                <span className={styles.stepTitle}>Open the Mapillary developer dashboard</span>
                <span className={styles.stepNote}>
                  <a
                    className={styles.link}
                    href="https://www.mapillary.com/dashboard/developers"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    mapillary.com/dashboard/developers
                  </a>
                  . Sign up if you have not already. It is free and there is no billing step.
                </span>
              </div>
            </li>

            <li className={styles.step}>
              <span className={styles.stepIndex} />
              <div className={styles.stepBody}>
                <span className={styles.stepTitle}>Register an application</span>
                <span className={styles.stepNote}>
                  Any name will do. Read access to images is the only permission the game needs.
                </span>
              </div>
            </li>

            <li className={styles.step}>
              <span className={styles.stepIndex} />
              <div className={styles.stepBody}>
                <span className={styles.stepTitle}>Paste the client token here</span>
                <span className={styles.stepNote}>
                  It begins with <code>MLY|</code>. It is stored in this browser and sent only to
                  Mapillary.
                </span>

                <div className={styles.credential}>
                  <TextInput
                    value={mapillaryDraft}
                    onChange={(event) => setMapillaryDraft(event.target.value)}
                    placeholder="MLY|0000000000|abcdef..."
                    aria-label="Mapillary client token"
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <Button
                    variant="primary"
                    loading={busy === "mapillary"}
                    disabled={!mapillaryDraft.trim()}
                    onClick={() => void saveMapillary()}
                  >
                    Connect
                  </Button>
                  {hasMapillaryToken() ? (
                    <Button variant="ghost" onClick={clearMapillary}>
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          </ol>
        </Panel>

        {/* ---------------------------------------------------------- Google */}

        <Panel>
          <PanelHeader title="Google Street View" aside="needs billing" />
          <Prose size="sm" style={{ marginBottom: "var(--space-4)" }}>
            The imagery this game is modelled on, with far and away the best coverage and proper
            road to road movement. The recurring free monthly credit covers ordinary play, but a
            card has to be on file to unlock it.
          </Prose>

          <ol className={styles.steps}>
            <li className={styles.step}>
              <span className={styles.stepIndex} />
              <div className={styles.stepBody}>
                <span className={styles.stepTitle}>Create a project and enable two APIs</span>
                <span className={styles.stepNote}>
                  In the{" "}
                  <a
                    className={styles.link}
                    href="https://console.cloud.google.com/projectcreate"
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Cloud console
                  </a>
                  , enable <strong>Maps JavaScript API</strong> and{" "}
                  <strong>Street View Static API</strong>. The first draws the panorama and the
                  map; the second lets the game test whether a random point has any imagery.
                </span>
              </div>
            </li>

            <li className={styles.step}>
              <span className={styles.stepIndex} />
              <div className={styles.stepBody}>
                <span className={styles.stepTitle}>Create a browser key and restrict it</span>
                <span className={styles.stepNote}>
                  Under Credentials, create an API key, restrict it to HTTP referrers, and add{" "}
                  <code>http://localhost:5173/*</code> plus any domain you deploy to. A browser key
                  is public the moment the page loads, so this step is worth doing properly.
                </span>
              </div>
            </li>

            <li className={styles.step}>
              <span className={styles.stepIndex} />
              <div className={styles.stepBody}>
                <span className={styles.stepTitle}>Paste the key here</span>
                <span className={styles.stepNote}>
                  The page reloads afterwards, because the Maps script reads its key once at load.
                </span>

                <div className={styles.credential}>
                  <TextInput
                    value={googleDraft}
                    onChange={(event) => setGoogleDraft(event.target.value)}
                    placeholder="AIza..."
                    aria-label="Google Maps API key"
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <Button
                    variant="primary"
                    loading={busy === "google"}
                    disabled={!googleDraft.trim()}
                    onClick={saveGoogle}
                  >
                    Connect
                  </Button>
                </div>
              </div>
            </li>
          </ol>
        </Panel>

        <Panel>
          <PanelHeader title="Expedition" aside="no setup at all" />
          <Prose size="sm">
            The fallback, and what runs when nothing above is configured. Each location is drawn
            from its own coordinates: latitude sets the light and the vegetation, and the road,
            terrain and roadside are generated to match. It is a real game of reading a landscape,
            but it is not photography, and it is not what to play if you came here for Street View.
          </Prose>
        </Panel>

        <div className={styles.footer}>
          <Button variant="secondary" onClick={() => navigate("/")}>
            Back to modes
          </Button>
        </div>
      </div>
    </div>
  );
}
