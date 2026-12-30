/** Apples Spracherkennung gibt es nur am iPhone ab iOS 26; im Browser schreibt immer unser Sprachmodell auf */
export const appleSpeechReady = async (): Promise<boolean> => false;

export async function transcribeApple(_audio: Float32Array, _language: string, _onPart: (soFar: string) => void, _onLoad: (share: number) => void): Promise<string | null> {
  return null;
}
