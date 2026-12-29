import { ErrorScreen, ScreenError, type ErrorReporting } from '@kiezcoins/ui/components/ErrorScreen';
import { buildErrorReport, mailErrorReport, sendErrorReport, type ErrorReport } from '@kiezcoins/daten/lib/errorReport';

/**
 * Fehlerseiten des Kalenders (Prüfung 2026-12-29): dieselben wie in KiezCoins. Vorher blieb die Seite weiß, wenn ein
 * Teil der App nicht lud, etwa ohne Netz oder in einem Tab vom Vortag nach einem neuen Stand. Jetzt lädt sie nach
 * einem neuen Stand von selbst neu, ohne Netz steht ein Hinweis da, sonst die Fehlerseite mit Fehlerbericht.
 */
const reporting: ErrorReporting = {
  build: buildErrorReport,
  send: (report) => sendErrorReport(report as ErrorReport),
  mail: (report) => mailErrorReport(report as ErrorReport),
};

type Props = { error: unknown; retry: () => void | Promise<void> };

/** Absturz der ganzen App (Expo Router: `ErrorBoundary` aus app/_layout.tsx) */
export function AppError(props: Props) {
  return <ErrorScreen {...props} reporting={reporting} />;
}

/** Absturz einer Seite: „Zurück“ führt auf die Seite davor */
export function PageError(props: Props) {
  return <ScreenError {...props} reporting={reporting} />;
}
