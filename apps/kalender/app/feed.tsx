import { Redirect } from 'expo-router';

/** /kalender/feed: der Feed ist eine Ansicht der Startseite (Daria, 2026-12-29, Adresse führte ins Leere) */
export default function FeedAddress() {
  return <Redirect href="/?ansicht=feed" />;
}
