/** Im Browser gibt es keine Mitteilungen */
export async function pushToken(_ask: boolean): Promise<string | null> {
  return null;
}

export async function askNotifications(): Promise<void> {}

export function useOpenFromPush() {}
