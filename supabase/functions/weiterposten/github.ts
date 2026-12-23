// Rahmen um Videos über GitHub Actions (Maria Arkadieff, 2026-12-23: „GitHub Actions“). Die Edge Function startet
// den Workflow `.github/workflows/video-rahmen.yml`, der Workflow meldet sich mit einem OIDC-Token von GitHub zurück.
// So braucht es nur ein Geheimnis: GITHUB_DISPATCH_TOKEN (Secret der Edge Functions), ein fein eingestelltes Token
// mit dem Recht „Actions: Read and write“ nur für amyria3/kiez-coins-app. Ohne Token gehen Videos ohne Rahmen raus.
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const REPO = 'amyria3/kiez-coins-app';
/** Feste Kennung des Repos bei GitHub: Ein Name lässt sich nach Umbenennen oder Löschen neu vergeben, die Kennung nicht */
const REPO_ID = '1412451784';
const WORKFLOW = 'video-rahmen.yml';
const ISSUER = 'https://token.actions.githubusercontent.com';
/** Empfänger im OIDC-Token, gesetzt im Workflow beim Anfordern */
export const OIDC_AUDIENCE = 'kiezcoins-weiterposten';

/** Workflow für einen Post starten; false, wenn es kein Token gibt oder GitHub ablehnt */
export async function startFraming(challengeId: string): Promise<boolean> {
  const token = Deno.env.get('GITHUB_DISPATCH_TOKEN');
  if (!token) return false;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'KiezCoins-Weiterposten',
      },
      body: JSON.stringify({ ref: 'main', inputs: { challenge: challengeId } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error('video-rahmen start', res.status);
    return res.ok;
  } catch (e) {
    console.error('video-rahmen start', (e as Error).message);
    return false;
  }
}

const keys = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));

/**
 * Stammt der Aufruf vom Workflow `video-rahmen` auf main dieses Repos, von Hand oder per Schnittstelle gestartet?
 * Prüft Signatur, Aussteller, Empfänger, Ablauf, Repo, Workflow-Datei und Zweig. Ein Fork oder ein anderer Workflow
 * bekommt ein Token mit anderem `workflow_ref` und kommt nicht durch.
 */
export async function fromFramingWorkflow(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: ISSUER, audience: OIDC_AUDIENCE });
    return (
      payload.repository === REPO &&
      payload.repository_id === REPO_ID &&
      payload.ref === 'refs/heads/main' &&
      payload.event_name === 'workflow_dispatch' &&
      payload.workflow_ref === `${REPO}/.github/workflows/${WORKFLOW}@refs/heads/main`
    );
  } catch {
    return false;
  }
}
