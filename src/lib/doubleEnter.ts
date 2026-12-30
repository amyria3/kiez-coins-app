export { doubleEnterText } from './doubleEnterText';

/**
 * Zweimal Enter schickt ab (Maria Arkadieff, 2026-12-23: „Second Enter in a message input should send away the
 * message“), auf allen Geräten (Maria Arkadieff, 2026-12-29: „ich habe eigentlich gesagt, dass ich erst mit dem
 * zweiten Enter die Nachricht abschicken möchte, weil vielleicht will ich ja einen Umbruch machen“). Das erste Enter
 * setzt eine neue Zeile; folgt direkt dahinter ein zweites, geht die Nachricht ab, ohne die Umbrüche am Ende.
 */
export const DOUBLE_ENTER = true;
