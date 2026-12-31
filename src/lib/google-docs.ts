/**
 * Creates a Google Doc in the signed-in person's own Drive, straight from the browser.
 * It asks only for `drive.file`: access to files this app creates, nothing else in their Drive.
 * The access token stays in the browser and is never sent to our server.
 */
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const SCRIPT = "https://accounts.google.com/gsi/client";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type TokenReply = { access_token?: string; error?: string };
type TokenClient = { requestAccessToken: () => void };
type Google = {
  accounts: { oauth2: { initTokenClient: (o: { client_id: string; scope: string; callback: (r: TokenReply) => void; error_callback: () => void }) => TokenClient } };
};
const google = () => (window as unknown as { google?: Google }).google;

/** Loaded ahead of time, so Google's window opens directly on the click (browsers block it otherwise). */
export function loadGoogle() {
  if (google() || document.querySelector(`script[src="${SCRIPT}"]`)) return;
  const s = document.createElement("script");
  s.src = SCRIPT;
  s.async = true;
  document.head.append(s);
}

export function googleToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const g = google();
    if (!g) return reject(new Error("Google hasn’t loaded yet. Please try again in a moment."));
    const stopped = () => reject(new Error("Google sign-in was closed before it finished."));
    g.accounts.oauth2
      .initTokenClient({ client_id: clientId, scope: SCOPE, callback: (r) => (r.access_token ? resolve(r.access_token) : stopped()), error_callback: stopped })
      .requestAccessToken();
  });
}

export async function createGoogleDoc(token: string, name: string, docx: Blob): Promise<string> {
  const boundary = `skillage${Math.random().toString(36).slice(2)}`;
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: "application/vnd.google-apps.document" })}\r\n--${boundary}\r\nContent-Type: ${DOCX}\r\n\r\n`,
    docx,
    `\r\n--${boundary}--`,
  ]);
  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  const data = (await res.json().catch(() => ({}))) as { webViewLink?: string; error?: { message?: string } };
  if (!res.ok || !data.webViewLink) throw new Error(data.error?.message ? `Google Drive said: ${data.error.message}` : "Google Drive could not create the document.");
  return data.webViewLink;
}
