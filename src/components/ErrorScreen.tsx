import { ErrorScreen as SharedErrorScreen, ScreenError as SharedScreenError, type ErrorReporting } from '@kiezcoins/ui/components/ErrorScreen';
import { buildErrorReport, mailErrorReport, sendErrorReport, type ErrorReport } from '../lib/errorReport';

/**
 * Fehlerseiten von KiezCoins: das Bauteil aus dem Paket ui (seit 2026-12-29 auch im Kalender), mit dem Fehlerbericht an
 * `error_reports`. Aufgerufen in src/app/_layout.tsx.
 */
const reporting: ErrorReporting = {
  build: buildErrorReport,
  send: (report) => sendErrorReport(report as ErrorReport),
  mail: (report) => mailErrorReport(report as ErrorReport),
};

type Props = { error: unknown; retry: () => void | Promise<void> };

export function ErrorScreen(props: Props) {
  return <SharedErrorScreen {...props} reporting={reporting} />;
}

export function ScreenError(props: Props) {
  return <SharedScreenError {...props} reporting={reporting} />;
}
